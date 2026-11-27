const routeId = 'cie-9701-as-chemistry'
const syllabusVersion = '2025-2027'
const officialUrl = 'https://www.cambridgeinternational.org/Images/664563-2025-2027-syllabus.pdf'
const sourceSha256 = '67a91420ed0bd0fab64b90003c34acc7e87052ecf0f05618000d61d703912d55'
const groups = [
  ['9701-as-topic-03-bonding', 21, [
    ['3.6.1(a)', 'Describe hydrogen bonding in molecules with N-H and O-H groups, including ammonia and water.'],
  ]],
  ['9701-as-topic-04-states-of-matter', 22, [
    ['4.2.1(c)', 'Describe giant molecular lattice structures, including silicon(IV) oxide, graphite and diamond.'],
    ['4.2.2', 'Describe, interpret and predict how structure and bonding affect physical properties.'],
  ]],
  ['9701-as-topic-05-energetics', 23, [
    ['5.1.3(b)', 'Define and use enthalpy-change terms, including standard enthalpy change of combustion.'],
    ['5.2.1', "Apply Hess's law to construct simple energy cycles."],
    ['5.2.2(a)', 'Use energy cycles to determine enthalpy changes not found by direct experiment.'],
  ]],
  ['9701-as-topic-06-electrochemistry', 23, [
    ['6.1.1', 'Calculate oxidation numbers of elements in compounds and ions.'],
  ]],
  ['9701-as-topic-07-equilibria', 24, [
    ['7.1.3', "Use Le Chatelier's principle to deduce effects of changes in temperature, concentration, pressure or catalyst."],
    ['7.1.5', 'Use the terms mole fraction and partial pressure.'],
    ['7.1.6', 'Deduce equilibrium-constant expressions in terms of partial pressures.'],
    ['7.1.8', 'Calculate quantities present at equilibrium from appropriate data.'],
  ]],
  ['9701-as-topic-08-kinetics', 25, [
    ['8.2.1', 'Define activation energy as the minimum energy required for a collision to be effective.'],
    ['8.2.2', 'Sketch and use the Boltzmann distribution to explain the significance of activation energy.'],
    ['8.2.3', 'Explain qualitatively, using the Boltzmann distribution and effective-collision frequency, how temperature affects reaction rate.'],
  ]],
]

const pointsByTopic = new Map(groups.map(([topicId, officialPage, rows]) => [
  topicId,
  rows.map(([sourceOutcomeRef, officialText]) => {
    const [, sectionCode, number, letter] = /^(\d+\.\d+)\.(\d+)(?:\(([a-z])\))?$/.exec(sourceOutcomeRef)
    return Object.freeze({
      id: `chemistry-9701-2025-${sectionCode.replace('.', '-')}-${number.padStart(2, '0')}${letter ? '-' + letter : ''}`,
      topicId, sectionCode, outcomeNumber: Number(number), sourceOutcomeRef,
      officialText, sourceTextKind: 'outcome-summary', officialPage,
      officialUrl, sourceSha256, syllabusVersion,
    })
  }),
]))

export function attach9701FirstReviewedOutcomes(id, topics) {
  if (id !== routeId) return topics
  return topics.map((topic) => {
    const points = pointsByTopic.get(topic.id)
    return points ? Object.freeze({
      ...topic,
      points: Object.freeze([...(topic.points || []), ...points]),
      sourceSyllabusVersion: syllabusVersion,
      sourceUrl: officialUrl,
    }) : topic
  })
}
