// Throwaway tools of the trial: `load` sends requests, `proxy` delays a TCP connection, `rtt` times `select 1`.
package main

import (
	"bufio"
	"encoding/binary"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"math/rand"
	"net"
	"net/http"
	"os"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"syscall"
	"time"
)

// Go rounds its own timers up to a whole millisecond when it has nothing else to do, so ask the kernel.
func until(t time.Time) {
	for d := time.Until(t); d > 0; d = time.Until(t) {
		ts := syscall.NsecToTimespec(int64(d))
		syscall.Nanosleep(&ts, nil)
	}
}

func check(err error) {
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func main() {
	switch os.Args[1] {
	case "load":
		load(os.Args[2:])
	case "proxy":
		proxy(os.Args[2:])
	case "rtt":
		rtt(os.Args[2:])
	}
}

// ---- load

var largest = map[string]int{"order": 50000, "customers": 9000, "names": 9000, "export": 9000, "loop": 9000}

type schedule struct {
	r     *rand.Rand
	names []string
	block []int
}

// Blocks of all requests in random order, so that each turn has the same mix.
func (s *schedule) next() (int, string) {
	if len(s.block) == 0 {
		s.block = s.r.Perm(len(s.names))
	}
	t := s.block[0]
	s.block = s.block[1:]
	max := largest[s.names[t]]
	if max == 0 {
		max = 10000
	}
	return t, "/" + s.names[t] + "?n=" + strconv.Itoa(1+s.r.Intn(max))
}

type usage struct {
	At       time.Time
	Cpus     [][]int64 // per cpu: user nice system idle iowait irq softirq steal, in ticks
	Process  float64   // ms of the server's process
	Main     float64   // ms of its main thread
	Postgres float64   // ms
	Load     float64   // ms
}

func ticksOf(path string) float64 {
	b, err := os.ReadFile(path)
	if err != nil {
		return 0
	}
	f := strings.Fields(string(b[strings.LastIndex(string(b), ")")+2:]))
	u, _ := strconv.ParseFloat(f[11], 64)
	s, _ := strconv.ParseFloat(f[12], 64)
	return (u + s) * 10
}

func snapshot(pid int, cgroup string) usage {
	u := usage{At: time.Now()}
	b, _ := os.ReadFile("/proc/stat")
	for _, line := range strings.Split(string(b), "\n") {
		if strings.HasPrefix(line, "cpu") && line[3] != ' ' {
			row := []int64{}
			for _, x := range strings.Fields(line)[1:9] {
				v, _ := strconv.ParseInt(x, 10, 64)
				row = append(row, v)
			}
			u.Cpus = append(u.Cpus, row)
		}
	}
	if pid > 0 {
		u.Process = ticksOf(fmt.Sprintf("/proc/%d/stat", pid))
		u.Main = ticksOf(fmt.Sprintf("/proc/%d/task/%d/stat", pid, pid))
	}
	if b, err := os.ReadFile(cgroup + "/cpu.stat"); err == nil {
		v, _ := strconv.ParseFloat(strings.Fields(string(b))[1], 64)
		u.Postgres = v / 1000
	}
	var ru syscall.Rusage
	syscall.Getrusage(syscall.RUSAGE_SELF, &ru)
	u.Load = float64(ru.Utime.Nano()+ru.Stime.Nano()) / 1e6
	return u
}

type result struct {
	Sent, Done, Errors, Unfinished int
	Seconds                        float64
	// Of the requests that were due in the window: which one, µs from when it was due, µs from when it was sent.
	Type []int
	Due  []int
	Svc  []int
	At   []int // ms from the start when it was due
	// Share of one core in the window, and of each cpu: busy, softirq, steal.
	Process, Main, Postgres, Load float64
	Cpus                          [][3]float64
	Start                         int64 // Unix ms
	Series                        []int // answers in each second, from the start
}

func load(args []string) {
	fs := flag.NewFlagSet("load", flag.ExitOnError)
	urls := fs.String("url", "", "comma separated servers")
	names := fs.String("mix", "", "")
	rate := fs.Float64("rate", 0, "open loop: arrivals per second")
	conns := fs.Int("conns", 0, "closed loop: connections")
	pace := fs.Float64("pace", 0, "closed loop: try to send this many per second in all, as naive tools do")
	settle := fs.Float64("settle", 1, "seconds before the window")
	secs := fs.Float64("secs", 5, "seconds of the window")
	seed := fs.Int64("seed", 1, "")
	pid := fs.Int("pid", 0, "")
	cgroup := fs.String("cgroup", "", "")
	fs.Parse(args)
	servers := strings.Split(*urls, ",")
	s := &schedule{r: rand.New(rand.NewSource(*seed)), names: strings.Split(*names, ",")}
	client := &http.Client{Timeout: 20 * time.Second, Transport: &http.Transport{
		MaxIdleConns: 0, MaxIdleConnsPerHost: 4096, DisableCompression: true, IdleConnTimeout: 4 * time.Second}}

	type sample struct {
		t         int
		due, sent time.Duration
		end       time.Duration
		ok        bool
	}
	var mu sync.Mutex
	samples := []sample{}
	var outstanding atomic.Int64
	start := time.Now().Add(50 * time.Millisecond)
	from := time.Duration(*settle * 1e9)
	to := from + time.Duration(*secs*1e9)
	errText := ""
	send := func(t int, path string, due time.Duration, server string) {
		outstanding.Add(1)
		x := sample{t: t, due: due, sent: time.Since(start)}
		res, err := client.Get(server + path)
		if err == nil {
			_, err = io.Copy(io.Discard, res.Body)
			res.Body.Close()
			x.ok = err == nil && res.StatusCode == 200
		}
		x.end = time.Since(start)
		mu.Lock()
		if !x.ok && errText == "" {
			errText = fmt.Sprint(path, err)
		}
		samples = append(samples, x)
		mu.Unlock()
		outstanding.Add(-1)
	}
	var before, after usage
	marks := make(chan bool)
	go func() {
		time.Sleep(time.Until(start.Add(from)))
		before = snapshot(*pid, *cgroup)
		time.Sleep(time.Until(start.Add(to)))
		after = snapshot(*pid, *cgroup)
		marks <- true
	}()
	until(start)
	var wg sync.WaitGroup
	if *conns > 0 {
		var smu sync.Mutex
		for i := 0; i < *conns; i++ {
			wg.Add(1)
			go func(i int) {
				defer wg.Done()
				tick := time.Duration(0)
				if *pace > 0 {
					tick = time.Duration(float64(*conns) / *pace * 1e9)
					time.Sleep(tick * time.Duration(i) / time.Duration(*conns))
				}
				for time.Since(start) < to {
					began := time.Now()
					smu.Lock()
					t, path := s.next()
					smu.Unlock()
					send(t, path, time.Since(start), servers[i%len(servers)])
					if tick > 0 {
						time.Sleep(tick - time.Since(began))
					}
				}
			}(i)
		}
	} else {
		runtime.LockOSThread()
		syscall.RawSyscall(syscall.SYS_PRCTL, 29, 1000, 0) // PR_SET_TIMERSLACK, 1 µs
		due := time.Duration(0)
		for i := 0; ; i++ {
			due += time.Duration(s.r.ExpFloat64() / *rate * 1e9)
			if due >= to {
				break
			}
			t, path := s.next()
			until(start.Add(due))
			wg.Add(1)
			go func(due time.Duration, server string) {
				defer wg.Done()
				send(t, path, due, server)
			}(due, servers[i%len(servers)])
		}
	}
	<-marks
	left := int(outstanding.Load())
	wg.Wait()

	w := after.At.Sub(before.At).Seconds()
	r := result{Start: start.UnixMilli(), Seconds: w, Unfinished: left,
		Process: (after.Process - before.Process) / 10 / w, Main: (after.Main - before.Main) / 10 / w,
		Postgres: (after.Postgres - before.Postgres) / 10 / w, Load: (after.Load - before.Load) / 10 / w}
	for i := range before.Cpus {
		d := [8]float64{}
		sum := 0.0
		for j := range d {
			d[j] = float64(after.Cpus[i][j] - before.Cpus[i][j])
			sum += d[j]
		}
		r.Cpus = append(r.Cpus, [3]float64{100 * (1 - (d[3]+d[4])/sum), 100 * d[6] / sum, 100 * d[7] / sum})
	}
	r.Series = make([]int, int(*settle+*secs)+1)
	for _, x := range samples {
		if !x.ok {
			r.Errors++
			continue
		}
		if i := int(x.end.Seconds()); i < len(r.Series) {
			r.Series[i]++
		}
		if x.end >= from && x.end < to {
			r.Done++
		}
		if x.due >= from && x.due < to {
			r.Sent++
			r.Type = append(r.Type, x.t)
			r.At = append(r.At, int(x.due.Milliseconds()))
			r.Due = append(r.Due, int((x.end - x.due).Microseconds()))
			r.Svc = append(r.Svc, int((x.end - x.sent).Microseconds()))
		}
	}
	if errText != "" {
		fmt.Fprintln(os.Stderr, "first failure:", errText)
	}
	check(json.NewEncoder(os.Stdout).Encode(r))
}

// ---- proxy: every chunk leaves half a round trip after it came, in either direction

func proxy(args []string) {
	fs := flag.NewFlagSet("proxy", flag.ExitOnError)
	listen := fs.String("listen", "127.0.0.1:0", "")
	to := fs.String("to", "", "")
	ms := fs.Float64("rtt", 1, "ms")
	fs.Parse(args)
	half := time.Duration(*ms / 2 * 1e6)
	l, err := net.Listen("tcp", *listen)
	check(err)
	fmt.Println(l.Addr())
	type chunk struct {
		at time.Time
		b  []byte
	}
	pipe := func(from, to net.Conn) {
		c := make(chan chunk, 1024)
		go func() {
			defer close(c)
			for {
				b := make([]byte, 65536)
				n, err := from.Read(b)
				if n > 0 {
					c <- chunk{time.Now().Add(half), b[:n]}
				}
				if err != nil {
					return
				}
			}
		}()
		for x := range c {
			until(x.at)
			if _, err := to.Write(x.b); err != nil {
				break
			}
		}
		to.Close()
		from.Close()
	}
	for {
		a, err := l.Accept()
		check(err)
		go func() {
			b, err := net.Dial("tcp", *to)
			if err != nil {
				a.Close()
				return
			}
			go pipe(a, b)
			pipe(b, a)
		}()
	}
}

// ---- rtt

func rtt(args []string) {
	fs := flag.NewFlagSet("rtt", flag.ExitOnError)
	addr := fs.String("addr", "", "")
	count := fs.Int("count", 1000, "")
	gap := fs.Float64("gap", 3, "ms between two")
	fs.Parse(args)
	begun := time.Now()
	c, err := net.Dial("tcp", *addr)
	check(err)
	dial := time.Since(begun)
	params := "user\x00postgres\x00database\x00postgres\x00\x00"
	m := binary.BigEndian.AppendUint32(nil, uint32(8+len(params)))
	m = binary.BigEndian.AppendUint32(m, 196608)
	c.Write(append(m, params...))
	r := bufio.NewReader(c)
	ready := func() {
		for {
			h := make([]byte, 5)
			_, err := io.ReadFull(r, h)
			check(err)
			_, err = io.CopyN(io.Discard, r, int64(binary.BigEndian.Uint32(h[1:]))-4)
			check(err)
			if h[0] == 'E' {
				check(fmt.Errorf("postgres refused"))
			}
			if h[0] == 'Z' {
				return
			}
		}
	}
	ready()
	q := "select 1\x00"
	m = append(binary.BigEndian.AppendUint32([]byte{'Q'}, uint32(4+len(q))), q...)
	times := []int{}
	for i := 0; i < *count; i++ {
		at := time.Now()
		c.Write(m)
		ready()
		times = append(times, int(time.Since(at).Microseconds()))
		time.Sleep(time.Duration(*gap * 1e6))
	}
	sort.Ints(times)
	p := func(q float64) int { return times[int(q*float64(len(times)-1))] }
	json.NewEncoder(os.Stdout).Encode(map[string]int{"dial": int(dial.Microseconds()), "min": times[0], "p50": p(.5), "p90": p(.9), "p99": p(.99), "p999": p(.999), "max": times[len(times)-1]})
}
