import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createAiVerifiedQuestionBankLoader, questionGroupsFromAiArtifacts } from '../server/aiVerifiedQuestionBank.js'
import { CAMBRIDGE_9701_PAPER_IDENTITIES } from '../src/data/syllabus/chemistry-9701-paper-identities.generated.js'
import {
  buildAiStudentStudyRelease,
  hasValidAiStudentStudyRelease,
  independentSourceReviewBindingSha256,
  sourceReviewInputSha256,
  artifactId,
} from './ai-pdf-ingestion/contract.mjs'

const fixturePath = path.resolve('scripts/fixtures/9701-provisional-point-gate-q1.json')
const libraryRoot = path.resolve(process.env.CIE_LIBRARY_ROOT || 'D:/CodexWork/cie-fraft-fetcher/output/pdf')
const fixture = JSON.parse(fs.readFileSync(fixturePath, 'utf8'))
assert.ok(fs.statSync(libraryRoot).isDirectory())
const scratchParent = process.platform === 'win32' && fs.existsSync('D:\\CodexWork') ? 'D:\\CodexWork' : os.tmpdir()
const cleanupRoots = []
process.on('exit', () => {
  for (const root of cleanupRoots) fs.rmSync(root, { recursive: true, force: true })
})

function trackedTemporaryRoot(root) {
  cleanupRoots.push(root)
  return root
}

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

function groups(artifact, root = libraryRoot) {
  return questionGroupsFromAiArtifacts([artifact], { libraryRoot: root })
}

function temporaryArtifactRoot(artifact, prefix) {
  const root = fs.mkdtempSync(path.join(scratchParent, prefix))
  const paperRoot = path.join(root, artifact.paperId)
  fs.mkdirSync(paperRoot, { recursive: true })
  fs.writeFileSync(path.join(paperRoot, 'q1.json'), `${JSON.stringify(artifact)}\n`, 'utf8')
  return trackedTemporaryRoot(root)
}

function temporaryLibraryWithFixture(prefix) {
  const root = fs.mkdtempSync(path.join(scratchParent, prefix))
  for (const relativePath of [fixture.source.questionPdfRelativePath, fixture.source.markSchemePdfRelativePath]) {
    const target = path.join(root, relativePath)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.copyFileSync(path.join(libraryRoot, relativePath), target)
  }
  return trackedTemporaryRoot(root)
}

function sameSizeCorruption(filePath) {
  const bytes = fs.readFileSync(filePath)
  const corrupted = Buffer.from(bytes)
  const index = Math.max(0, Math.min(corrupted.length - 1, 256))
  corrupted[index] ^= 0xff
  assert.equal(corrupted.length, bytes.length)
  assert.notDeepEqual(corrupted, bytes)
  return corrupted
}

const paperIdentityByFile = new Map(CAMBRIDGE_9701_PAPER_IDENTITIES.map((paper) => [paper.file, paper]))

function retargetPaper(artifact, questionFile) {
  const question = paperIdentityByFile.get(questionFile)
  const markScheme = CAMBRIDGE_9701_PAPER_IDENTITIES.find((paper) => (
    paper.kind === 'ms' && paper.pairKey === question?.pairKey
  ))
  assert.ok(question?.kind === 'qp' && markScheme, `missing trusted QP/MS identity for ${questionFile}`)
  const paperId = `cie-9701-${question.file.replace(/\.pdf$/i, '')}`
  artifact.paperId = paperId
  artifact.source.questionPdfRelativePath = `9701/${question.file}`
  artifact.source.markSchemePdfRelativePath = `9701/${markScheme.file}`
  artifact.source.questionPdfSha256 = question.sha256
  artifact.source.markSchemePdfSha256 = markScheme.sha256
  delete artifact.source.questionPdfPath
  delete artifact.source.markSchemePdfPath
  artifact.artifactId = artifactId({
    paperId,
    questionPdfSha256: question.sha256,
    markSchemePdfSha256: markScheme.sha256,
  })
  for (const document of [artifact.candidate, artifact.verification]) {
    document.questions[0].sourceQuestionId = `${paperId}:q1`
  }
  artifact.independentReview.sourceQuestionId = `${paperId}:q1`
  artifact.independentReview.result.sourceQuestionId = `${paperId}:q1`
  artifact.independentReview.result.paperId = paperId
  artifact.independentReview.evidence.questionPdfSha256 = question.sha256
  artifact.independentReview.evidence.markSchemePdfSha256 = markScheme.sha256
  artifact.independentReview.result.evidence.questionPdfSha256 = question.sha256
  artifact.independentReview.result.evidence.markSchemePdfSha256 = markScheme.sha256
  return artifact
}

