export type UpdateSupport =
  | { enabled: true }
  | { enabled: false; reason: string }

export interface UpdateEnvironment {
  isPackaged: boolean
  platform: NodeJS.Platform
  env: Record<string, string | undefined>
}

/**
 * Decide whether this installation can replace itself from GitHub Releases.
 * Only installer formats that electron-updater can patch in place qualify:
 * the Windows NSIS install, the macOS app (zip feed), and the Linux AppImage.
 */
export function updateSupport({ isPackaged, platform, env }: UpdateEnvironment): UpdateSupport {
  if (!isPackaged) {
    return { enabled: false, reason: 'Updates are only checked in packaged builds.' }
  }
  if (env.GRABPAGES_DISABLE_UPDATES) {
    return { enabled: false, reason: 'Updates are disabled by GRABPAGES_DISABLE_UPDATES.' }
  }
  if (platform === 'win32' && env.PORTABLE_EXECUTABLE_DIR) {
    return {
      enabled: false,
      reason: 'The portable Windows build cannot update itself. Download the new version instead.',
    }
  }
  if (platform === 'linux' && !env.APPIMAGE) {
    return {
      enabled: false,
      reason: 'Only the AppImage updates itself. Update the .deb package from the downloads page.',
    }
  }
  if (platform === 'win32' || platform === 'darwin' || platform === 'linux') {
    return { enabled: true }
  }
  return { enabled: false, reason: `Updates are not supported on ${platform}.` }
}
