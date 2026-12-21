import { app, dialog, shell, type BrowserWindow } from 'electron'
import electronUpdater from 'electron-updater'
import { updateSupport } from './updatePolicy.js'

const { autoUpdater } = electronUpdater
const DOWNLOADS_URL = 'https://grabpages.countinglight.com/downloads/'

let initialized = false
let manualCheck = false
let getWindow: () => BrowserWindow | null = () => null

function currentSupport() {
  return updateSupport({ isPackaged: app.isPackaged, platform: process.platform, env: process.env })
}

function showMessage(options: Electron.MessageBoxOptions) {
  const window = getWindow()
  return window ? dialog.showMessageBox(window, options) : dialog.showMessageBox(options)
}

function initialize(): void {
  if (initialized) return
  initialized = true
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.logger = console

  autoUpdater.on('update-not-available', () => {
    if (!manualCheck) return
    manualCheck = false
    void showMessage({
      type: 'info',
      title: 'GrabPages',
      message: 'GrabPages is up to date.',
      detail: `You have version ${app.getVersion()}.`,
    })
  })

  autoUpdater.on('update-available', (info) => {
    if (!manualCheck) return
    manualCheck = false
    void showMessage({
      type: 'info',
      title: 'GrabPages',
      message: `Downloading GrabPages ${info.version}.`,
      detail: 'You will be asked to restart when the download finishes.',
    })
  })

  autoUpdater.on('update-downloaded', async (info) => {
    const { response } = await showMessage({
      type: 'info',
      title: 'Update ready',
      message: `GrabPages ${info.version} is ready to install.`,
      detail: 'Restart now to finish updating, or it will install the next time you quit.',
      buttons: ['Restart now', 'Later'],
      defaultId: 0,
      cancelId: 1,
    })
    if (response === 0) {
      setImmediate(() => autoUpdater.quitAndInstall())
    }
  })

  autoUpdater.on('error', async (error) => {
    console.warn('[updater]', error)
    if (!manualCheck) return
    manualCheck = false
    const { response } = await showMessage({
      type: 'warning',
      title: 'Update check failed',
      message: 'GrabPages could not update itself.',
      detail: `${error.message}\n\nYou can download the latest version from the GrabPages website.`,
      buttons: ['Open downloads page', 'Close'],
      defaultId: 0,
      cancelId: 1,
    })
    if (response === 0) void shell.openExternal(DOWNLOADS_URL)
  })
}

/** Quietly check GitHub Releases once the window is up. Failures are only logged. */
export function startBackgroundUpdateCheck(windowGetter: () => BrowserWindow | null): void {
  getWindow = windowGetter
  if (!currentSupport().enabled) return
  initialize()
  autoUpdater.checkForUpdates().catch((error) => console.warn('[updater]', error))
}

/** Help > Check for Updates. Always reports an outcome to the user. */
export async function checkForUpdatesInteractively(): Promise<void> {
  const support = currentSupport()
  if (!support.enabled) {
    const { response } = await showMessage({
      type: 'info',
      title: 'GrabPages',
      message: 'Automatic updates are not available for this copy.',
      detail: support.reason,
      buttons: ['Open downloads page', 'Close'],
      defaultId: 0,
      cancelId: 1,
    })
    if (response === 0) void shell.openExternal(DOWNLOADS_URL)
    return
  }
  initialize()
  manualCheck = true
  try {
    await autoUpdater.checkForUpdates()
  } catch {
    // The 'error' event already told the user.
  }
}
