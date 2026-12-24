import type {
  AssessmentQuestion,
  ChapterBlueprintAnalysis,
  ExamBlueprint,
  GeneratedFinalExamPaper,
  GradeAssessmentResponse,
  PyqChapterHotspot,
  PyqHotspotsData,
  PyqSubjectPattern,
} from '../types';
import type { AnalyzedBlueprintSubjectGroup } from './blueprintEngine';

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data;
}

export interface ParsedSyllabusResponse {
  examName: string;
  totalMarks: number;
  durationMinutes: number;
  excludedTerm1Count?: number;
  excludedSummary?: string;
  subjects: Array<{
    name: string;
    totalMarks: number;
    tier: 1 | 2 | 3;
    chapters: Array<{
      title: string;
      marksWeightage: number;
      termOrigin?: 'Term-2' | 'Term-1 Carryover' | string;
      recommendedStatus?: 'Pending' | 'Needs Revision' | string;
      notes?: string;
    }>;
  }>;
  blueprintSections: Array<{
    name: string;
    questionType: string;
    count: number;
    marksPerQuestion: number;
    description: string;
  }>;
}

export function apiParseSyllabus(payload: {
  extractedText?: string;
  pdfBase64?: string;
  fileName?: string;
}): Promise<ParsedSyllabusResponse> {
  return postJson<ParsedSyllabusResponse>('/api/gemini/parse-syllabus', payload);
}

export interface PlaylistImportResponse {
  playlistTitle: string;
  totalVideosExtracted: number;
  totalVideosMapped: number;
  matchedChapters: Array<{
    chapterId: string;
    chapterTitle: string;
    videos: Array<{
      videoId: string;
      title: string;
      label: string;
    }>;
  }>;
  missingChapters: Array<{
    chapterId: string;
    chapterTitle: string;
  }>;
  unmatchedVideos: Array<{
    videoId: string;
    title: string;
  }>;
}

export function apiImportYoutubePlaylist(payload: {
  playlistUrl?: string;
  manualVideoLines?: string;
  subjectName: string;
  chapters: Array<{ id: string; title: string }>;
}): Promise<PlaylistImportResponse> {
  return postJson<PlaylistImportResponse>('/api/youtube/import-playlist', payload);
}

export function apiGenerateShortNotes(payload: {
  subjectName: string;
  chapterTitle: string;
  existingNotes: string;
  marksWeightage?: number;
  examName?: string;
}): Promise<{ notes: string }> {
  return postJson<{ notes: string }>('/api/gemini/short-notes', payload);
}

export interface GeneratedDppResponse {
  title: string;
  totalMarks: number;
  questions: AssessmentQuestion[];
}

export function apiGenerateDpp(payload: {
  subjectName: string;
  chapterTitle: string;
  marksWeightage?: number;
  notes: string;
  blueprint: ExamBlueprint;
  pyqSubjectPattern?: PyqSubjectPattern | null;
  pyqChapterHotspot?: PyqChapterHotspot | null;
  chapterBlueprintAnalysis?: ChapterBlueprintAnalysis | null;
}): Promise<GeneratedDppResponse> {
  return postJson<GeneratedDppResponse>('/api/gemini/generate-dpp', payload);
}

export interface AnalyzeBlueprintResponse {
  blueprintId: string;
  title: string;
  examLabel: string;
  summary: string;
  subjects: AnalyzedBlueprintSubjectGroup[];
}

export function apiAnalyzeBlueprint(payload: {
  examLabel?: string;
  targetSubjectId?: string;
  allSubjects: Array<{
    id: string;
    name: string;
    totalMarks: number;
    chapters: Array<{ id: string; title: string; marksWeightage: number }>;
  }>;
  fileBase64?: string;
  mimeType?: string;
  fileName?: string;
  blueprintText?: string;
  auditMissingMode?: boolean;
  pyqSummaryBySubject?: Record<string, string>;
}): Promise<AnalyzeBlueprintResponse> {
  return postJson<AnalyzeBlueprintResponse>('/api/gemini/analyze-blueprint', payload);
}

export interface AnalyzePyqPaperResponse {
  sourceId: string;
  detectedSubjectId: string;
  detectedSubjectName: string;
  summary: string;
  matchedChaptersCount: number;
  extractedQuestionsCount: number;
  incomingPyqData: Partial<PyqHotspotsData>;
}

