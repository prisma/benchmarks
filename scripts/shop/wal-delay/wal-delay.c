/*
 * Every fdatasync takes at least MIN_WAL_WRITE_US microseconds, as on a slower disk. Linux loads this into PostgreSQL before
 * the program's own libraries (LD_PRELOAD), so PostgreSQL calls this function instead of the usual one. It does so to wait until
 * its write-ahead log is on disk, and for nothing else that a request waits for.
 */
#define _GNU_SOURCE
#include <dlfcn.h>
#include <errno.h>
#include <stdlib.h>
#include <time.h>

int fdatasync(int fd) {
  static int (*real)(int);
  static long delay = -1;
  struct timespec end;
  clock_gettime(CLOCK_MONOTONIC, &end);
  if (!real) real = (int (*)(int))dlsym(RTLD_NEXT, "fdatasync");
  if (delay < 0) {
    const char *us = getenv("MIN_WAL_WRITE_US");
    delay = us ? atol(us) : 0;
  }
  int result = real(fd), error = errno;
  if (delay > 0) {
    end.tv_nsec += delay * 1000;
    while (end.tv_nsec >= 1000000000) {
      end.tv_nsec -= 1000000000;
      end.tv_sec++;
    }
    while (clock_nanosleep(CLOCK_MONOTONIC, TIMER_ABSTIME, &end, NULL) == EINTR) {
    }
  }
  errno = error;
  return result;
}
