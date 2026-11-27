import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { spatialPdfSourceText } from './lib/coach-pdf-source-text.mjs'
import {
  CAMBRIDGE_9701_A2_TOPICS,
  CAMBRIDGE_9701_AS_TOPICS,
} from '../src/data/syllabus/cambridge-9701-2025-2027.js'

const args = Object.fromEntries(process.argv.slice(2).map((arg) => {
  const equals = arg.indexOf('=')
  return equals < 0 ? [arg, true] : [arg.slice(0, equals), arg.slice(equals + 1)]
}))
assert.ok(args['--pdf'], 'Pass --pdf=<official 9701 syllabus PDF>')
assert.ok(args['--output'], 'Pass --output=<generated module path>')
const syllabusVersion = String(args['--version'] || '2025-2027')
const configs = {
  '2025-2027': {
    sourceSha256: '67a91420ed0bd0fab64b90003c34acc7e87052ecf0f05618000d61d703912d55',
    idYear: '2025',
    exportName: 'CAMBRIDGE_9701_2025_2027_POINT_ROWS',
    counts: [28, 15, 25, 9, 11, 5, 22, 9, 11, 5, 11, 7, 27, 21, 12, 17, 8, 10, 4, 4, 4, 7, 21, 18, 19, 21, 2, 37, 13, 10, 2, 12, 15, 22, 12, 4, 22],
    sections: 90,
    parentOutcomes: 354,
    leafOutcomes: 502,
    samples: [
      ['3.6.1(a)', 21, 'hydrogen bonding'],
      ['4.2.1(c)', 22, 'giant molecular'],
      ['5.1.3(b)', 23, 'combustion'],
      ['19.1.1(a)', 37, 'halogenoalkane with NH₃'],
      ['19.2.1(a)', 37, 'halogenoalkane with KCN'],
      ['19.2.3', 37, 'hydrolysis of nitriles'],
      ['20.1.3', 37, 'monomer(s)'],
      ['29.3.1', 48, 'shape of benzene'],
    ],
  },
  '2022-2024': {
    sourceSha256: 'c6d803d262e131e01982622c7f05a829fcac926cccbe48640991410665394eba',
    idYear: '2022',
    exportName: 'CAMBRIDGE_9701_2022_2024_POINT_ROWS',
    counts: [28, 15, 25, 9, 11, 5, 22, 9, 11, 5, 11, 7, 27, 21, 12, 17, 8, 10, 4, 4, 4, 7, 21, 18, 19, 21, 2, 37, 13, 10, 2, 12, 15, 22, 12, 4, 22],
    sections: 90,
    parentOutcomes: 354,
    leafOutcomes: 502,
    samples: [
      ['3.6.1(a)', 21, 'hydrogen bonding'],
      ['4.2.1(c)', 22, 'giant molecular'],
      ['19.1.1(a)', 35, 'halogenoalkane'],
      ['19.2.1(a)', 35, 'halogenoalkane with KCN'],
      ['19.2.3', 35, 'hydrolysis of nitriles'],
      ['20.1.3', 35, 'monomer(s)'],
      ['22.1.1', 36, 'infrared spectrum'],
      ['29.3.1', 45, 'shape of benzene'],
    ],
  },
}
const config = configs[syllabusVersion]
assert.ok(config, `Unsupported 9701 syllabus version: ${syllabusVersion}`)
const expectedSourceSha256 = config.sourceSha256
const expectedCounts = config.counts
const expectedSections = config.sections
const expectedParentOutcomes = config.parentOutcomes
const expectedLeafOutcomes = config.leafOutcomes
const pdfPath = path.resolve(String(args['--pdf']))
const outputPath = path.resolve(String(args['--output']))
const sourceBytes = fs.readFileSync(pdfPath)
const sourceSha256 = crypto.createHash('sha256').update(sourceBytes).digest('hex')
assert.equal(sourceSha256, expectedSourceSha256, `9701 syllabus PDF digest does not match the pinned ${syllabusVersion} source`)

const topics = [...CAMBRIDGE_9701_AS_TOPICS, ...CAMBRIDGE_9701_A2_TOPICS]
const topicIdByCode = new Map(topics.map((topic) => [Number(topic.code), topic.id]))
assert.equal(topicIdByCode.size, 37)

const normalize = (value) => String(value || '')
  .replace(/\u00ad/g, '')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .replace(/\s+([,.;:])/g, '$1')
  .trim()

const sections = []
const rejectedNumberLines = []
const rejectedParentheticalLines = []
let currentOutcome = null
let inOutcomes = false
let continuedHeaderPending = false

