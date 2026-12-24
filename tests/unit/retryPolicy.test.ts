import { describe, expect, it } from 'vitest'
import { isRetryableStatus, retryDelayMilliseconds } from '../../electron/services/retryPolicy.js'

describe('retry policy', () => {
  it('retries only "slow down" responses', () => {
    expect([429, 503].every(isRetryableStatus)).toBe(true)
    expect([0, 200, 403, 404, 500].some(isRetryableStatus)).toBe(false)
  })

  it('waits longer each time and then gives up', () => {
    expect([0, 1, 2, 3].map(retryDelayMilliseconds)).toEqual([5_000, 15_000, 30_000, undefined])
  })
})