assert.equal(groups(fixture).length, 1, 'the exact legacy 9701 double-reviewed fixture must remain loadable')
const productionFixtureArtifactRoot = temporaryArtifactRoot(fixture, 'stem-9701-production-loader-positive-')
const productionFixtureLibraryRoot = temporaryLibraryWithFixture('stem-9701-production-loader-library-')
const productionFixtureLoader = createAiVerifiedQuestionBankLoader({ artifactRoot: productionFixtureArtifactRoot, libraryRoot: productionFixtureLibraryRoot })
const originalReadFileSync = fs.readFileSync
let productionPdfReadCalls = 0
let productionPdfReadBytes = 0
let coldPdfReadCalls
let coldPdfReadBytes
fs.readFileSync = function measuredReadFileSync(filePath, ...args) {
  if (String(filePath).toLowerCase().endsWith('.pdf')) {
    productionPdfReadCalls += 1
    productionPdfReadBytes += fs.statSync(filePath).size
  }
  return originalReadFileSync.call(fs, filePath, ...args)
}
let coldLoadMs
let warmLoadMs
try {
  const coldStartedAt = process.hrtime.bigint()
  assert.equal(productionFixtureLoader().groups.length, 1, 'the production loader must preserve the exact reviewed 9701 fixture')
  coldLoadMs = Number(process.hrtime.bigint() - coldStartedAt) / 1e6
  assert.equal(productionPdfReadCalls, 4, 'cold 9701 validation must hash QP/MS before and during group admission')
  assert.equal(productionPdfReadBytes, 2 * (
    fs.statSync(path.join(productionFixtureLibraryRoot, fixture.source.questionPdfRelativePath)).size
    + fs.statSync(path.join(productionFixtureLibraryRoot, fixture.source.markSchemePdfRelativePath)).size
  ))
  coldPdfReadCalls = productionPdfReadCalls
  coldPdfReadBytes = productionPdfReadBytes
  const warmStartedAt = process.hrtime.bigint()
  assert.equal(productionFixtureLoader().groups.length, 1)
  warmLoadMs = Number(process.hrtime.bigint() - warmStartedAt) / 1e6
  assert.equal(productionPdfReadCalls, coldPdfReadCalls, 'a warm student request must not re-read source PDF bytes')
  assert.equal(productionPdfReadBytes, coldPdfReadBytes, 'a warm student request must not re-hash source PDFs')
} finally {
  fs.readFileSync = originalReadFileSync
}

const inPlaceLibraryRoot = temporaryLibraryWithFixture('stem-9701-in-place-rewrite-')
const inPlaceArtifactRoot = temporaryArtifactRoot(fixture, 'stem-9701-in-place-artifact-')
const inPlaceLoader = createAiVerifiedQuestionBankLoader({ artifactRoot: inPlaceArtifactRoot, libraryRoot: inPlaceLibraryRoot })
assert.equal(inPlaceLoader().groups.length, 1)
const inPlaceQuestionPath = path.join(inPlaceLibraryRoot, fixture.source.questionPdfRelativePath)
const inPlaceStat = fs.statSync(inPlaceQuestionPath)
fs.writeFileSync(inPlaceQuestionPath, sameSizeCorruption(inPlaceQuestionPath))
fs.utimesSync(inPlaceQuestionPath, inPlaceStat.atime, inPlaceStat.mtime)
assert.equal(inPlaceLoader().groups.length, 0, 'same-size in-place mutation with restored mtime must invalidate the warm cache')

const renamedLibraryRoot = temporaryLibraryWithFixture('stem-9701-atomic-rename-')
const renamedArtifactRoot = temporaryArtifactRoot(fixture, 'stem-9701-atomic-artifact-')
const renamedLoader = createAiVerifiedQuestionBankLoader({ artifactRoot: renamedArtifactRoot, libraryRoot: renamedLibraryRoot })
assert.equal(renamedLoader().groups.length, 1)
const renamedQuestionPath = path.join(renamedLibraryRoot, fixture.source.questionPdfRelativePath)
const renamedStat = fs.statSync(renamedQuestionPath)
const replacementPath = `${renamedQuestionPath}.replacement`
const originalPath = `${renamedQuestionPath}.original`
fs.writeFileSync(replacementPath, sameSizeCorruption(renamedQuestionPath))
fs.utimesSync(replacementPath, renamedStat.atime, renamedStat.mtime)
fs.renameSync(renamedQuestionPath, originalPath)
fs.renameSync(replacementPath, renamedQuestionPath)
assert.equal(renamedLoader().groups.length, 0, 'same-size replacement with restored mtime must invalidate the warm cache')

