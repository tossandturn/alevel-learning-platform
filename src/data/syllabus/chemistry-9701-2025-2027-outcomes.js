import { CAMBRIDGE_9701_2025_2027_POINT_ROWS } from './chemistry-9701-2025-2027-outcomes.generated.js'

const routeIds = new Set(['cie-9701-as-chemistry', 'cie-9701-a2-chemistry'])
const syllabusVersion = '2025-2027'
const officialUrl = 'https://www.cambridgeinternational.org/Images/664563-2025-2027-syllabus.pdf'
const sourceSha256 = '67a91420ed0bd0fab64b90003c34acc7e87052ecf0f05618000d61d703912d55'
const legacySummaries = new Map([
  ['chemistry-9701-2025-3-6-01-a', 'Describe hydrogen bonding in molecules with N-H and O-H groups, including ammonia and water.'],
  ['chemistry-9701-2025-4-2-01-c', 'Describe giant molecular lattice structures, including silicon(IV) oxide, graphite and diamond.'],
  ['chemistry-9701-2025-4-2-02', 'Describe, interpret and predict how structure and bonding affect physical properties.'],
  ['chemistry-9701-2025-5-1-03-b', 'Define and use enthalpy-change terms, including standard enthalpy change of combustion.'],
  ['chemistry-9701-2025-5-2-01', "Apply Hess's law to construct simple energy cycles."],
  ['chemistry-9701-2025-5-2-02-a', 'Use energy cycles to determine enthalpy changes not found by direct experiment.'],
  ['chemistry-9701-2025-6-1-01', 'Calculate oxidation numbers of elements in compounds and ions.'],
  ['chemistry-9701-2025-7-1-03', "Use Le Chatelier's principle to deduce effects of changes in temperature, concentration, pressure or catalyst."],
  ['chemistry-9701-2025-7-1-05', 'Use the terms mole fraction and partial pressure.'],
  ['chemistry-9701-2025-7-1-06', 'Deduce equilibrium-constant expressions in terms of partial pressures.'],
  ['chemistry-9701-2025-7-1-08', 'Calculate quantities present at equilibrium from appropriate data.'],
  ['chemistry-9701-2025-8-2-01', 'Define activation energy as the minimum energy required for a collision to be effective.'],
  ['chemistry-9701-2025-8-2-02', 'Sketch and use the Boltzmann distribution to explain the significance of activation energy.'],
  ['chemistry-9701-2025-8-2-03', 'Explain qualitatively, using the Boltzmann distribution and effective-collision frequency, how temperature affects reaction rate.'],
])

const pointsByTopic = new Map()
for (const row of CAMBRIDGE_9701_2025_2027_POINT_ROWS) {
  if (row.sourceTextIntegrity !== 'structurally-extracted') continue
  if (!pointsByTopic.has(row.topicId)) pointsByTopic.set(row.topicId, [])
  const legacySummary = legacySummaries.get(row.id)
  pointsByTopic.get(row.topicId).push(Object.freeze({
    ...row,
    officialText: legacySummary || `Official learning outcome ${row.sourceOutcomeRef}`,
    sourceTextKind: legacySummary ? 'outcome-summary' : 'reference-only-provisional',
    officialUrl,
    sourceSha256,
    syllabusVersion,
    catalogStatus: legacySummary
      ? 'reviewed-summary-point-use-review-required'
      : 'provisional-reference-only-point-use-review-required',
  }))
}
for (const [topicId, points] of pointsByTopic) pointsByTopic.set(topicId, Object.freeze(points))

export function attach9701CurrentOfficialOutcomes(id, topics) {
  if (!routeIds.has(id)) return topics
  return topics.map((topic) => {
    const points = pointsByTopic.get(topic.id)
    if (!points) return topic
    const existingIds = new Set((topic.points || []).map((point) => point.id))
    return Object.freeze({
      ...topic,
      points: Object.freeze([...(topic.points || []), ...points.filter((point) => !existingIds.has(point.id))]),
      sourceSyllabusVersion: syllabusVersion,
      sourceUrl: officialUrl,
    })
  })
}
