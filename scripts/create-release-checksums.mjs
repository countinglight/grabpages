#!/usr/bin/env node

import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const platform = process.argv[2]
const arch = process.argv[3]
if (!['mac', 'win', 'linux'].includes(platform) || !arch) {
  throw new Error('Usage: node scripts/create-release-checksums.mjs <mac|win|linux> <arch>')
}

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const releaseDirectory = join(root, 'release')
const outputDirectory = join(root, 'release-upload')
mkdirSync(outputDirectory, { recursive: true })

const files = readdirSync(releaseDirectory)
  .filter((name) => {
    const extension = extname(name).toLowerCase()
    if (platform === 'mac') return ['.dmg', '.zip'].includes(extension)
    if (platform === 'win') return extension === '.exe'
    return extension === '.deb' || extension === '.appimage'
  })
  .filter((name) => name.includes(`-${arch}`) || platform === 'win' && name.includes('-win-'))
  .sort()

if (files.length === 0) {
  throw new Error(`No ${platform}/${arch} distributable files found in ${releaseDirectory}.`)
}

const checksums = files.map((name) => {
  const path = join(releaseDirectory, name)
  const digest = createHash('sha256').update(readFileSync(path)).digest('hex')
  return `${digest}  ${basename(name)}`
})
const checksumName = `GrabPages-${process.env.PACKAGE_VERSION ?? 'unknown'}-${platform}-${arch}.sha256`
writeFileSync(join(outputDirectory, checksumName), `${checksums.join('\n')}\n`)

for (const name of files) {
  const source = join(releaseDirectory, name)
  const destination = join(outputDirectory, name)
  copyFileSync(source, destination)
}

console.log(`Prepared ${files.length} ${platform}/${arch} artifact(s) and ${checksumName}.`)
