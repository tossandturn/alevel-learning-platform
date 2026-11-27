import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { questionGroupsFromAiArtifacts } from '../server/aiVerifiedQuestionBank.js'
import {
  buildAiStudentStudyRelease,
  hasValidAiStudentStudyRelease,
  independentSourceReviewBindingSha256,
  sourceReviewInputSha256,
} from './ai-pdf-ingestion/contract.mjs'

const fixturePath = path.resolve('scripts/fixtures/9701-provisional-point-gate-q1.json')
const libraryRoot = path.resolve(process.env.CIE_LIBRARY_ROOT || 'D:/CodexWork/cie-fraft-fetcher/output/pdf')
const fixture = JSON.parse(fs.readFileSync(fixturePath, 'utf8'))
assert.ok(fs.statSync(libraryRoot).isDirectory())

function rebind(artifact) {
  artifact.sourceReview.inputSha256 = sourceReviewInputSha256(artifact)
  if (artifact.independentReview) {
    artifact.independentReview.inputSha256 = artifact.sourceReview.inputSha256
    artifact.independentReview.bindingSha256 = independentSourceReviewBindingSha256(artifact)
  }
  artifact.studentRelease = buildAiStudentStudyRelease({
    ...artifact,
    routeId: artifact.syllabusRouteId,
    independentReview: artifact.independentReview,
  })
  assert.equal(hasValidAiStudentStudyRelease(artifact), true)
  return artifact
}

function groups(artifact) {
  return questionGroupsFromAiArtifacts([artifact], { libraryRoot })
}

assert.equal(groups(fixture).length, 1, 'the exact legacy 9701 double-reviewed fixture must remain loadable')

const emptyPointSet = structuredClone(fixture)
for (const document of [emptyPointSet.candidate, emptyPointSet.verification]) {
  const question = document.questions[0]
  question.tags.syllabusPointIds = []
  delete question.syllabusSourceBinding
}
emptyPointSet.independentReview.result.syllabusPointIds = []
rebind(emptyPointSet)
assert.equal(groups(emptyPointSet).length, 0, '9701 artifacts must not bypass point-use review with an empty point set')

const singleReview = structuredClone(fixture)
delete singleReview.independentReview
rebind(singleReview)
assert.equal(groups(singleReview).length, 0, 'provisional 9701 points must reject a single source review')

const missingBinding = structuredClone(fixture)
delete missingBinding.candidate.questions[0].syllabusSourceBinding
delete missingBinding.verification.questions[0].syllabusSourceBinding
rebind(missingBinding)
assert.equal(groups(missingBinding).length, 0, 'provisional 9701 points must reject a missing official syllabus binding')

const wrongSource = structuredClone(fixture)
for (const document of [wrongSource.candidate, wrongSource.verification]) {
  document.questions[0].syllabusSourceBinding.exam.sha256 = '0'.repeat(64)
  document.questions[0].syllabusSourceBinding.learning.sha256 = '0'.repeat(64)
}
rebind(wrongSource)
assert.equal(groups(wrongSource).length, 0, 'provisional 9701 points must reject the wrong official syllabus digest')

const wrongLocator = structuredClone(fixture)
for (const document of [wrongLocator.candidate, wrongLocator.verification]) {
  document.questions[0].syllabusSourceBinding.exam.outcomes[0].physicalPage += 1
  document.questions[0].syllabusSourceBinding.learning.outcomes[0].physicalPage += 1
}
rebind(wrongLocator)
assert.equal(groups(wrongLocator).length, 0, 'provisional 9701 points must reject a wrong official outcome page')

