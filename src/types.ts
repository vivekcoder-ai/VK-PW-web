export type NavTab = 'dashboard' | 'today' | 'pt3' | 'subjects' | 'vault' | 'paper-gen' | 'backlog' | 'mock';

export type WeightageTier = 1 | 2 | 3;

export type ChapterStatus = 'Pending' | 'Needs Revision' | 'Completed' | 'Backlog';

export type ChapterTermOrigin = 'Term-2' | 'Term-1 Carryover';

export type QuestionFormat =
  | 'MCQ'
  | 'Assertion-Reason'
  | 'Case-Study'
  | 'Fill-in-the-Blank'
  | 'Short Answer'
  | 'Long Answer';

export interface DppAttemptSummary {
  score: number;
  maxScore: number;
  percentage: number;
  completedAt: string;
}

export interface ChapterVideoPart {
  videoId: string; // strict 11-char YouTube Video ID
  title: string;
  label: string; // e.g. "Part 1", "Part 2", "Exercise", "Full Lecture"
}

export type ChapterBlueprintPriority =
  | 'Must-Master'
  | 'High-ROI'
  | 'Standard'
  | 'Excluded';

export interface ChapterBlueprintQuestionSplit {
  questionType: string; // e.g., "MCQ", "Assertion-Reason", "Case-Study", "Short Answer", "Long Answer", "Diagram / Map"
  count: number;
  marksPerQuestion: number;
  totalMarks: number;
}

export interface ChapterBlueprintAnalysis {
  includedInUpcoming: boolean;
  examLabel: string; // e.g., "Annual Exam 2025–26", "PT-4 Blueprint 2026"
  blueprintMarks: number;
  questionSplit: ChapterBlueprintQuestionSplit[];
  priorityTier: ChapterBlueprintPriority;
  pyqAlignmentNote: string;
  studyFocusTip: string;
  sourceBlueprintId: string;
  sourceKind: 'uploaded-blueprint' | 'pyq-derived' | 'ai-audit';
  analyzedAt: string;
}

export interface BlueprintUploadRecord {
  id: string;
  title: string;
  examLabel: string;
  sourceType: 'pdf' | 'image' | 'text' | 'audit';
  fileName?: string;
  fileSizeBytes?: number;
  mimeType?: string;
  subjectIdsCovered: string[];
  chaptersAnalyzedCount: number;
  changesAppliedSummary: string;
  uploadedAt: string;
}

export interface Chapter {
  id: string;
  subjectId: string;
  title: string;
  marksWeightage: number;
  status: ChapterStatus;
  termOrigin?: ChapterTermOrigin;
  youtubeUrl: string;
  videos?: ChapterVideoPart[];
  driveAudioUrl: string;
  localAudioName?: string;
  localAudioSize?: number;
  notes: string;
  scheduledDate: string; // YYYY-MM-DD
  completedAt?: string;
  isHard?: boolean;
  dppSummary?: DppAttemptSummary;
  blueprintAnalysis?: ChapterBlueprintAnalysis;
}

export interface Subject {
  id: string;
  name: string;
  color: string; // hex color
  tier: WeightageTier;
  totalMarks: number;
  chapters: Chapter[];
}

export interface BlueprintSection {
  id: string;
  name: string;
  questionType: QuestionFormat | string;
  count: number;
  marksPerQuestion: number;
  description: string;
}

export interface ExamBlueprint {
  examName: string;
  totalMarks: number;
  durationMinutes: number;
  sections: BlueprintSection[];
}

export interface RevisionItem {
  id: string;
  chapterId?: string;
  subjectName: string;
  chapterTitle: string;
  concept: string;
  reason: string;
  addedAt: string;
  resolved: boolean;
}

export interface AssessmentQuestion {
  id: string;
  sectionName: string;
  subjectName?: string;
  chapterTitle?: string;
  questionType: string;
  marks: number;
  passage?: string;
  question: string;
  options: string[];
  expectedKeyPoints: string;
  conceptTag: string;
}