export function apiAnalyzePyqPaper(payload: {
  subjectId?: string;
  subjectName?: string;
  chapters?: Array<{ id: string; title: string }>;
  autoDetectSubject?: boolean;
  allSubjects?: Array<{
    id: string;
    name: string;
    chapters: Array<{ id: string; title: string }>;
  }>;
  youtubeUrl?: string;
  pdfBase64?: string;
  fileName?: string;
  fileSizeBytes?: number;
  sourceIdOverride?: string;
  examYearHint?: string;
}): Promise<AnalyzePyqPaperResponse> {
  return postJson<AnalyzePyqPaperResponse>('/api/gemini/analyze-pyq-paper', payload);
}

export interface GeneratedMockResponse {
  title: string;
  totalMarks: number;
  durationMinutes: number;
  questions: AssessmentQuestion[];
}

export function apiGenerateMockTest(payload: {
  examName: string;
  chapters: Array<{
    subjectName: string;
    chapterTitle: string;
    marksWeightage?: number;
    status?: string;
    isHard?: boolean;
    notes?: string;
  }>;
  blueprint: ExamBlueprint;
  targetMarks?: number;
  durationMinutes?: number;
  examPatternLabel?: string;
  vaultContextSummary?: string;
  weakTargetsSummary?: string;
  linkedBookSummary?: string;
  driveBookLinks?: Array<{
    subjectName: string;
    label: string;
    url: string;
  }>;
  repoExtracts?: Array<{
    subjectName: string;
    fileName: string;
    docCategory: string;
    excerpt: string;
  }>;
}): Promise<GeneratedMockResponse> {
  return postJson<GeneratedMockResponse>('/api/gemini/generate-mock', payload);
}

export function apiGradeAssessment(payload: {
  assessmentType: 'DPP' | 'MOCK';
  title: string;
  defaultSubject?: string;
  defaultChapter?: string;
  questions: AssessmentQuestion[];
  userAnswers: Record<string, string>;
}): Promise<GradeAssessmentResponse> {
  return postJson<GradeAssessmentResponse>('/api/gemini/grade-assessment', payload);
}

export interface AnalyzeProgressPayload {
  todayISO: string;
  pt3ExamTitle: string;
  pt3ExamDate: string;
  syllabusGoalTitle: string;
  syllabusGoalDate: string;
  daysUntilPt3: number;
  daysUntilGoal: number;
  studyDaysUntilGoal: number;
  totalChapters: number;
  completedChaptersCount: number;
  pendingChaptersCount: number;
  needsRevisionChaptersCount: number;
  remainingChaptersCount: number;
  backlogCount: number;
  subjectsSummary: Array<{
    name: string;
    tier: number;
    totalMarks: number;
    totalChapters: number;
    completedChapters: number;
    remainingChapters: Array<{
      title: string;
      marksWeightage: number;
      status: string;
      scheduledDate: string;
      notesSnippet: string;
    }>;
  }>;
  activeRevisionConcepts: Array<{
    subjectName: string;
    chapterTitle: string;
    concept: string;
  }>;
}

export interface AnalyzeProgressResponse {
  paceStatus: 'On Track' | 'Focused Sprint' | 'High-Intensity' | string;
  headline: string;
  dailyPaceSummary: string;
  pt3ReadinessNote: string;
  priorityChapters: Array<{
    subjectName: string;
    chapterTitle: string;
    marksWeightage: number;
    targetWindow: string;
    reason: string;
  }>;
  pt3Strategy: string[];
  subjectWatchlist: Array<{
    subjectName: string;
    remainingChapters: number;
    remainingMarks: number;
    actionTip: string;
  }>;
}

export function apiAnalyzeProgress(
  payload: AnalyzeProgressPayload
): Promise<AnalyzeProgressResponse> {
  return postJson<AnalyzeProgressResponse>('/api/gemini/analyze-progress', payload);
}

export interface ParsePt3PortionResponse {
  summary: string;
  subjects: Array<{
    subjectId: string;
    status: 'confirmed' | 'partial' | 'tbd';
    examDate: string;
    chapterIds: string[];
    customTopics: string[];
    notes: string;
  }>;
}