const historicalExam = structuredClone(fixture)
for (const document of [historicalExam.candidate, historicalExam.verification]) {
  document.questions[0].syllabusSourceBinding.exam = {
    years: '2022-2024',
    sha256: 'c6d803d262e131e01982622c7f05a829fcac926cccbe48640991410665394eba',
    outcomes: [
      { reference: '4.2.1(c)', physicalPage: 22 },
      { reference: '4.2.2', physicalPage: 22 },
      { reference: '3.6.1(a)', physicalPage: 21 },
    ],
  }
}
historicalExam.independentReview.result.examSyllabusBinding = structuredClone(historicalExam.candidate.questions[0].syllabusSourceBinding.exam)
historicalExam.independentReview.result.learningSyllabusBinding = structuredClone(historicalExam.candidate.questions[0].syllabusSourceBinding.learning)
rebind(historicalExam)
assert.equal(groups(historicalExam).length, 1, 'an independently bound official 2022-2024 exam mapping may target the current learning syllabus')

const historicalWithoutIndependentBinding = structuredClone(historicalExam)
delete historicalWithoutIndependentBinding.independentReview.result.examSyllabusBinding
rebind(historicalWithoutIndependentBinding)
assert.equal(groups(historicalWithoutIndependentBinding).length, 0, 'a historical exam mapping must have an exact independent source binding')

const historicalPageMismatch = structuredClone(historicalExam)
for (const document of [historicalPageMismatch.candidate, historicalPageMismatch.verification]) {
  document.questions[0].syllabusSourceBinding.exam.outcomes[0].physicalPage += 1
}
rebind(historicalPageMismatch)
assert.equal(groups(historicalPageMismatch).length, 0, 'a historical exam page that differs from the independent review must remain excluded')

const historicalSynchronizedForgery = structuredClone(historicalExam)
for (const document of [historicalSynchronizedForgery.candidate, historicalSynchronizedForgery.verification]) {
  document.questions[0].syllabusSourceBinding.exam.outcomes[0].physicalPage += 1
}
historicalSynchronizedForgery.independentReview.result.examSyllabusBinding.outcomes[0].physicalPage += 1
rebind(historicalSynchronizedForgery)
assert.equal(groups(historicalSynchronizedForgery).length, 0, 'matching candidate and review claims cannot override the trusted historical reference-to-page catalog')

const historicalSameTopicSubstitution = structuredClone(historicalExam)
for (const document of [historicalSameTopicSubstitution.candidate, historicalSameTopicSubstitution.verification]) {
  document.questions[0].syllabusSourceBinding.exam.outcomes = [{ reference: '4.2.1(d)', physicalPage: 22 }]
}
historicalSameTopicSubstitution.independentReview.result.examSyllabusBinding.outcomes = [{ reference: '4.2.1(d)', physicalPage: 22 }]
rebind(historicalSameTopicSubstitution)
assert.equal(groups(historicalSameTopicSubstitution).length, 0, 'a different valid point from the same historical topic cannot replace the current point set')

const unresolvedPoint = structuredClone(fixture)
const unresolvedPointId = 'chemistry-9701-2025-3-4-01-c'
for (const document of [unresolvedPoint.candidate, unresolvedPoint.verification]) {
  const question = document.questions[0]
  question.tags.primaryTopicId = '9701-as-topic-03-bonding'
  question.tags.secondaryTopicIds = []
  question.tags.syllabusPointIds = [unresolvedPointId]
  question.syllabusSourceBinding = {
    exam: {
      years: '2025-2027',
      sha256: '67a91420ed0bd0fab64b90003c34acc7e87052ecf0f05618000d61d703912d55',
      outcomes: [{ reference: '3.4.1(c)', physicalPage: 20 }],
    },
    learning: {
      years: '2025-2027',
      sha256: '67a91420ed0bd0fab64b90003c34acc7e87052ecf0f05618000d61d703912d55',
      outcomes: [{ reference: '3.4.1(c)', physicalPage: 20 }],
    },
  }
}
unresolvedPoint.independentReview.result.primaryTopicId = '9701-as-topic-03-bonding'
unresolvedPoint.independentReview.result.syllabusPointIds = [unresolvedPointId]
rebind(unresolvedPoint)
assert.equal(groups(unresolvedPoint).length, 0, 'an unresolved PDF-layout point must remain outside the runtime allowlist')

console.log(JSON.stringify({
  status: 'PASS',
  positive: 2,
  rejected: 10,
  fixture: path.relative(process.cwd(), fixturePath).replaceAll('\\', '/'),
}))
