#!/usr/bin/env node

import { existsSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const requiredFiles = [
  'site/index.html',
  'site/downloads/index.html',
  'site/guide/index.html',
  'site/checksums/index.html',
  'site/changelog/index.html',
  'site/privacy/index.html',
  'site/404.html',
  'site/assets/site.css',
  'site/assets/downloads.js',
  'site/assets/grabpages-icon.png',
  'site/_headers',
  'wrangler.site.jsonc',
]

const missing = requiredFiles.filter((path) => !existsSync(resolve(root, path)))
if (missing.length > 0) {
  fail(`Missing site files:\n${missing.map((path) => `- ${path}`).join('\n')}`)
}

const wrangler = readFileSync(resolve(root, 'wrangler.site.jsonc'), 'utf8')
if (!wrangler.includes('grabpages.countinglight.com')) {
  fail('wrangler.site.jsonc is missing the GrabPages custom domain.')
}

const pages = [
  'site/index.html',
  'site/downloads/index.html',
  'site/guide/index.html',
  'site/checksums/index.html',
  'site/changelog/index.html',
  'site/privacy/index.html',
]
for (const path of pages) {
  const html = readFileSync(resolve(root, path), 'utf8')
  if (!html.includes('href="/assets/site.css"')) {
    fail(`${path} does not load the shared stylesheet.`)
  }
  if (!html.includes('href="/downloads/"')) {
    fail(`${path} does not link to the download page.`)
  }
  if (!html.includes('countinglight/grabpages')) {
    fail(`${path} does not link to the GrabPages GitHub repository.`)
  }
  if (!html.includes('Published by <a href="https://www.countinglight.com/">CountingLight, a brand of Marlev, LLC</a>')) {
    fail(`${path} does not name CountingLight, a brand of Marlev, LLC as publisher.`)
  }
}

const downloadScript = readFileSync(resolve(root, 'site/assets/downloads.js'), 'utf8')
for (const marker of ['mac-arm64', 'mac-x64', 'win-x64', 'linux-x64']) {
  if (!downloadScript.includes(marker)) {
    fail(`The download script does not define the ${marker} platform.`)
  }
}
if (!downloadScript.includes('api.github.com/repos/countinglight/grabpages/releases/latest')) {
  fail('The download script does not read the latest countinglight/grabpages release.')
}

// Every internal link, stylesheet, script, and image must resolve to a file in
// site/, and every #fragment must point at an id on the target page.
const allPages = [...pages, 'site/404.html']
const idsByFile = new Map()
const brokenLinks = []
for (const path of allPages) {
  const html = readFileSync(resolve(root, path), 'utf8')
  for (const [, url] of html.matchAll(/\s(?:href|src)="([^"]*)"/g)) {
    if (/^(https?:|mailto:)/.test(url)) continue
    const [target, fragment] = url.split('#')
    const file = target === '' ? path : resolveSitePath(target)
    if (!file) {
      brokenLinks.push(`${path}: ${url}`)
      continue
    }
    if (fragment && file.endsWith('.html') && !idsFor(file).has(fragment)) {
      brokenLinks.push(`${path}: ${url} (missing id="${fragment}")`)
    }
  }
}
if (brokenLinks.length > 0) {
  fail(`Broken internal links:\n${brokenLinks.map((link) => `- ${link}`).join('\n')}`)
}

const downloadSuffixes = new Set()
const downloadsHtml = readFileSync(resolve(root, 'site/downloads/index.html'), 'utf8')
for (const [, suffix] of downloadsHtml.matchAll(/data-download="([^"]+)"/g)) downloadSuffixes.add(suffix)
if (downloadSuffixes.size < 12) {
  fail(`Expected 12 download links on the downloads page, found ${downloadSuffixes.size}.`)
}

if (process.argv.includes('--release')) {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'grabpages-site-check' }
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN
  if (token) headers.Authorization = `Bearer ${token}`
  const response = await fetch('https://api.github.com/repos/countinglight/grabpages/releases/latest', { headers })
  if (!response.ok) fail(`Could not read the latest release: GitHub returned ${response.status}.`)
  const release = await response.json()
  const names = release.assets.map((asset) => asset.name)
  const missingAssets = [...downloadSuffixes].filter(
    (suffix) => !names.some((name) => name.startsWith('GrabPages-') && name.endsWith(`-${suffix}`)),
  )
  if (missingAssets.length > 0) {
    fail(`Latest release ${release.tag_name} has no asset for these download links:\n${missingAssets.map((suffix) => `- ${suffix}`).join('\n')}\nAssets: ${names.join(', ')}`)
  }
  console.log(`All ${downloadSuffixes.size} download links match assets in ${release.tag_name}.`)
}

console.log('GrabPages site files, internal links, repository links, and download targets are ready.')

function resolveSitePath(url) {
  if (!url.startsWith('/')) return undefined
  const path = decodeURIComponent(url.split('?')[0])
  const candidates = path.endsWith('/') ? [`site${path}index.html`] : [`site${path}`, `site${path}.html`, `site${path}/index.html`]
  return candidates.find((candidate) => existsSync(resolve(root, candidate)) && statSync(resolve(root, candidate)).isFile())
}

function idsFor(file) {
  if (!idsByFile.has(file)) {
    const html = readFileSync(resolve(root, file), 'utf8')
    idsByFile.set(file, new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id)))
  }
  return idsByFile.get(file)
}

function fail(message) {
  console.error(message)
  process.exit(1)
}
