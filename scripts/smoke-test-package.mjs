#!/usr/bin/env node
// Launch a packaged GrabPages build and exercise its CLI and GUI entry points.
// Usage: node scripts/smoke-test-package.mjs <mac|win|linux> [arch]

import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const platform = process.argv[2]
const arch = process.argv[3] ?? process.arch
if (!['mac', 'win', 'linux'].includes(platform)) {
  fail('Usage: node scripts/smoke-test-package.mjs <mac|win|linux> [arch]')
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const releaseDirectory = join(root, 'release')
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version
const executable = findExecutable()
console.log(`Smoke testing ${executable}`)

const env = { ...process.env, GRABPAGES_DISABLE_UPDATES: '1', ELECTRON_ENABLE_LOGGING: '1' }
// CI Linux runners have no user namespaces for the Chromium sandbox.
const extraArgs = platform === 'linux' ? ['--no-sandbox'] : []

await step('--version reports the package version', async () => {
  const { stdout } = await run([...extraArgs, '--version'])
  if (stdout.trim() !== version) fail(`Expected version ${version}, got "${stdout.trim()}".`)
})

await step('--help prints usage', async () => {
  const { stdout } = await run([...extraArgs, '--help'])
  if (!stdout.includes('Usage:') || !stdout.includes('--url')) fail('Help output is missing usage text.')
})

await step('CLI crawl writes a PDF and manifest', async () => {
  const server = await startFixtureServer()
  const outputDirectory = mkdtempSync(join(tmpdir(), 'grabpages-smoke-'))
  const pdfPath = join(outputDirectory, 'fixture.pdf')
  const manifestPath = join(outputDirectory, 'fixture.json')
  try {
    const { stdout } = await run(
      [
        ...extraArgs,
        '--url', 'http://127.0.0.1:4179/',
        '--output', pdfPath,
        '--manifest', manifestPath,
        '--depth', '1',
        '--max-pages', '5',
        '--no-respect-robots',
        '--json',
      ],
      180_000,
    )
    if (!existsSync(pdfPath)) fail(`No PDF was written. Output:\n${stdout}`)
    const header = readFileSync(pdfPath).subarray(0, 5).toString('latin1')
    if (header !== '%PDF-') fail(`Output is not a PDF (header "${header}").`)
    if (statSync(pdfPath).size < 1000) fail('The PDF is suspiciously small.')
    if (!existsSync(manifestPath)) fail('No manifest was written.')
    JSON.parse(readFileSync(manifestPath, 'utf8'))
  } finally {
    server.kill()
  }
})

await step('scroll-revealed text is captured without blank pages', async () => {
  const [page] = await crawlFixture('/reveal')
  const characters = Number(/(\d+) characters/.exec(page.extractionReason ?? '')?.[1] ?? 0)
  if (characters < 2400) fail(`Only ${characters} characters were captured: ${page.extractionReason}`)
  if (page.pdfPageCount > 4) fail(`Expected at most 4 PDF pages, got ${page.pdfPageCount}.`)
})

await step('a rate-limited page is retried', async () => {
  const [page] = await crawlFixture('/busy')
  if (page.title !== 'Busy' || page.status !== 'complete') {
    fail(`Expected the page after a retry, got "${page.title}" (${page.status}).`)
  }
})

await step('GUI window loads the renderer and preload bridge', async () => {
  const { stdout } = await run([...extraArgs, '--smoke-test'], 90_000)
  if (!stdout.includes('GUI smoke test:')) fail('The GUI smoke test did not report a result.')
})

console.log('All packaged smoke tests passed.')

async function crawlFixture(path) {
  const server = await startFixtureServer()
  const outputDirectory = mkdtempSync(join(tmpdir(), 'grabpages-smoke-'))
  const manifestPath = join(outputDirectory, 'fixture.json')
  try {
    await run(
      [
        ...extraArgs,
        '--url', `http://127.0.0.1:4179${path}`,
        '--output', join(outputDirectory, 'fixture.pdf'),
        '--manifest', manifestPath,
        '--depth', '0',
        '--no-respect-robots',
        '--silent',
      ],
      90_000,
    )
    return JSON.parse(readFileSync(manifestPath, 'utf8')).pages
  } finally {
    server.kill()
  }
}

function findExecutable() {
  if (!existsSync(releaseDirectory)) fail(`No release directory at ${releaseDirectory}. Build first.`)
  const directories = readdirSync(releaseDirectory).filter((name) =>
    statSync(join(releaseDirectory, name)).isDirectory(),
  )
  let candidates = []
  if (platform === 'mac') {
    const preferred = arch === 'arm64' ? ['mac-arm64', 'mac'] : ['mac', 'mac-x64', 'mac-universal']
    candidates = preferred.map((name) => join(releaseDirectory, name, 'GrabPages.app', 'Contents', 'MacOS', 'GrabPages'))
  } else if (platform === 'win') {
    candidates = directories
      .filter((name) => name.startsWith('win') && name.endsWith('unpacked'))
      .map((name) => join(releaseDirectory, name, 'GrabPages.exe'))
  } else {
    candidates = directories
      .filter((name) => name.startsWith('linux') && name.endsWith('unpacked'))
      .map((name) => join(releaseDirectory, name, 'grabpages'))
  }
  const found = candidates.find((candidate) => existsSync(candidate))
  if (!found) fail(`No packaged ${platform} executable found. Looked for:\n${candidates.join('\n')}`)
  return found
}

function run(args, timeoutMs = 60_000) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(executable, args, { env, stdio: ['ignore', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk) => (stdout += chunk))
    child.stderr.on('data', (chunk) => (stderr += chunk))
    const timer = setTimeout(() => {
      child.kill()
      reject(new Error(`Timed out after ${timeoutMs} ms: ${args.join(' ')}\n${stdout}\n${stderr}`))
    }, timeoutMs)
    child.on('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
    child.on('exit', (code) => {
      clearTimeout(timer)
      if (code === 0) resolvePromise({ stdout, stderr })
      else reject(new Error(`Exit code ${code}: ${args.join(' ')}\n${stdout}\n${stderr}`))
    })
  })
}

function startFixtureServer() {
  return new Promise((resolvePromise, reject) => {
    const server = spawn(process.execPath, [join(root, 'tests', 'fixtures', 'fixtureServer.mjs')], {
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    server.stdout.on('data', (chunk) => {
      if (String(chunk).includes('fixture server ready')) resolvePromise(server)
    })
    server.on('error', reject)
    server.on('exit', (code) => reject(new Error(`Fixture server exited with ${code}.`)))
  })
}

async function step(name, action) {
  const started = Date.now()
  try {
    await action()
    console.log(`ok   ${name} (${Date.now() - started} ms)`)
  } catch (error) {
    console.error(`FAIL ${name}\n${error instanceof Error ? error.message : error}`)
    process.exit(1)
  }
}

function fail(message) {
  throw new Error(message)
}
