import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import { routeById } from '../src/data/routeRegistry.js'
import { CAMBRIDGE_9701_2022_2024_POINT_ROWS } from '../src/data/syllabus/chemistry-9701-2022-2024-outcomes.generated.js'
import { CAMBRIDGE_9701_2025_2027_POINT_ROWS } from '../src/data/syllabus/chemistry-9701-2025-2027-outcomes.generated.js'
import { CAMBRIDGE_9701_PAPER_IDENTITIES } from '../src/data/syllabus/chemistry-9701-paper-identities.generated.js'
import { syllabusTopicsInventory } from '../src/lib/syllabusPractice.js'

const sourceSha256 = '67a91420ed0bd0fab64b90003c34acc7e87052ecf0f05618000d61d703912d55'
const officialUrl = 'https://www.cambridgeinternational.org/Images/664563-2025-2027-syllabus.pdf'
const asCounts = [28, 15, 24, 9, 11, 5, 22, 9, 11, 5, 10, 7, 27, 21, 12, 16, 7, 10, 4, 4, 4, 7]
const a2Counts = [21, 18, 19, 20, 2, 32, 13, 9, 2, 12, 15, 22, 12, 4, 22]
const unresolvedRefs = [
  '3.4.1(c)',
  '11.3.2(a)',
  '16.1.4',
  '17.1.6',
  '26.2.3(b)',
  '28.2.3(a)',
  '28.2.3(b)',
  '28.2.9(a)',
  '28.4.1(a)',
  '28.4.1(b)',
  '30.1.1(b)',
]
const historicalUnresolvedRefs = [
  '3.4.1(c)',
  '11.3.2(a)',
  '16.1.4',
  '17.1.6',
  '26.2.3(b)',
  '28.2.3(a)',
  '28.2.3(b)',
  '28.2.9(a)',
  '28.4.1(a)',
  '28.4.1(b)',
  '30.1.1(b)',
]

const paperIdentitySource = JSON.parse(fs.readFileSync(
  new URL('../src/data/syllabus/chemistry-9701-paper-identities.source.json', import.meta.url),
  'utf8',
))
assert.equal(paperIdentitySource.schemaVersion, 'cambridge-9701-paper-identities-source.v1')
assert.equal(paperIdentitySource.projectionSha256, '1a1d5d0f0869969e9fa221fdc639ba539e653965a57830dd1ce7e0c5d27537e2')
assert.equal(
  crypto.createHash('sha256').update(JSON.stringify(paperIdentitySource.records)).digest('hex'),
  paperIdentitySource.projectionSha256,
)
assert.deepEqual(CAMBRIDGE_9701_PAPER_IDENTITIES, paperIdentitySource.records)
assert.equal(CAMBRIDGE_9701_PAPER_IDENTITIES.length, 726)
assert.equal(new Set(CAMBRIDGE_9701_PAPER_IDENTITIES.map((paper) => paper.file)).size, 726)
assert.equal(CAMBRIDGE_9701_PAPER_IDENTITIES.filter((paper) => paper.kind === 'qp').length, 363)
assert.equal(CAMBRIDGE_9701_PAPER_IDENTITIES.filter((paper) => paper.kind === 'ms').length, 363)
for (const [file, sha256, year, pairKey] of [
  ['9701_w23_qp_11.pdf', 'afb10439e075d2d787989a0628d10b4e9c532bd2d1e56cb8c59b2429eaad2eaf', 2023, '9701-w23-11'],
  ['9701_w23_ms_11.pdf', 'a5b56081c5a5882d45457e59f2ee01e7c789d82c1af9edbb0da3d69c1135b95a', 2023, '9701-w23-11'],
  ['9701_s25_qp_12.pdf', '4310891b9eb2c98c7667e215bc1623c8a8893fe1b3503791198c17f8098326db', 2025, '9701-s25-12'],
  ['9701_s25_ms_12.pdf', '316a3ba5f3dc05dd6d8c9180beacbc15aa97d614bdae0a29aefbfb72b6fe1ccf', 2025, '9701-s25-12'],
]) {
  const paper = CAMBRIDGE_9701_PAPER_IDENTITIES.find((entry) => entry.file === file)
  assert.deepEqual([paper?.sha256, paper?.year, paper?.pairKey], [sha256, year, pairKey])
}

