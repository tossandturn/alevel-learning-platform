import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const args = Object.fromEntries(process.argv.slice(2).map((arg) => {
  const equals = arg.indexOf('=')
  return equals < 0 ? [arg, true] : [arg.slice(0, equals), arg.slice(equals + 1)]
}))
assert.ok(args['--catalog'], 'Pass --catalog=<9701 subject catalog>')
assert.ok(args['--output'], 'Pass --output=<generated module>')
const catalogPath = path.resolve(String(args['--catalog']))
const outputPath = path.resolve(String(args['--output']))
const sourceOutputPath = path.resolve(String(args['--source-output'] || outputPath.replace(/\.generated\.js$/, '.source.json')))
const catalogBytes = fs.readFileSync(catalogPath)
const catalog = JSON.parse(catalogBytes)
const rows = catalog.items.filter((item) => (
  item.subject === '9701'
  && item.year >= 2017
  && item.year <= 2025
  && ['qp', 'ms'].includes(item.kind)
  && item.governance?.state === 'active'
)).map((item) => ({
  file: item.file,
  sha256: item.sha256,
  bytes: item.bytes,
  year: item.year,
  season: item.season,
  kind: item.kind,
  variant: String(item.variant),
  pairKey: item.pairKey,
})).sort((left, right) => left.file.localeCompare(right.file))

assert.equal(rows.length, 726)
assert.equal(new Set(rows.map((row) => row.file)).size, rows.length)
assert.equal(rows.filter((row) => row.kind === 'qp').length, 363)
assert.equal(rows.filter((row) => row.kind === 'ms').length, 363)
for (const row of rows) {
  assert.match(row.file, /^9701_[msw]\d{2}_(?:qp|ms)_\d{2}\.pdf$/)
  assert.match(row.sha256, /^[a-f0-9]{64}$/)
  assert.ok(Number.isInteger(row.bytes) && row.bytes > 0)
  assert.equal(2000 + Number(/^9701_[msw](\d{2})_/.exec(row.file)[1]), row.year)
  assert.equal(row.kind, row.file.includes('_qp_') ? 'qp' : 'ms')
}
for (const row of rows.filter((entry) => entry.kind === 'qp')) {
  const paired = rows.find((entry) => entry.kind === 'ms' && entry.pairKey === row.pairKey)
  assert.ok(paired, `Missing mark scheme for ${row.file}`)
  assert.equal(paired.year, row.year)
  assert.equal(paired.variant, row.variant)
}

const projectionSha256 = crypto.createHash('sha256').update(JSON.stringify(rows)).digest('hex')
assert.equal(projectionSha256, '1a1d5d0f0869969e9fa221fdc639ba539e653965a57830dd1ce7e0c5d27537e2')

const moduleText = `/* Generated from the pinned 9701 paper catalog. Do not hand-edit. */\nexport const CAMBRIDGE_9701_PAPER_IDENTITIES = Object.freeze(${JSON.stringify(rows, null, 2)})\n`
const sourceText = `${JSON.stringify({
  schemaVersion: 'cambridge-9701-paper-identities-source.v1',
  projectionSha256,
  records: rows,
}, null, 2)}\n`
const audit = {
  schemaVersion: 'cambridge-9701-paper-identities-audit.v1',
  projectionSha256,
  firstYear: 2017,
  lastYear: 2025,
  records: rows.length,
  questionPapers: rows.filter((row) => row.kind === 'qp').length,
  markSchemes: rows.filter((row) => row.kind === 'ms').length,
  byYear: Object.fromEntries([...new Set(rows.map((row) => row.year))].sort().map((year) => [
    year,
    rows.filter((row) => row.year === year).length,
  ])),
}
const auditText = `${JSON.stringify(audit, null, 2)}\n`
fs.writeFileSync(outputPath, moduleText, { encoding: 'utf8', flag: args['--force'] ? 'w' : 'wx' })
fs.writeFileSync(sourceOutputPath, sourceText, { encoding: 'utf8', flag: args['--force'] ? 'w' : 'wx' })
fs.writeFileSync(`${outputPath}.audit.json`, auditText, { encoding: 'utf8', flag: args['--force'] ? 'w' : 'wx' })
console.log(JSON.stringify({
  status: 'PASS',
  records: rows.length,
  projectionSha256,
  outputSha256: crypto.createHash('sha256').update(moduleText).digest('hex'),
  sourceSha256: crypto.createHash('sha256').update(sourceText).digest('hex'),
  auditSha256: crypto.createHash('sha256').update(auditText).digest('hex'),
}))
