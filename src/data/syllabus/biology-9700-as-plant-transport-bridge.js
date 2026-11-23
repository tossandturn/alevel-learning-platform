const routeId = 'cie-9700-as-biology'
const topicId = '9700-as-topic-07'
const syllabusVersion = '2025-2027'
const officialUrl = 'https://www.cambridgeinternational.org/Images/664560-2025-2027-syllabus.pdf'
const sourceSha256 = '26e88f91111090fde83a074da05eebc6ba82cf42848b8ef96082ad10b0817339'

const points = Object.freeze([
  ['7.1', 4, 'relate the structure of xylem vessel elements, phloem sieve tube elements and companion cells to their functions'],
  ['7.2', 3, 'explain that transpiration involves the evaporation of water from the internal surfaces of leaves followed by diffusion of water vapour to the atmosphere'],
].map(([sectionCode, outcomeNumber, officialText]) => Object.freeze({
  id: `biology-9700-2025-${sectionCode.replace('.', '-')}-${String(outcomeNumber).padStart(2, '0')}`,
  topicId,
  sectionCode,
  outcomeNumber,
  officialText,
  officialPage: 26,
  officialUrl,
  sourceSha256,
  syllabusVersion,
})))

export function attach9700AsPlantTransport(selectedRouteId, topics) {
  if (selectedRouteId !== routeId) return topics
  return topics.map((topic) => topic.id === topicId
    ? Object.freeze({
        ...topic,
        officialPage: 26,
        points,
        sourceSyllabusVersion: syllabusVersion,
        sourceUrl: officialUrl,
      })
    : topic)
}