assert.equal(CAMBRIDGE_9701_2025_2027_POINT_ROWS.length, 502)
assert.ok(CAMBRIDGE_9701_2025_2027_POINT_ROWS.every((point) => !Object.hasOwn(point, 'officialText')))
assert.deepEqual(
  CAMBRIDGE_9701_2025_2027_POINT_ROWS
    .filter((point) => point.sourceTextIntegrity === 'unresolved-pdf-layout')
    .map((point) => point.sourceOutcomeRef)
    .sort(),
  unresolvedRefs.toSorted(),
)
assert.equal(CAMBRIDGE_9701_2022_2024_POINT_ROWS.length, 502)
assert.ok(CAMBRIDGE_9701_2022_2024_POINT_ROWS.every((point) => !Object.hasOwn(point, 'officialText')))
assert.deepEqual(
  CAMBRIDGE_9701_2022_2024_POINT_ROWS
    .filter((point) => point.sourceTextIntegrity === 'unresolved-pdf-layout')
    .map((point) => point.sourceOutcomeRef)
    .sort(),
  historicalUnresolvedRefs.toSorted(),
)
const historicalInfrared = CAMBRIDGE_9701_2022_2024_POINT_ROWS.find((point) => point.sourceOutcomeRef === '22.1.1')
assert.deepEqual(
  [historicalInfrared?.officialPage, historicalInfrared?.topicId, historicalInfrared?.sourceTextIntegrity],
  [36, '9701-as-topic-22-analytical-techniques', 'structurally-extracted'],
)
for (const reference of ['3.4.1(b)', '7.2.2', '15.1.3(d)', '24.2.7']) {
  const point = CAMBRIDGE_9701_2022_2024_POINT_ROWS.find((entry) => entry.sourceOutcomeRef === reference)
  assert.ok(point && point.sourceTextIntegrity === 'structurally-extracted', `${reference} continuation identity must be preserved`)
}

const asRoute = routeById('cie-9701-as-chemistry')
const a2Route = routeById('cie-9701-a2-chemistry')
assert.ok(asRoute && a2Route)
assert.deepEqual(asRoute.syllabus.topics.map((topic) => topic.points.length), asCounts)
assert.deepEqual(a2Route.syllabus.topics.map((topic) => topic.points.length), a2Counts)

const points = [...asRoute.syllabus.topics, ...a2Route.syllabus.topics].flatMap((topic) => (
  topic.points.map((point) => ({ topic, point }))
))
assert.equal(points.length, 491)
assert.equal(new Set(points.map(({ point }) => point.id)).size, points.length)
assert.equal(new Set(points.map(({ point }) => `${point.topicId}:${point.sourceOutcomeRef}`)).size, points.length)
for (const { topic, point } of points) {
  assert.equal(point.topicId, topic.id)
  assert.match(point.id, /^chemistry-9701-2025-\d+-\d+-\d{2}(?:-[a-z])?(?:-[ivx]+)?$/)
  assert.match(point.sourceOutcomeRef, /^\d+\.\d+\.\d+(?:\([a-z]\))?(?:\([ivx]+\))?$/)
  assert.ok(point.officialText.length >= 3)
  assert.ok(Number.isInteger(point.officialPage) && point.officialPage >= 16 && point.officialPage <= 55)
  assert.equal(point.syllabusVersion, '2025-2027')
  assert.equal(point.sourceSha256, sourceSha256)
  assert.equal(point.officialUrl, officialUrl)
  assert.ok(['reference-only-provisional', 'outcome-summary'].includes(point.sourceTextKind))
  assert.equal(point.sourceTextIntegrity, 'structurally-extracted')
  if (point.sourceTextKind === 'reference-only-provisional') {
    assert.equal(point.officialText, `Official learning outcome ${point.sourceOutcomeRef}`)
    assert.equal(point.catalogStatus, 'provisional-reference-only-point-use-review-required')
  } else {
    assert.equal(point.catalogStatus, 'reviewed-summary-point-use-review-required')
  }
}
assert.ok(points.every(({ point }) => !unresolvedRefs.includes(point.sourceOutcomeRef)))
const studentInventory = syllabusTopicsInventory({ routeId: 'cie-9701-as-chemistry', questionBank: [] })
const studentPoints = studentInventory.topics.flatMap((topic) => topic.points || [])
assert.equal(studentPoints.length, 268)
assert.ok(studentPoints.every((point) => (
  point.sourceTextKind === 'outcome-summary'
  || point.officialText === `Official learning outcome ${point.sourceOutcomeRef}`
)), 'student syllabus inventory must not expose provisional machine-extracted prose')
assert.ok(!JSON.stringify(studentInventory).includes('sourceTextKind":"official-outcome-excerpt'), 'machine-extracted prose metadata must not leak through the student syllabus inventory')