const betweenReadsLibraryRoot = temporaryLibraryWithFixture('stem-9701-between-hashes-')
const betweenReadsArtifactRoot = temporaryArtifactRoot(fixture, 'stem-9701-between-hashes-artifact-')
const betweenReadsQuestionPath = path.join(betweenReadsLibraryRoot, fixture.source.questionPdfRelativePath)
const betweenReadsLoader = createAiVerifiedQuestionBankLoader({ artifactRoot: betweenReadsArtifactRoot, libraryRoot: betweenReadsLibraryRoot })
let questionPdfReads = 0
fs.readFileSync = function mutateBetweenHashPasses(filePath, ...args) {
  const bytes = originalReadFileSync.call(fs, filePath, ...args)
  if (path.resolve(String(filePath)) === path.resolve(betweenReadsQuestionPath) && ++questionPdfReads === 1) {
    const stat = fs.statSync(betweenReadsQuestionPath)
    const corrupted = Buffer.from(bytes)
    corrupted[Math.max(0, Math.min(corrupted.length - 1, 256))] ^= 0xff
    fs.writeFileSync(betweenReadsQuestionPath, corrupted)
    fs.utimesSync(betweenReadsQuestionPath, stat.atime, stat.mtime)
  }
  return bytes
}
try {
  assert.equal(betweenReadsLoader().groups.length, 0, 'replacement between outer and inner SHA checks must fail closed')
  assert.equal(questionPdfReads, 1, 'the outer stable-snapshot check must reject a mutation before inner admission')
} finally {
  fs.readFileSync = originalReadFileSync
}

const afterInnerHashLibraryRoot = temporaryLibraryWithFixture('stem-9701-after-inner-hashes-')
const afterInnerHashArtifactRoot = temporaryArtifactRoot(fixture, 'stem-9701-after-inner-hashes-artifact-')
const afterInnerQuestionPath = path.join(afterInnerHashLibraryRoot, fixture.source.questionPdfRelativePath)
const afterInnerMarkSchemePath = path.join(afterInnerHashLibraryRoot, fixture.source.markSchemePdfRelativePath)
const afterInnerHashLoader = createAiVerifiedQuestionBankLoader({
  artifactRoot: afterInnerHashArtifactRoot,
  libraryRoot: afterInnerHashLibraryRoot,
})
let markSchemePdfReads = 0
fs.readFileSync = function mutateAfterFinalInnerHash(filePath, ...args) {
  const bytes = originalReadFileSync.call(fs, filePath, ...args)
  if (path.resolve(String(filePath)) === path.resolve(afterInnerMarkSchemePath) && ++markSchemePdfReads === 2) {
    const questionBytes = originalReadFileSync.call(fs, afterInnerQuestionPath)
    const corrupted = Buffer.from(questionBytes)
    corrupted[Math.max(0, Math.min(corrupted.length - 1, 256))] ^= 0xff
    const stat = fs.statSync(afterInnerQuestionPath)
    fs.writeFileSync(afterInnerQuestionPath, corrupted)
    fs.utimesSync(afterInnerQuestionPath, stat.atime, stat.mtime)
  }
  return bytes
}
try {
  assert.equal(afterInnerHashLoader().groups.length, 0, 'replacement after the final inner hash must fail before admission')
  assert.equal(afterInnerHashLoader().groups.length, 0, 'a rejected late replacement must not become a warm cached group')
  assert.equal(questionGroupsFromAiArtifacts([fixture], { libraryRoot: afterInnerHashLibraryRoot }).length, 0)
  assert.equal(markSchemePdfReads >= 2, true)
} finally {
  fs.readFileSync = originalReadFileSync
}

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

