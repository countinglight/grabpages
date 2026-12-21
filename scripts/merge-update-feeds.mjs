#!/usr/bin/env node
// Combine per-job electron-updater feeds into the files the release serves.
// macOS arm64 and x64 are built in separate jobs, and each writes its own
// latest-mac.yml; electron-updater expects one file listing both zips.
// Usage: node scripts/merge-update-feeds.mjs <input-dir> <output-dir>

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [inputDirectory, outputDirectory] = process.argv.slice(2)
if (!inputDirectory || !outputDirectory) {
  throw new Error('Usage: node scripts/merge-update-feeds.mjs <input-dir> <output-dir>')
}
mkdirSync(outputDirectory, { recursive: true })

const feeds = readdirSync(inputDirectory, { recursive: true })
  .map(String)
  .filter((name) => /latest(-mac|-linux)?(-[a-z0-9]+)?\.yml$/.test(name))
  .map((name) => ({ name, text: readFileSync(join(inputDirectory, name), 'utf8') }))

const groups = new Map()
for (const feed of feeds) {
  const base = feed.name.split(/[\\/]/).pop()
  const target = base.startsWith('latest-mac')
    ? 'latest-mac.yml'
    : base.startsWith('latest-linux')
      ? 'latest-linux.yml'
      : 'latest.yml'
  if (!groups.has(target)) groups.set(target, [])
  groups.get(target).push(feed)
}

for (const expected of ['latest.yml', 'latest-mac.yml', 'latest-linux.yml']) {
  if (!groups.has(expected)) throw new Error(`No input feed for ${expected}.`)
}

for (const [target, group] of groups) {
  const merged = mergeFeeds(group.map((feed) => feed.text))
  writeFileSync(join(outputDirectory, target), merged)
  console.log(`Wrote ${target} from ${group.map((feed) => feed.name).join(', ')}`)
}

export function mergeFeeds(texts) {
  if (texts.length === 1) return texts[0]
  const parsed = texts.map(splitFeed)
  const versions = new Set(parsed.map((feed) => feed.version))
  if (versions.size !== 1) throw new Error(`Feeds disagree on version: ${[...versions].join(', ')}`)
  // Prefer arm64 as the primary entry; the updater picks by architecture from `files`.
  parsed.sort((a, b) => Number(b.files.join('').includes('arm64')) - Number(a.files.join('').includes('arm64')))
  const seen = new Set()
  const entries = []
  for (const feed of parsed) {
    for (const entry of feed.files) {
      const url = entry.match(/url: (.+)/)?.[1]
      if (url && !seen.has(url)) {
        seen.add(url)
        entries.push(entry)
      }
    }
  }
  const [primary] = parsed
  return `${primary.head}files:\n${entries.join('')}${primary.tail}`
}

function splitFeed(text) {
  const lines = text.split(/(?<=\n)/)
  const start = lines.findIndex((line) => line.startsWith('files:'))
  if (start < 0) throw new Error('Feed has no files list.')
  let end = start + 1
  while (end < lines.length && /^\s/.test(lines[end])) end += 1
  const entries = []
  for (const line of lines.slice(start + 1, end)) {
    if (line.trimStart().startsWith('- ')) entries.push(line)
    else entries[entries.length - 1] += line
  }
  const head = lines.slice(0, start).join('')
  return {
    head,
    version: head.match(/^version: (.+)$/m)?.[1],
    files: entries,
    tail: lines.slice(end).join(''),
  }
}