function flushOutcome() {
  if (!currentOutcome) return
  assert.ok(sections.length, 'Outcome found before a syllabus section')
  currentOutcome.parentText = normalize(currentOutcome.parentText)
  currentOutcome.children = currentOutcome.children.map((child) => ({
    ...child,
    text: normalize(child.text),
  }))
  sections.at(-1).outcomes.push(currentOutcome)
  currentOutcome = null
}

function currentSourceOutcomeRef() {
  if (!sections.length) return null
  const outcome = currentOutcome || sections.at(-1).outcomes.at(-1)
  if (!outcome) return null
  const child = outcome.children.at(-1)
  return `${sections.at(-1).sectionCode}.${outcome.number}${child?.letter ? `(${child.letter})` : ''}${child?.roman ? `(${child.roman})` : ''}`
}

const loadingTask = getDocument({
  data: new Uint8Array(sourceBytes),
  disableWorker: true,
  stopAtErrors: true,
  verbosity: 0,
})
const document = await loadingTask.promise
try {
  assert.ok(document.numPages >= 55, '9701 syllabus PDF is shorter than the pinned subject-content range')
  for (let physicalPage = 16; physicalPage <= 55; physicalPage += 1) {
    const page = await document.getPage(physicalPage)
    const content = await page.getTextContent()
    const lines = spatialPdfSourceText(content.items, page.view[3]).split('\n')
    for (const rawLine of lines) {
      const line = rawLine.trim()
      if (!line) continue
      if (line === '(continued)') continue

      const sectionMatch = line.match(/^(\d{1,2})\.(\d+)\s+([A-Z][A-Za-z].*)$/)
      if (sectionMatch) {
        const topicCode = Number(sectionMatch[1])
        assert.ok(topicIdByCode.has(topicCode), `Unknown 9701 topic code ${topicCode}`)
        const sectionCode = `${sectionMatch[1]}.${sectionMatch[2]}`
        const continued = sections.at(-1)?.sectionCode === sectionCode && /\(continued\)/i.test(sectionMatch[3])
        if (!continued) {
          flushOutcome()
          sections.push({
            sectionCode,
            topicCode,
            topicId: topicIdByCode.get(topicCode),
            title: normalize(sectionMatch[3]),
            physicalPage,
            outcomes: [],
          })
        }
        inOutcomes = continued
        continuedHeaderPending = continued
        continue
      }

      const topicMatch = line.match(/^(\d{1,2})\s+([A-Z][A-Za-z].*)$/)
      if (topicMatch && topicIdByCode.has(Number(topicMatch[1]))) {
        flushOutcome()
        inOutcomes = false
        continue
      }
      if (line === 'Learning outcomes') {
        inOutcomes = continuedHeaderPending
        continuedHeaderPending = false
        continue
      }
      if (line.startsWith('Candidates should be able to:')) {
        inOutcomes = true
        continuedHeaderPending = false
        continue
      }
      if (!inOutcomes || !sections.length) continue

      const numberMatch = line.match(/^(\d{1,2})\s{1,3}(.+)$/)
      const expectedNumber = currentOutcome?.number
        ? currentOutcome.number + 1
        : (sections.at(-1).outcomes.at(-1)?.number || 0) + 1
      const hasOutcomeText = numberMatch && /[A-Za-z]{3}/.test(numberMatch[2])
      if (numberMatch && Number(numberMatch[1]) === expectedNumber && hasOutcomeText) {
        flushOutcome()
        continuedHeaderPending = false
        const inlineFirstLetter = numberMatch[2].match(/^(.*?)\s*\(a\)\s+(.+)$/)
        currentOutcome = {
          number: Number(numberMatch[1]),
          physicalPage,
          parentText: inlineFirstLetter ? inlineFirstLetter[1] : numberMatch[2],
          currentLetter: inlineFirstLetter ? 'a' : null,
          children: inlineFirstLetter ? [{
            letter: 'a',
            roman: null,
            physicalPage,
            text: inlineFirstLetter[2],
          }] : [],
        }
        continue
      }
      if (numberMatch) {
        rejectedNumberLines.push({
          physicalPage,
          sectionCode: sections.at(-1).sectionCode,
          expectedNumber,
          targetSourceOutcomeRef: currentSourceOutcomeRef(),
          line,
        })
      }
      if (!currentOutcome) continue

      const romanMatch = line.match(/^\((i{1,3}|iv)\)\s*(.+)$/)
      if (romanMatch && currentOutcome.currentLetter) {
        const romanOrder = ['i', 'ii', 'iii', 'iv', 'v', 'vi']
        const priorRomans = currentOutcome.children.filter((child) => (
          child.letter === currentOutcome.currentLetter && child.roman
        ))
        if (romanMatch[1] === romanOrder[priorRomans.length]) {
          continuedHeaderPending = false
          currentOutcome.children.push({
            letter: currentOutcome.currentLetter,
            roman: romanMatch[1],
            physicalPage,
            text: romanMatch[2],
          })
          continue
        }
      }
      const letterMatch = line.match(/^\(([a-z])\)\s*(.+)$/)
      if (letterMatch) {
        const expectedLetter = currentOutcome.currentLetter
          ? String.fromCharCode(currentOutcome.currentLetter.charCodeAt(0) + 1)
          : 'a'
        if (letterMatch[1] === expectedLetter) {
          continuedHeaderPending = false
          currentOutcome.currentLetter = letterMatch[1]
          currentOutcome.children.push({
            letter: letterMatch[1],
            roman: null,
            physicalPage,
            text: letterMatch[2],
          })
          continue
        }
      }
      if (/^\([a-ziv]+\)\s/.test(line)) {
        rejectedParentheticalLines.push({
          physicalPage,
          sectionCode: sections.at(-1).sectionCode,
          outcomeNumber: currentOutcome.number,
          line,
        })
      }

      if (continuedHeaderPending) continue
      if (currentOutcome.children.length) currentOutcome.children.at(-1).text += ` ${line}`
      else currentOutcome.parentText += ` ${line}`
    }
  }
  flushOutcome()
} finally {
  await document.destroy()
}