export interface GradedQuestionResult {
  questionId: string;
  marksAwarded: number;
  maxMarks: number;
  status: 'Correct' | 'Partial' | 'Incorrect' | string;
  correctAnswer: string;
  explanation: string;
}

export interface GradeAssessmentResponse {
  scoredMarks: number;
  totalMarks: number;
  percentage: number;
  overallFeedback: string;
  results: GradedQuestionResult[];
  weakConcepts: Array<{
    subjectName: string;
    chapterTitle: string;
    concept: string;
    reason: string;
  }>;
}

export interface MockTestRecord {
  id: string;
  date: string;
  title: string;
  scoredMarks: number;
  totalMarks: number;
  percentage: number;
  totalQuestions: number;
  durationTakenSec: number;
  sectionBreakdown: Array<{
    section: string;
    scored: number;
    total: number;
  }>;
  weakConcepts: string[];
}

export interface AiPriorityChapter {
  subjectName: string;
  chapterTitle: string;
  marksWeightage: number;
  targetWindow: 'Before PT-4' | 'Before Feb 1' | string;
  reason: string;
}

export interface AiSubjectWatchItem {
  subjectName: string;
  remainingChapters: number;
  remainingMarks: number;
  actionTip: string;
}

export interface AiStudyAnalysis {
  generatedAt: string;
  snapshotKey: string;
  paceStatus: 'On Track' | 'Focused Sprint' | 'High-Intensity' | string;
  headline: string;
  dailyPaceSummary: string;
  pt3ReadinessNote: string;
  priorityChapters: AiPriorityChapter[];
  pt3Strategy: string[];
  subjectWatchlist: AiSubjectWatchItem[];
}

export interface PyqPaperSource {
  id: string;
  subjectId: string;
  subjectName: string;
  title: string;
  sourceType: 'youtube' | 'pdf';
  sourceUrl?: string;
  videoId?: string;
  fileName?: string;
  fileSizeBytes?: number;
  analysisSummary?: string;
  matchedChaptersCount?: number;
  extractedQuestionsCount?: number;
  examBoard: string;
  examYear: string;
  fullMarks: number;
  durationMinutes: number;
  difficultyLevel: string;
  analyzedAt: string;
}

export interface PyqSectionPattern {
  section: string;
  questionTypes: string;
  countAndMarks: string;
  totalMarks: number;
}

export interface PyqSubjectPattern {
  subjectId: string;
  subjectName: string;
  fullMarks: number;
  durationMinutes: number;
  difficultyLevel: string;
  sections: PyqSectionPattern[];
  dppStyleRules: string[];
  sourceIds: string[];
}

export interface PyqQuestionSample {
  id: string;
  questionNumber?: string;
  questionType: string;
  marks: number;
  questionText: string;
  sourceId: string;
  examYear: string;
}

export type PyqHotspotLevel = 'High' | 'Medium' | 'Recurring';

export interface PyqChapterHotspot {
  chapterId: string;
  subjectId: string;
  chapterTitle: string;
  hotspotLevel: PyqHotspotLevel;
  totalPyqMarksSeen: number;
  appearancesCount: number;
  questionFormatsSeen: string[];
  frequentlyAskedConcepts: string[];
  sampleQuestions: PyqQuestionSample[];
  dppFocusTips: string[];
  sourceIds: string[];
}

export interface PyqHotspotsData {
  schemaVersion: number;
  lastUpdatedAt: string;
  analyzedSources: PyqPaperSource[];
  bySubject: Record<string, PyqSubjectPattern>;
  byChapter: Record<string, PyqChapterHotspot>;
}

export type Pt3SubjectStatus = 'confirmed' | 'partial' | 'tbd';

export interface Pt3SubjectPortion {
  subjectId: string;
  status: Pt3SubjectStatus;
  examDate?: string; // optional subject-specific PT-4 exam date (YYYY-MM-DD)
  chapterIds: string[]; // selected syllabus chapters for PT-4
  customTopics: string[]; // extra topics / unlisted grammar / portions typed by user
  notes?: string; // e.g., "Teacher said Ch 10 might also be included"
}

