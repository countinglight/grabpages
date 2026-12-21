const releaseApi = 'https://api.github.com/repos/countinglight/grabpages/releases/latest'

const platforms = {
  'mac-arm64': [/GrabPages-.+-mac-arm64\.dmg$/, /GrabPages-.+-mac-arm64\.zip$/, /GrabPages-.+-mac-arm64\.sha256$/],
  'mac-x64': [/GrabPages-.+-mac-x64\.dmg$/, /GrabPages-.+-mac-x64\.zip$/, /GrabPages-.+-mac-x64\.sha256$/],
  'win-x64': [/GrabPages-.+-win-x64-setup\.exe$/, /GrabPages-.+-win-x64-portable\.exe$/, /GrabPages-.+-win-x64\.sha256$/],
  'linux-x64': [/GrabPages-.+-linux-x64\.AppImage$/, /GrabPages-.+-linux-x64\.deb$/, /GrabPages-.+-linux-x64\.sha256$/],
}

async function loadDownloads() {
  const status = document.querySelector('[data-release-label]')
  try {
    const response = await fetch(releaseApi, { headers: { Accept: 'application/vnd.github+json' } })
    if (!response.ok) throw new Error(`GitHub returned ${response.status}`)
    const release = await response.json()
    for (const [platform, expressions] of Object.entries(platforms)) {
      const links = document.querySelectorAll(`[data-platform-card="${platform}"] [data-download]`)
      const matches = expressions.map((expression) =>
        release.assets.find((asset) => expression.test(asset.name)),
      )
      links.forEach((link, index) => {
        if (matches[index]) {
          link.href = matches[index].browser_download_url
          link.title = matches[index].name
        }
      })
    }
    if (status) status.textContent = `Latest release: ${release.tag_name} · ${new Date(release.published_at).toLocaleDateString()}`
    for (const link of document.querySelectorAll('[data-os-download]')) {
      const platform = detectPlatform()
      const expressions = platforms[platform]
      const asset = expressions?.map((expression) =>
        release.assets.find((candidate) => expression.test(candidate.name)),
      ).find(Boolean)
      link.href = asset?.browser_download_url || release.html_url
      link.textContent = platform ? `Download for ${labelFor(platform)}` : 'Download GrabPages'
    }
    markDetectedPlatform()
  } catch {
    if (status) status.textContent = 'Could not load release metadata. Use the links to GitHub Releases.'
    const pageStatus = document.querySelector('[data-download-status]')
    if (pageStatus) pageStatus.textContent = 'Open the latest release to select a platform installer.'
  }
}

function detectPlatform() {
  const platform = navigator.userAgentData?.platform || navigator.platform || ''
  if (/Mac/i.test(platform)) {
    const architecture = navigator.userAgentData?.architecture || ''
    if (/arm|aarch64/i.test(architecture)) return 'mac-arm64'
    if (/x86|64/i.test(architecture)) return 'mac-x64'
    return 'mac'
  }
  if (/Win/i.test(platform)) return 'win-x64'
  if (/Linux|X11/i.test(platform)) return 'linux-x64'
  return undefined
}

function labelFor(platform) {
  return {
    mac: 'macOS',
    'mac-arm64': 'Apple Silicon Mac',
    'mac-x64': 'Intel Mac',
    'win-x64': 'Windows',
    'linux-x64': 'Linux',
  }[platform]
}

function markDetectedPlatform() {
  const platform = detectPlatform()
  if (!platform) return
  const card = document.querySelector(`[data-platform-card="${platform}"]`)
  if (!card) return
  card.classList.add('detected')
  card.insertAdjacentHTML('afterbegin', '<span class="detected-label">Recommended for this device</span>')
}

loadDownloads()