function pointId({ sectionCode, number, letter, roman }) {
  const [topic, section] = sectionCode.split('.')
  return `chemistry-9701-${config.idYear}-${topic}-${section}-${String(number).padStart(2, '0')}${letter ? `-${letter}` : ''}${roman ? `-${roman}` : ''}`
}

const rows = []
let parentOutcomeCount = 0
for (const section of sections) {
  for (const outcome of section.outcomes) {
    parentOutcomeCount += 1
    const byLetter = new Map()
    for (const child of outcome.children) {
      if (!byLetter.has(child.letter)) byLetter.set(child.letter, [])
      byLetter.get(child.letter).push(child)
    }
    if (!byLetter.size) {
      const sourceOutcomeRef = `${section.sectionCode}.${outcome.number}`
      rows.push({
        id: pointId({ sectionCode: section.sectionCode, number: outcome.number }),
        topicId: section.topicId,
        sectionCode: section.sectionCode,
        outcomeNumber: outcome.number,
        sourceOutcomeRef,
        officialText: outcome.parentText,
        officialPage: outcome.physicalPage,
        sourceTextKind: 'official-outcome-excerpt',
      })
      continue
    }
    for (const [letter, children] of byLetter) {
      const romanChildren = children.filter((child) => child.roman)
      if (!romanChildren.length) {
        const child = children.at(-1)
        const sourceOutcomeRef = `${section.sectionCode}.${outcome.number}(${letter})`
        rows.push({
          id: pointId({ sectionCode: section.sectionCode, number: outcome.number, letter }),
          topicId: section.topicId,
          sectionCode: section.sectionCode,
          outcomeNumber: outcome.number,
          sourceOutcomeRef,
          officialText: normalize(`${outcome.parentText} ${child.text}`),
          officialPage: child.physicalPage,
          sourceTextKind: 'official-outcome-excerpt',
        })
        continue
      }
      const letterStem = children.find((child) => !child.roman)?.text || ''
      for (const child of romanChildren) {
        const sourceOutcomeRef = `${section.sectionCode}.${outcome.number}(${letter})(${child.roman})`
        rows.push({
          id: pointId({ sectionCode: section.sectionCode, number: outcome.number, letter, roman: child.roman }),
          topicId: section.topicId,
          sectionCode: section.sectionCode,
          outcomeNumber: outcome.number,
          sourceOutcomeRef,
          officialText: normalize(`${outcome.parentText} ${letterStem} ${child.text}`),
          officialPage: child.physicalPage,
          sourceTextKind: 'official-outcome-excerpt',
        })
      }
    }
  }
}

