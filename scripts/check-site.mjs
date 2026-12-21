#!/usr/bin/env node

import { existsSync, readFileSync } from 'node:fs'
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

console.log('GrabPages site files, repository links, and download targets are ready.')

function fail(message) {
  console.error(message)
  process.exit(1)
}
