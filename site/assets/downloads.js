const releaseApi = 'https://api.github.com/repos/countinglight/grabpages/releases/latest'

// Primary package for each platform, in order of preference. Every
// [data-download] link names the asset suffix it wants, for example
// "win-x64-setup.exe" matches "GrabPages-1.0.0-win-x64-setup.exe".
const primaryPackages = {
  'mac-arm64': ['mac-arm64.dmg', 'mac-arm64.zip'],
  'mac-x64': ['mac-x64.dmg', 'mac-x64.zip'],
  'win-x64': ['win-x64-setup.exe', 'win-x64-portable.exe'],
  'linux-x64': ['linux-x64.AppImage', 'linux-x64.deb'],
}

const labels = {
  mac: 'macOS',
  'mac-arm64': 'Apple Silicon Mac',
  'mac-x64': 'Intel Mac',
  'win-x64': 'Windows',
  'linux-x64': 'Linux',
}

function findAsset(release, suffix) {
  return release.assets.find((asset) => asset.name.startsWith('GrabPages-') && asset.name.endsWith(`-${suffix}`))
}

async function detectPlatform() {
  const uaData = navigator.userAgentData
  const platform = uaData?.platform || navigator.platform || ''
  if (/Mac/i.test(platform)) {
    // Architecture is only exposed through the high-entropy Client Hints API
    // (Chromium browsers). Safari and Firefox do not reveal it.
    try {
      const { architecture } = (await uaData?.getHighEntropyValues?.(['architecture'])) || {}
      if (/arm/i.test(architecture || '')) return 'mac-arm64'
      if (/x86/i.test(architecture || '')) return 'mac-x64'
    } catch {
      // Fall through to the generic macOS label.
    }
    return 'mac'
  }
  if (/Win/i.test(platform)) return 'win-x64'
  if (/Linux|X11/i.test(platform) && !/Android/i.test(navigator.userAgent)) return 'linux-x64'
  return undefined
}

async function loadDownloads() {
  const platform = await detectPlatform()
  markDetectedPlatform(platform)

  const status = document.querySelector('[data-release-label]')
  const pageStatus = document.querySelector('[data-download-status]')
  try {
    const response = await fetch(releaseApi, { headers: { Accept: 'application/vnd.github+json' } })
    if (!response.ok) throw new Error(`GitHub returned ${response.status}`)
    const release = await response.json()

    for (const link of document.querySelectorAll('[data-download]')) {
      const asset = findAsset(release, link.dataset.download)
      if (asset) {
        link.href = asset.browser_download_url
        link.title = asset.name
      } else {
        link.href = release.html_url
      }
    }

    if (status) {
      status.textContent = `Latest release: ${release.tag_name} · ${new Date(release.published_at).toLocaleDateString()}`
    }

    const asset = primaryPackages[platform]
      ?.map((suffix) => findAsset(release, suffix))
      .find(Boolean)
    for (const link of document.querySelectorAll('[data-os-download]')) {
      if (asset) {
        link.href = asset.browser_download_url
        link.title = asset.name
        link.textContent = `Download for ${labels[platform]}`
      } else {
        // Unknown OS or Mac architecture: let the visitor pick on the downloads page.
        link.href = '/downloads/'
        link.textContent = platform ? `Download for ${labels[platform]}` : 'Choose your download'
      }
    }
    if (pageStatus) {
      pageStatus.textContent = asset
        ? `${release.tag_name} · ${asset.name}. Other platforms are on the downloads page.`
        : `${release.tag_name} is available for Windows, macOS, and Linux.`
    }
  } catch {
    if (status) status.textContent = 'Could not load release metadata. Use the links to GitHub Releases.'
    if (pageStatus) pageStatus.textContent = 'Open the latest release to select a platform installer.'
  }
}

function markDetectedPlatform(platform) {
  if (!platform) return
  const cards = platform === 'mac'
    ? document.querySelectorAll('[data-platform-card^="mac-"]')
    : document.querySelectorAll(`[data-platform-card="${platform}"]`)
  for (const card of cards) {
    card.classList.add('detected')
    card.insertAdjacentHTML('afterbegin', '<span class="detected-label">Recommended for this device</span>')
  }
}

loadDownloads()
