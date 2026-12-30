// An explicit lock is immediate. Only time spent outside the app counts on a live screen.
export const lockDelay = 10 * 60 * 1000
export function timesOut(left: number, now: number) {
  return now < left || now - left >= lockDelay
}
export function canResume(deadline: number, now: number) {
  return Number.isFinite(deadline) && deadline > now && deadline <= now + lockDelay
}
export function awayClock() {
  let start: number | undefined
  return {
    hide(now: number) {
      if (start !== undefined) return false
      start = now
      return true
    },
    show(now: number) {
      const left = start
      start = undefined
      return left === undefined ? 'active' : timesOut(left, now) ? 'lock' : 'resume'
    },
    expired(now: number) {
      return start !== undefined && timesOut(start, now)
    },
  }
}
