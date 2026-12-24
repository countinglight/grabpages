const RETRY_DELAYS_MILLISECONDS = [5_000, 15_000, 30_000]

/** True for responses that mean "slow down", whose body is never the page itself. */
export function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 503
}

/** The wait before the next try, or undefined when the tries are used up. */
export function retryDelayMilliseconds(attempt: number): number | undefined {
  return RETRY_DELAYS_MILLISECONDS[attempt]
}
