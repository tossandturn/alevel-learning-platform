import assert from 'node:assert/strict'
import { routeById } from '../src/data/routeRegistry.js'
import { syllabusPracticeComponentsForRoute } from '../src/lib/syllabusPracticeRoutes.js'

const subjects = [
  {
    routeId: 'cie-0580-igcse-mathematics',
    chapterCount: 9,
    sourceSha256: '627f8e5dab21605f95b9aceec4a2dcdddf91dce5767d6938d647b38041c6d363',
    expected: [
      ['0580-igcse-topic-07', 'math-0580-point-E7-1', 'E7.1', 53],
    ],
  },
  {
    routeId: 'cie-0606-igcse-additional-mathematics',
    chapterCount: 14,
    sourceSha256: '7d5412763f74834a441e45f4b0f983d163d6fc7511568a8c63bdf830ec8508a8',
    expected: [
      ['math-0606-factors', 'math-0606-point-factors-01', '3.1', 13],
      ['math-0606-simultaneous', 'math-0606-point-simultaneous-01', '5.1', 14],
      ['math-0606-circular-measure', 'math-0606-point-circular-measure-01', '9.1', 16],
      ['math-0606-permutations', 'math-0606-point-permutations-01', '11.1', 17],
      ['math-0606-permutations', 'math-0606-point-permutations-02', '11.2', 17],
      ['math-0606-permutations', 'math-0606-point-permutations-03', '11.3', 17],
    ],
  },
  {
    routeId: 'cie-9700-as-biology',
    chapterCount: 12,
    sourceSha256: '26e88f91111090fde83a074da05eebc6ba82cf42848b8ef96082ad10b0817339',
    expected: [
      ['9700-as-topic-07', 'biology-9700-2025-7-1-04', '7.1', 26],
      ['9700-as-topic-07', 'biology-9700-2025-7-2-03', '7.2', 26],
    ],
  },
]

for (const { routeId, chapterCount, sourceSha256, expected } of subjects) {
  const { syllabus } = routeById(routeId)
  assert.equal(syllabus.version, '2025-2027')
  assert.equal(syllabus.topics.length, chapterCount)
  const points = syllabus.topics.flatMap((topic) => topic.points || [])
  assert.equal(new Set(points.map((point) => point.id)).size, points.length)
  for (const [topicId, pointId, sectionCode, officialPage] of expected) {
    const topic = syllabus.topics.find((item) => item.id === topicId)
    const point = topic?.points?.find((item) => item.id === pointId)
    assert.ok(point, `Missing official binding ${routeId}/${pointId}`)
    assert.equal(point.topicId, topicId)
    assert.equal(point.sectionCode, sectionCode)
    assert.equal(point.officialPage, officialPage)
    assert.equal(point.sourceSha256, sourceSha256)
    assert.equal(point.syllabusVersion, syllabus.version)
    assert.ok(point.officialText.length > 10)
  }
}

const [core, extended] = routeById(subjects[0].routeId).syllabus.topics.find(
  (topic) => topic.id === '0580-igcse-topic-07',
).points
assert.equal(core.id, 'math-0580-point-C7-1')
assert.match(extended.officialNotes, /negative scale factors/)
assert.equal(
  routeById(subjects[1].routeId).syllabus.topics.find((topic) => topic.id === 'math-0606-equations').points[0].id,
  'math-0606-point-equations-01',
)
assert.deepEqual(syllabusPracticeComponentsForRoute('cie-9700-as-biology'), [1, 2])
assert.deepEqual(syllabusPracticeComponentsForRoute('cie-9700-a2-biology'), [4])
console.log('Chapter syllabus gap point bindings passed.')