const sectionNumberSummary = sections.map((section) => ({
  sectionCode: section.sectionCode,
  physicalPage: section.physicalPage,
  outcomeNumbers: section.outcomes.map((outcome) => outcome.number),
}))
if (sections.length !== expectedSections || parentOutcomeCount !== expectedParentOutcomes) {
  console.error(JSON.stringify({ sections: sections.length, parentOutcomeCount, sectionNumberSummary }, null, 2))
}
assert.equal(sections.length, expectedSections)
assert.equal(parentOutcomeCount, expectedParentOutcomes)
if (rows.length !== expectedLeafOutcomes) {
  console.error(JSON.stringify({
    leafOutcomes: rows.length,
    topicCounts: topics.map((topic) => ({
      topicId: topic.id,
      points: rows.filter((row) => row.topicId === topic.id).length,
    })),
    rejectedParentheticalLines,
  }, null, 2))
}
assert.equal(rows.length, expectedLeafOutcomes)
for (const section of sections) {
  assert.deepEqual(
    section.outcomes.map((outcome) => outcome.number),
    Array.from({ length: section.outcomes.length }, (_, index) => index + 1),
    `Non-contiguous outcome numbering in ${section.sectionCode}`,
  )
}
const expectedRejectedNumberLines = syllabusVersion === '2025-2027' ? [{
  physicalPage: 20,
  sectionCode: '3.4',
  expectedNumber: 2,
  targetSourceOutcomeRef: '3.4.1(c)',
  line: '4 2 6',
}, {
  physicalPage: 28,
  sectionCode: '11.3',
  expectedNumber: 3,
  targetSourceOutcomeRef: '11.3.2(a)',
  line: '3 2',
}, {
  physicalPage: 35,
  sectionCode: '16.1',
  expectedNumber: 5,
  targetSourceOutcomeRef: '16.1.4',
  line: '2 2',
}, {
  physicalPage: 36,
  sectionCode: '17.1',
  expectedNumber: 7,
  targetSourceOutcomeRef: '17.1.6',
  line: '2 2',
}, {
  physicalPage: 43,
  sectionCode: '26.2',
  expectedNumber: 4,
  targetSourceOutcomeRef: '26.2.3(b)',
  line: '2 8',
}, {
  physicalPage: 45,
  sectionCode: '28.2',
  expectedNumber: 4,
  targetSourceOutcomeRef: '28.2.3(a)',
  line: '2 3',
}, {
  physicalPage: 45,
  sectionCode: '28.2',
  expectedNumber: 4,
  targetSourceOutcomeRef: '28.2.3(b)',
  line: '2 4',
}, {
  physicalPage: 45,
  sectionCode: '28.2',
  expectedNumber: 10,
  targetSourceOutcomeRef: '28.2.9(a)',
  line: '4 2 4',
}, {
  physicalPage: 46,
  sectionCode: '28.4',
  expectedNumber: 2,
  targetSourceOutcomeRef: '28.4.1(a)',
  line: '3 4 2 2 2 2 2 2 2 2 2',
}, {
  physicalPage: 46,
  sectionCode: '28.4',
  expectedNumber: 2,
  targetSourceOutcomeRef: '28.4.1(b)',
  line: '2 2 2 2 3 2 2 2 2 2 2 2',
}, {
  physicalPage: 49,
  sectionCode: '30.1',
  expectedNumber: 2,
  targetSourceOutcomeRef: '30.1.1(b)',
  line: '25 °C and 60 °C',
}] : syllabusVersion === '2022-2024' ? [{
  physicalPage: 20,
  sectionCode: '3.4',
  expectedNumber: 2,
  targetSourceOutcomeRef: '3.4.1(c)',
  line: '4 2 6',
}, {
  physicalPage: 26,
  sectionCode: '11.3',
  expectedNumber: 3,
  targetSourceOutcomeRef: '11.3.2(a)',
  line: '3 2',
}, {
  physicalPage: 33,
  sectionCode: '16.1',
  expectedNumber: 5,
  targetSourceOutcomeRef: '16.1.4',
  line: '2 2',
}, {
  physicalPage: 34,
  sectionCode: '17.1',
  expectedNumber: 7,
  targetSourceOutcomeRef: '17.1.6',
  line: '2 2',
}, {
  physicalPage: 40,
  sectionCode: '26.2',
  expectedNumber: 4,
  targetSourceOutcomeRef: '26.2.3(b)',
  line: '2 8',
}, {
  physicalPage: 42,
  sectionCode: '28.2',
  expectedNumber: 4,
  targetSourceOutcomeRef: '28.2.3(a)',
  line: '2 3',
}, {
  physicalPage: 42,
  sectionCode: '28.2',
  expectedNumber: 4,
  targetSourceOutcomeRef: '28.2.3(b)',
  line: '2 4',
}, {
  physicalPage: 42,
  sectionCode: '28.2',
  expectedNumber: 10,
  targetSourceOutcomeRef: '28.2.9(a)',
  line: '4 2 4',
}, {
  physicalPage: 43,
  sectionCode: '28.4',
  expectedNumber: 2,
  targetSourceOutcomeRef: '28.4.1(a)',
  line: '3 4 2 2 2 2 2 2 2 2 2',
}, {
  physicalPage: 43,
  sectionCode: '28.4',
  expectedNumber: 2,
  targetSourceOutcomeRef: '28.4.1(b)',
  line: '2 2 2 2 3 2 2 2 2 2 2 2',
}, {
  physicalPage: 46,
  sectionCode: '30.1',
  expectedNumber: 2,
  targetSourceOutcomeRef: '30.1.1(b)',
  line: '25 °C and 60 °C',
}] : null
if (!expectedRejectedNumberLines) {
  console.error(JSON.stringify({ syllabusVersion, rejectedNumberLines }, null, 2))
  throw new Error(`Expected rejected numeric lines are not yet pinned for ${syllabusVersion}.`)
}
assert.deepEqual(rejectedNumberLines, expectedRejectedNumberLines)
assert.deepEqual(rejectedParentheticalLines, [])
const unresolvedSourceOutcomeRefs = [...new Set(rejectedNumberLines.map((entry) => entry.targetSourceOutcomeRef))].sort()
for (const row of rows) {
  row.sourceTextIntegrity = unresolvedSourceOutcomeRefs.includes(row.sourceOutcomeRef)
    ? 'unresolved-pdf-layout'
    : 'structurally-extracted'
}
assert.equal(new Set(rows.map((row) => row.id)).size, rows.length, 'Generated 9701 point IDs must be unique')
assert.equal(new Set(rows.map((row) => `${row.topicId}:${row.sourceOutcomeRef}`)).size, rows.length, 'Generated 9701 source references must be unique within topics')
assert.deepEqual(topics.map((topic) => rows.filter((row) => row.topicId === topic.id).length), expectedCounts)