const currentPaperClaimingHistorical = structuredClone(fixture)
for (const document of [currentPaperClaimingHistorical.candidate, currentPaperClaimingHistorical.verification]) {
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
currentPaperClaimingHistorical.independentReview.result.examSyllabusBinding = structuredClone(currentPaperClaimingHistorical.candidate.questions[0].syllabusSourceBinding.exam)
currentPaperClaimingHistorical.independentReview.result.learningSyllabusBinding = structuredClone(currentPaperClaimingHistorical.candidate.questions[0].syllabusSourceBinding.learning)
rebind(currentPaperClaimingHistorical)
assert.equal(groups(currentPaperClaimingHistorical).length, 0, 'a 2025 paper must not claim the 2022-2024 exam syllabus')

const historicalExam = retargetPaper(structuredClone(currentPaperClaimingHistorical), '9701_w23_qp_11.pdf')
historicalExam.independentReview.result.examSyllabusBinding = structuredClone(historicalExam.candidate.questions[0].syllabusSourceBinding.exam)
historicalExam.independentReview.result.learningSyllabusBinding = structuredClone(historicalExam.candidate.questions[0].syllabusSourceBinding.learning)
rebind(historicalExam)
assert.equal(groups(historicalExam).length, 1, 'an independently bound 2023 paper may use the official 2022-2024 exam mapping and current learning syllabus')

const filenameManifestMismatch = structuredClone(historicalExam)
filenameManifestMismatch.source.questionPdfSha256 = fixture.source.questionPdfSha256
filenameManifestMismatch.source.markSchemePdfSha256 = fixture.source.markSchemePdfSha256
filenameManifestMismatch.artifactId = artifactId({
  paperId: filenameManifestMismatch.paperId,
  questionPdfSha256: filenameManifestMismatch.source.questionPdfSha256,
  markSchemePdfSha256: filenameManifestMismatch.source.markSchemePdfSha256,
})
filenameManifestMismatch.independentReview.result.evidence.questionPdfSha256 = filenameManifestMismatch.source.questionPdfSha256
filenameManifestMismatch.independentReview.result.evidence.markSchemePdfSha256 = filenameManifestMismatch.source.markSchemePdfSha256
filenameManifestMismatch.independentReview.evidence.questionPdfSha256 = filenameManifestMismatch.source.questionPdfSha256
filenameManifestMismatch.independentReview.evidence.markSchemePdfSha256 = filenameManifestMismatch.source.markSchemePdfSha256
rebind(filenameManifestMismatch)
assert.equal(groups(filenameManifestMismatch).length, 0, 'a trusted filename paired with different source hashes must remain excluded')

const renamedBytesRoot = trackedTemporaryRoot(fs.mkdtempSync(path.join(scratchParent, 'stem-9701-renamed-source-')))
const renamedBytesSubjectRoot = path.join(renamedBytesRoot, '9701')
fs.mkdirSync(renamedBytesSubjectRoot, { recursive: true })
fs.copyFileSync(path.join(libraryRoot, '9701', '9701_s25_qp_12.pdf'), path.join(renamedBytesSubjectRoot, '9701_w23_qp_11.pdf'))
fs.copyFileSync(path.join(libraryRoot, '9701', '9701_s25_ms_12.pdf'), path.join(renamedBytesSubjectRoot, '9701_w23_ms_11.pdf'))
assert.equal(groups(historicalExam, renamedBytesRoot).length, 0, 'renamed source bytes must not inherit the trusted filename identity')
const renamedBytesArtifactRoot = temporaryArtifactRoot(historicalExam, 'stem-9701-production-loader-renamed-')
assert.equal(
  createAiVerifiedQuestionBankLoader({ artifactRoot: renamedBytesArtifactRoot, libraryRoot: renamedBytesRoot })().groups.length,
  0,
  'the production loader must reject trusted names backed by different bytes',
)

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

const historicalPaperClaimingCurrent = structuredClone(historicalExam)
for (const document of [historicalPaperClaimingCurrent.candidate, historicalPaperClaimingCurrent.verification]) {
  document.questions[0].syllabusSourceBinding.exam = structuredClone(document.questions[0].syllabusSourceBinding.learning)
}
historicalPaperClaimingCurrent.independentReview.result.examSyllabusBinding = structuredClone(historicalPaperClaimingCurrent.candidate.questions[0].syllabusSourceBinding.exam)
rebind(historicalPaperClaimingCurrent)
assert.equal(groups(historicalPaperClaimingCurrent).length, 0, 'a 2023 paper must not claim the 2025-2027 exam syllabus')

const unsupportedExamYear = retargetPaper(structuredClone(fixture), '9701_s21_qp_12.pdf')
rebind(unsupportedExamYear)
assert.equal(groups(unsupportedExamYear).length, 0, 'a paper outside the pinned exam-syllabus coverage must remain excluded')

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
  rejected: 15,
  productionLoader: {
    coldPdfReadCalls,
    coldPdfReadBytes,
    coldLoadMs: Number(coldLoadMs.toFixed(3)),
    warmLoadMs: Number(warmLoadMs.toFixed(3)),
  },
  fixture: path.relative(process.cwd(), fixturePath).replaceAll('\\', '/'),
}))
