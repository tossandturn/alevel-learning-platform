import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'
import { verifiedPdfChecksum } from '../vite.config.js'

const scratchParent = process.platform === 'win32' && fs.existsSync('D:\\CodexWork') ? 'D:\\CodexWork' : os.tmpdir()
const scratchRoot = fs.mkdtempSync(path.join(scratchParent, 'stem-pdf-integrity-cache-'))
const payload = Buffer.alloc(64 * 1024)
for (let index = 0; index < payload.length; index += 1) payload[index] = index % 251
const originalBytes = Buffer.concat([
  Buffer.from('%PDF-1.7\n', 'ascii'),
  payload,
  Buffer.from('\n%%EOF\n', 'ascii'),
])
const expectedSha256 = crypto.createHash('sha256').update(originalBytes).digest('hex')

function writeFixture(name) {
  const filePath = path.join(scratchRoot, name)
  fs.writeFileSync(filePath, originalBytes)
  return filePath
}

function corruptedBytes() {
  const bytes = Buffer.from(originalBytes)
  bytes[Math.floor(bytes.length / 2)] ^= 0xff
  assert.equal(bytes.length, originalBytes.length)
  return bytes
}

try {
  const inPlacePath = writeFixture('in-place.pdf')
  assert.equal(await verifiedPdfChecksum(inPlacePath, expectedSha256), true)
  assert.equal(await verifiedPdfChecksum(inPlacePath, expectedSha256), true)
  const inPlaceStat = fs.statSync(inPlacePath)
  fs.writeFileSync(inPlacePath, corruptedBytes())
  fs.utimesSync(inPlacePath, inPlaceStat.atime, inPlaceStat.mtime)
  assert.equal(
    await verifiedPdfChecksum(inPlacePath, expectedSha256),
    false,
    'same-size in-place mutation with restored mtime must invalidate the checksum cache',
  )

  const renamePath = writeFixture('rename.pdf')
  assert.equal(await verifiedPdfChecksum(renamePath, expectedSha256), true)
  const renameStat = fs.statSync(renamePath)
  const replacementPath = `${renamePath}.replacement`
  const originalPath = `${renamePath}.original`
  fs.writeFileSync(replacementPath, corruptedBytes())
  fs.utimesSync(replacementPath, renameStat.atime, renameStat.mtime)
  fs.renameSync(renamePath, originalPath)
  fs.renameSync(replacementPath, renamePath)
  assert.equal(
    await verifiedPdfChecksum(renamePath, expectedSha256),
    false,
    'same-size replacement with restored mtime must invalidate the checksum cache',
  )

  const duringReadPath = writeFixture('during-read.pdf')
  const originalCreateReadStream = fs.createReadStream
  let replacementPerformed = false
  fs.createReadStream = function replacementDuringRead(filePath, ...args) {
    if (path.resolve(String(filePath)) !== path.resolve(duringReadPath)) {
      return originalCreateReadStream.call(fs, filePath, ...args)
    }
    const before = fs.statSync(duringReadPath)
    async function* source() {
      const midpoint = Math.floor(originalBytes.length / 2)
      yield originalBytes.subarray(0, midpoint)
      fs.writeFileSync(duringReadPath, corruptedBytes())
      fs.utimesSync(duringReadPath, before.atime, before.mtime)
      replacementPerformed = true
      yield originalBytes.subarray(midpoint)
    }
    return Readable.from(source())
  }
  try {
    assert.equal(
      await verifiedPdfChecksum(duringReadPath, expectedSha256),
      false,
      'a path replacement between hash start and completion must fail closed',
    )
    assert.equal(replacementPerformed, true)
  } finally {
    fs.createReadStream = originalCreateReadStream
  }

  console.log(JSON.stringify({
    status: 'PASS',
    cases: ['same-size-in-place-restored-mtime', 'replacement-restored-mtime', 'replacement-during-read'],
    identity: ['dev', 'ino', 'size', 'mtimeNs', 'ctimeNs'],
  }))
} finally {
  fs.rmSync(scratchRoot, { recursive: true, force: true })
}