const rowsByRef = new Map(rows.map((row) => [row.sourceOutcomeRef, row]))
for (const [sourceOutcomeRef, page, textFragment] of config.samples) {
  const row = rowsByRef.get(sourceOutcomeRef)
  assert.ok(row, `Missing generated 9701 outcome ${sourceOutcomeRef}`)
  assert.equal(row.officialPage, page, `Wrong official page for ${sourceOutcomeRef}`)
  assert.ok(row.officialText.includes(textFragment), `Wrong official text for ${sourceOutcomeRef}`)
}

const header = `/* Generated from Cambridge 9701 ${syllabusVersion} official syllabus PDF. Do not hand-edit. */\n`
const runtimeRows = rows.map(({ officialText: _officialText, sourceTextKind: _sourceTextKind, ...row }) => row)
const machineTextSha256 = crypto.createHash('sha256').update(JSON.stringify(rows.map((row) => ({
  sourceOutcomeRef: row.sourceOutcomeRef,
  officialText: row.officialText,
})))).digest('hex')
const moduleText = `${header}export const ${config.exportName} = Object.freeze(${JSON.stringify(runtimeRows, null, 2)})\n`
const audit = {
  schemaVersion: `cambridge-9701-${syllabusVersion}-outcome-extraction-audit.v1`,
  status: 'PROVISIONAL_STRUCTURAL_EXTRACTION_REQUIRES_POINT_USE_REVIEW',
  assurance: 'PDF.js structural extraction only. Every released question must carry a separately bound point-use review; generated prose is not student-facing source truth.',
  sourceSha256,
  syllabusVersion,
  machineTextSha256,
  physicalPages: { first: 16, last: 55 },
  sections: sections.map((section) => ({
    sectionCode: section.sectionCode,
    topicId: section.topicId,
    title: section.title,
    physicalPage: section.physicalPage,
    parentOutcomeNumbers: section.outcomes.map((outcome) => outcome.number),
    leafOutcomeRefs: rows.filter((row) => row.sectionCode === section.sectionCode).map((row) => row.sourceOutcomeRef),
  })),
  rejectedNumberLines,
  rejectedParentheticalLines,
  unresolvedSourceOutcomeRefs,
}
const auditText = `${JSON.stringify(audit, null, 2)}\n`
fs.mkdirSync(path.dirname(outputPath), { recursive: true })
fs.writeFileSync(outputPath, moduleText, { encoding: 'utf8', flag: args['--force'] ? 'w' : 'wx' })
fs.writeFileSync(`${outputPath}.audit.json`, auditText, { encoding: 'utf8', flag: args['--force'] ? 'w' : 'wx' })
console.log(JSON.stringify({
  status: 'PASS',
  sourceSha256,
  sections: sections.length,
  parentOutcomes: parentOutcomeCount,
  points: rows.length,
  outputPath,
  outputSha256: crypto.createHash('sha256').update(moduleText).digest('hex'),
  auditSha256: crypto.createHash('sha256').update(auditText).digest('hex'),
}))