export interface Pt3AiPlanTask {
  subjectId: string;
  subjectName: string;
  chapterId?: string;
  chapterTitle: string;
  taskType: 'Fresh Study' | 'Fast Revision' | 'PYQ & DPP Drill' | 'Mock & Buffer' | string;
  reason: string;
}

export interface Pt3AiPlanDay {
  date: string; // YYYY-MM-DD
  dayLabel: string;
  focusTitle: string;
  tasks: Pt3AiPlanTask[];
}

export interface Pt3AiSubjectTip {
  subjectName: string;
  statusNote: string;
  priorityTip: string;
}

export interface Pt3AiPlan {
  generatedAt: string;
  snapshotKey: string;
  readinessHeadline: string;
  strategySummary: string;
  rescheduledChapterCount: number;
  dailyPlan: Pt3AiPlanDay[];
  subjectTips: Pt3AiSubjectTip[];
  unannouncedSubjectsAdvice: string;
}

export interface Pt3PortionState {
  dailyTargetChapters: number; // preferred chapters per day before PT-4 (default 2)
  bySubject: Record<string, Pt3SubjectPortion>;
  lastUpdatedAt: string;
  aiPlan?: Pt3AiPlan | null;
}

export type ExamPaperDocCategory =
  | 'book'
  | 'pt1'
  | 'half-yearly'
  | 'pt3'
  | 'pt4'
  | 'annual-pyq'
  | 'sample';

export interface GeneratedFinalPaperQuestion {
  qNo: string;
  questionType: string;
  marks: number;
  chapterRef: string;
  passage?: string;
  questionText: string;
  options?: string[];
  internalChoiceText?: string;
  answerKey: string;
  markingSteps?: string;
}

export interface GeneratedFinalPaperSection {
  sectionCode: string;
  title: string;
  instructions: string;
  totalMarks: number;
  questions: GeneratedFinalPaperQuestion[];
}

export interface GeneratedFinalExamPaper {
  id: string;
  subjectId: string;
  subjectName: string;
  title: string;
  examSession: string;
  totalMarks: number;
  durationMinutes: number;
  generalInstructions: string[];
  patternAnalysisSummary: string;
  chapterWeightageBreakdown: Array<{
    chapter: string;
    marks: number;
    rationale: string;
  }>;
  sections: GeneratedFinalPaperSection[];
  sourceDocNames: string[];
  generatedAt: string;
}

export interface SubjectBookLink {
  id: string;
  label: string; // e.g., "Literature / Reader", "Practice / Grammar", "Gyan Sagar", "Abhyas Sagar"
  url: string;
}

export interface AppState {
  version: number;
  theme: 'dark' | 'light';
  examTitle: string;
  examDate: string; // YYYY-MM-DD — Full syllabus completion target (before 1 Feb)
  pt3ExamTitle: string;
  pt3ExamDate: string; // YYYY-MM-DD — PT-4 Exam start date (18 Jan)
  subjects: Subject[];
  blueprint: ExamBlueprint;
  revisionQueue: RevisionItem[];
  mockHistory: MockTestRecord[];
  pyqHotspotsData: PyqHotspotsData;
  blueprintUploads?: BlueprintUploadRecord[];
  pt3Portion?: Pt3PortionState;
  aiStudyAnalysis?: AiStudyAnalysis | null;
  subjectBookLinks?: Record<string, SubjectBookLink[]>;
  generatedFinalPapers?: Record<string, GeneratedFinalExamPaper>;
  generatedPaperHistory?: GeneratedFinalExamPaper[];
  finalExamFiltered?: boolean;
  maths14Synced?: boolean;
  pt4RevisionBufferApplied?: boolean;
  major6PriorityApplied?: boolean;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  detail?: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
}
