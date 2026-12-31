// Sends the requests that it reads from stdin to a server, times every answer, and prints all times at the end.
//
// Each line is one request: when it is due, in µs from the start; the number of its kind; the status that it
// should be answered with; the method; the path; and the session token, separated by tabs.
//
// With -at-once 0, every request is sent when it is due, however many still wait for their answers, and its
// time counts from then. A generator that waited would send nothing while the server stands still, and so
// hide that it did. With -at-once 32, there are always 32 under way for the given seconds.
package main

import (
	"bufio"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"net/http"
	"os"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"
)

type request struct {
	due                 time.Duration
	kind, status        int
	method, path, token string
}

type output struct {
	// Unix time in ms.
	Start int64 `json:"start"`
	// For each answer: its kind, and µs from the start.
	Kind []int   `json:"kind"`
	Due  []int64 `json:"due"`
	Sent []int64 `json:"sent"`
	End  []int64 `json:"end"`
	// The kinds of the requests that failed. They have no times above.
	FailedKinds  []int   `json:"failedKinds"`
	FirstFailure string  `json:"firstFailure"`
	CpuMs        float64 `json:"generatorCpuMs"`
}

func check(err error) {
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func parse(line string) request {
	f := strings.Split(line, "\t")
	if len(f) != 6 {
		check(fmt.Errorf("not a request: %q", line))
	}
	due, err := strconv.ParseInt(f[0], 10, 64)
	check(err)
	kind, err := strconv.Atoi(f[1])
	check(err)
	status, err := strconv.Atoi(f[2])
	check(err)
	return request{time.Duration(due) * time.Microsecond, kind, status, f[3], f[4], f[5]}
}

// Go rounds its own timers up to a whole millisecond when it has nothing else to do, so this asks the kernel.
func sleepUntil(t time.Time) {
	for d := time.Until(t); d > 0; d = time.Until(t) {
		ts := syscall.NsecToTimespec(int64(d))
		syscall.Nanosleep(&ts, nil)
	}
}

func main() {
	url := flag.String("url", "", "the server")
	atOnce := flag.Int("at-once", 0, "how many requests are always under way, or 0 to send each when it is due")
	seconds := flag.Float64("seconds", 0, "with -at-once, for how long")
	timeout := flag.Float64("timeout", 0, "the seconds after which a request has failed")
	flag.Parse()

	// Few, because those that are still in here at the end are never sent, and each checkout has used up a cart.
	requests := make(chan request, 2000)
	ready := make(chan bool)
	go func() {
		lines := bufio.NewScanner(os.Stdin)
		n := 0
		for lines.Scan() {
			requests <- parse(lines.Text())
			if n++; n == cap(requests)/2 {
				close(ready)
			}
		}
		check(lines.Err())
		close(requests)
		if n < cap(requests)/2 {
			close(ready)
		}
	}()

	// Closes an idle connection before Node does, after 5 s, or Bun, after 10 s.
	client := &http.Client{Timeout: time.Duration(*timeout * float64(time.Second)), Transport: &http.Transport{
		MaxIdleConnsPerHost: 4096, DisableCompression: true, IdleConnTimeout: 4 * time.Second}}
	var lock sync.Mutex
	// The memory is there from the start, because copying a list that grows would hold up the requests.
	const many = 1 << 21
	out := output{FailedKinds: []int{}, Kind: make([]int, 0, many), Due: make([]int64, 0, many), Sent: make([]int64, 0, many), End: make([]int64, 0, many)}

	<-ready
	start := time.Now()
	out.Start = start.UnixMilli()

	send := func(r request) bool {
		sent := time.Since(start)
		if *atOnce > 0 {
			r.due = sent
		}
		err := ask(client, *url, r)
		end := time.Since(start)
		lock.Lock()
		defer lock.Unlock()
		if err != nil {
			if out.FailedKinds = append(out.FailedKinds, r.kind); len(out.FailedKinds) == 1 {
				out.FirstFailure = fmt.Sprintf("%s %s: %v", r.method, r.path, err)
			}
			return false
		}
		out.Kind = append(out.Kind, r.kind)
		out.Due = append(out.Due, r.due.Microseconds())
		out.Sent = append(out.Sent, sent.Microseconds())
		out.End = append(out.End, end.Microseconds())
		return true
	}

	var running sync.WaitGroup
	if *atOnce > 0 {
		length := time.Duration(*seconds * float64(time.Second))
		for range *atOnce {
			running.Go(func() {
				for time.Since(start) < length {
					r, more := <-requests
					if !more {
						return
					}
					if !send(r) {
						// A server that is gone refuses thousands in a second.
						time.Sleep(100 * time.Millisecond)
					}
				}
			})
		}
	} else {
		// On a single core, Go runs one goroutine at a time. A request would have to wait until this loop sleeps.
		runtime.GOMAXPROCS(4)
		runtime.LockOSThread()
		const setTimerSlack = 29 // PR_SET_TIMERSLACK: the kernel may otherwise wake this thread 50 µs late.
		syscall.RawSyscall(syscall.SYS_PRCTL, setTimerSlack, 1000, 0)
		for r := range requests {
			sleepUntil(start.Add(r.due))
			running.Go(func() { send(r) })
		}
	}
	running.Wait()

	var used syscall.Rusage
	check(syscall.Getrusage(syscall.RUSAGE_SELF, &used))
	out.CpuMs = float64(used.Utime.Nano()+used.Stime.Nano()) / 1e6
	printed := bufio.NewWriter(os.Stdout)
	check(json.NewEncoder(printed).Encode(out))
	check(printed.Flush())
}

func ask(client *http.Client, url string, r request) error {
	question, err := http.NewRequest(r.method, url+r.path, nil)
	check(err)
	if r.token != "" {
		question.Header.Set("Authorization", "Bearer "+r.token)
	}
	answer, err := client.Do(question)
	if err != nil {
		return err
	}
	defer answer.Body.Close()
	if answer.StatusCode != r.status {
		text, _ := io.ReadAll(io.LimitReader(answer.Body, 300))
		return fmt.Errorf("answered with %d instead of %d: %s", answer.StatusCode, r.status, text)
	}
	_, err = io.Copy(io.Discard, answer.Body)
	return err
}