export function apiParsePt3Portion(payload: {
  rawText: string;
  allSubjects: Array<{
    id: string;
    name: string;
    chapters: Array<{ id: string; title: string }>;
  }>;
  referenceYear?: number;
}): Promise<ParsePt3PortionResponse> {
  return postJson<ParsePt3PortionResponse>('/api/gemini/parse-pt3-portion', payload);
}

export interface ReschedulePt3Payload {
  todayISO: string;
  pt3ExamTitle: string;
  pt3ExamDate: string;
  fullSyllabusGoalDate: string;
  dailyTargetChapters: number;
  pt3Subjects: Array<{
    subjectId: string;
    subjectName: string;
    tier: number;
    status: 'confirmed' | 'partial' | 'tbd';
    examDate?: string;
    notes?: string;
    customTopics: string[];
    chapters: Array<{
      id: string;
      title: string;
      status: string;
      marksWeightage: number;
      priorityTier?: string;
      questionSplitSummary?: string;
      isPyqHotspot?: boolean;
    }>;
  }>;
  otherPendingChapters: Array<{
    id: string;
    subjectId: string;
    subjectName: string;
    tier: number;
    title: string;
    marksWeightage: number;
    status: string;
  }>;
}

export interface ReschedulePt3Response {
  readinessHeadline: string;
  strategySummary: string;
  unannouncedSubjectsAdvice: string;
  chapterScheduleUpdates: Array<{
    chapterId: string;
    scheduledDate: string;
  }>;
  dailyPlan: Array<{
    date: string;
    dayLabel: string;
    focusTitle: string;
    tasks: Array<{
      subjectId: string;
      subjectName: string;
      chapterId?: string;
      chapterTitle: string;
      taskType: string;
      reason: string;
    }>;
  }>;
  subjectTips: Array<{
    subjectName: string;
    statusNote: string;
    priorityTip: string;
  }>;
}

export function apiReschedulePt3(
  payload: ReschedulePt3Payload
): Promise<ReschedulePt3Response> {
  return postJson<ReschedulePt3Response>('/api/gemini/reschedule-pt3', payload);
}

export interface StudyAssistantScheduleAction {
  type:
    | 'reschedule_chapter'
    | 'skip_chapter'
    | 'remove_from_today'
    | 'clear_today'
    | 'rebalance_all';
  subjectId?: string;
  chapterId?: string;
  subjectName?: string;
  chapterTitle?: string;
  targetDate?: string; // YYYY-MM-DD (used for reschedule_chapter)
  reason?: string;
}

export interface StudyAssistantPayload {
  prompt: string;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  syllabusSummary: Record<string, unknown>;
}

export interface StudyAssistantResponse {
  reply: string;
  actions?: StudyAssistantScheduleAction[];
}

export function apiStudyAssistant(
  payload: StudyAssistantPayload
): Promise<StudyAssistantResponse> {
  return postJson<StudyAssistantResponse>('/api/gemini/study-assistant', payload);
}

export interface GenerateFinalPaperPayload {
  subjectId: string;
  subjectName: string;
  subjectChapters: Array<{
    title: string;
    marksWeightage: number;
    status: string;
    isHard?: boolean;
    termOrigin?: string;
    priorityTier?: string;
  }>;
  targetMarks?: number;
  durationMinutes?: number;
  examPreset?: 'annual-70' | 'vault-blueprint' | 'pt4-40' | 'custom';
  examTypeLabel?: string;
  pyqPatternSummary?: string;
  vaultHotspotsSummary?: string;
  vaultBlueprintsSummary?: string;
  weakTargetSummary?: string;
  driveBookUrl?: string;
  driveBookLinks?: Array<{
    label: string;
    url: string;
  }>;
  documents: Array<{
    fileName: string;
    docCategory: string;
    mimeType: string;
    extractedText?: string;
    inlineBase64?: string;
  }>;
  customFocusNotes?: string;
}

export interface GenerateFinalPaperResponse {
  paper: GeneratedFinalExamPaper;
  driveFetchStatus: 'none' | 'fetched' | 'fallback';
  driveFetchNote?: string;
}

export function apiGenerateFinalExamPaper(
  payload: GenerateFinalPaperPayload
): Promise<GenerateFinalPaperResponse> {
  return postJson<GenerateFinalPaperResponse>('/api/gemini/generate-final-paper', payload);
}