const byId = new Map(points.map(({ point }) => [point.id, point]))
const legacy = [
  ['chemistry-9701-2025-3-6-01-a', '3.6.1(a)', 21, 'Describe hydrogen bonding in molecules with N-H and O-H groups, including ammonia and water.'],
  ['chemistry-9701-2025-4-2-01-c', '4.2.1(c)', 22, 'Describe giant molecular lattice structures, including silicon(IV) oxide, graphite and diamond.'],
  ['chemistry-9701-2025-4-2-02', '4.2.2', 22, 'Describe, interpret and predict how structure and bonding affect physical properties.'],
  ['chemistry-9701-2025-5-1-03-b', '5.1.3(b)', 23, 'Define and use enthalpy-change terms, including standard enthalpy change of combustion.'],
  ['chemistry-9701-2025-5-2-01', '5.2.1', 23, "Apply Hess's law to construct simple energy cycles."],
  ['chemistry-9701-2025-5-2-02-a', '5.2.2(a)', 23, 'Use energy cycles to determine enthalpy changes not found by direct experiment.'],
  ['chemistry-9701-2025-6-1-01', '6.1.1', 23, 'Calculate oxidation numbers of elements in compounds and ions.'],
  ['chemistry-9701-2025-7-1-03', '7.1.3', 24, "Use Le Chatelier's principle to deduce effects of changes in temperature, concentration, pressure or catalyst."],
  ['chemistry-9701-2025-7-1-05', '7.1.5', 24, 'Use the terms mole fraction and partial pressure.'],
  ['chemistry-9701-2025-7-1-06', '7.1.6', 24, 'Deduce equilibrium-constant expressions in terms of partial pressures.'],
  ['chemistry-9701-2025-7-1-08', '7.1.8', 24, 'Calculate quantities present at equilibrium from appropriate data.'],
  ['chemistry-9701-2025-8-2-01', '8.2.1', 25, 'Define activation energy as the minimum energy required for a collision to be effective.'],
  ['chemistry-9701-2025-8-2-02', '8.2.2', 25, 'Sketch and use the Boltzmann distribution to explain the significance of activation energy.'],
  ['chemistry-9701-2025-8-2-03', '8.2.3', 25, 'Explain qualitatively, using the Boltzmann distribution and effective-collision frequency, how temperature affects reaction rate.'],
]
for (const [id, sourceOutcomeRef, officialPage, officialText] of legacy) {
  const point = byId.get(id)
  assert.ok(point, `missing legacy point ${id}`)
  assert.deepEqual(
    [point.sourceOutcomeRef, point.officialPage, point.officialText, point.sourceTextKind],
    [sourceOutcomeRef, officialPage, officialText, 'outcome-summary'],
  )
}

for (const [id, sourceOutcomeRef, officialPage] of [
  ['chemistry-9701-2025-19-1-01-a', '19.1.1(a)', 37],
  ['chemistry-9701-2025-19-2-01-a', '19.2.1(a)', 37],
  ['chemistry-9701-2025-19-2-03', '19.2.3', 37],
  ['chemistry-9701-2025-20-1-03', '20.1.3', 37],
  ['chemistry-9701-2025-29-3-01', '29.3.1', 48],
]) {
  const point = byId.get(id)
  assert.ok(point, `missing current official point ${id}`)
  assert.deepEqual([point.sourceOutcomeRef, point.officialPage], [sourceOutcomeRef, officialPage])
}

console.log(JSON.stringify({
  status: 'PASS',
  asTopics: asRoute.syllabus.topics.length,
  a2Topics: a2Route.syllabus.topics.length,
  points: points.length,
  legacyPoints: legacy.length,
}))
