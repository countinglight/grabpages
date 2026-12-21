import { describe, expect, it } from 'vitest'
import { updateSupport } from '../../electron/services/updatePolicy.js'

describe('updateSupport', () => {
  it('skips development builds', () => {
    expect(updateSupport({ isPackaged: false, platform: 'win32', env: {} }).enabled).toBe(false)
  })

  it('enables Windows installs and macOS apps', () => {
    expect(updateSupport({ isPackaged: true, platform: 'win32', env: {} })).toEqual({ enabled: true })
    expect(updateSupport({ isPackaged: true, platform: 'darwin', env: {} })).toEqual({ enabled: true })
  })

  it('skips the Windows portable build', () => {
    const support = updateSupport({
      isPackaged: true,
      platform: 'win32',
      env: { PORTABLE_EXECUTABLE_DIR: 'C:\\Tools' },
    })
    expect(support.enabled).toBe(false)
  })

  it('updates the Linux AppImage but not the deb package', () => {
    expect(
      updateSupport({ isPackaged: true, platform: 'linux', env: { APPIMAGE: '/tmp/GrabPages.AppImage' } }),
    ).toEqual({ enabled: true })
    expect(updateSupport({ isPackaged: true, platform: 'linux', env: {} }).enabled).toBe(false)
  })

  it('honours the opt-out variable', () => {
    expect(
      updateSupport({ isPackaged: true, platform: 'darwin', env: { GRABPAGES_DISABLE_UPDATES: '1' } }).enabled,
    ).toBe(false)
  })
})
