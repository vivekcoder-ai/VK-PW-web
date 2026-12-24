import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Award,
  BookOpen,
  Bot,
  CalendarDays,
  CheckCircle2,
  Database,
  FileText,
  Flame,
  LayoutDashboard,
  Moon,
  Settings2,
  Sun,
  Target,
  X,
  Info,
  XCircle,
} from 'lucide-react';
import type {
  AppState,
  BlueprintUploadRecord,
  Chapter,
  ChapterStatus,
  ChapterVideoPart,
  ExamBlueprint,
  GeneratedFinalExamPaper,
  MockTestRecord,
  NavTab,
  Pt3AiPlan,
  Pt3PortionState,
  PyqHotspotsData,
  Subject,
  SubjectBookLink,
  ToastMessage,
} from './types';
import { normalizeSubjectBookLinks } from './utils/unifiedEcosystem';
import {
  createDefaultBlueprint,
  createInitialAppState,
  createSampleClass7State,
  EXCLUDED_TERM1_OFFICIAL_COUNT,
  migrateToFinalExamFilter,
  syncAll14MathsChapters,
} from './data/sampleSyllabus';
import {
  ensureInitialPyqHotspots,
  findChapterPyqHotspot,
  findSubjectPyqPattern,
  mergePyqHotspotsData,
  removePyqSource,
} from './data/pyqHotspots';
import {
  addDaysISO,
  autoScheduleChapters,
  clearAndRescheduleDay,
  computeAnalysisSnapshotKey,
  countStudyDaysBetween,
  createInitialPt3PortionState,
  detectOverdueBacklogs,
  diffDaysISO,
  formatDisplayDate,
  getAllPt3ChapterIds,
  getNextSundayISO,
  getNextUpcomingDateISO,
  getPt4CompletionDeadlineISO,
  getTodayISO,
  removeAndRescheduleChapter,
  skipAndRescheduleChapter,
} from './utils/scheduler';
import { apiAnalyzeProgress, type StudyAssistantScheduleAction } from './utils/api';
import { extractYouTubeVideoId, getChapterVideos } from './utils/media';
import {
  applyBlueprintDiffToSubjects,
  ensureAllChaptersHaveBlueprint,
  type BlueprintDiffResult,
} from './utils/blueprintEngine';
import { DashboardView } from './components/DashboardView';
import { TodaysClassView } from './components/TodaysClassView';
import { SubjectsView } from './components/SubjectsView';
import { BacklogKillerView } from './components/BacklogKillerView';
import { SundayMockView } from './components/SundayMockView';
import { ExamConfigModal } from './components/ExamConfigModal';
import { BlueprintDrawer } from './components/BlueprintDrawer';
import { LectureRoomModal } from './components/LectureRoomModal';
import { DppModal } from './components/DppModal';
import {
  BulkChecklistModal,
  type BulkManagerPreset,
} from './components/BulkChecklistModal';
import { PlaylistImportModal } from './components/PlaylistImportModal';
import { PyqAnalyzerModal } from './components/PyqAnalyzerModal';
import { PaperVaultView } from './components/PaperVaultView';
import { Pt3PortionView } from './components/Pt3PortionView';
import { BackupRestoreModal } from './components/BackupRestoreModal';
import { AiStudyAssistantDrawer } from './components/AiStudyAssistantDrawer';
import { ExamPaperGeneratorView } from './components/ExamPaperGeneratorView';
import type { RestoredAudioMeta } from './utils/audioStorage';

const STORAGE_KEY = 'vk_pw_topper_engine_v2';

function loadInitialState(): AppState {
  const today = getTodayISO();
  const defaultPt3Date = getNextUpcomingDateISO(1, 18, today);
  const defaultGoalDate = getNextUpcomingDateISO(1, 31, today);

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppState>;
      if (
        parsed &&
        Array.isArray(parsed.subjects) &&
        (parsed.version === 2 || parsed.version === 3)
      ) {
        const needsMilestoneUpgrade = !parsed.pt3ExamDate;
        const resolvedGoalDate = needsMilestoneUpgrade
          ? defaultGoalDate
          : parsed.examDate || defaultGoalDate;
        const resolvedPt3Date = parsed.pt3ExamDate || defaultPt3Date;
        const baseSubjects = detectOverdueBacklogs(parsed.subjects);
        let alignedSubjects = needsMilestoneUpgrade
          ? autoScheduleChapters(baseSubjects, resolvedGoalDate, { includeBacklog: false })
          : baseSubjects;

        // One-time Smart Final-Exam Revision Filter migration for pre-v3 DAV states:
        // removes non-final Term-1-only chapters and auto-tags Final-Exam Term-1 carryover chapters.
        if (!parsed.finalExamFiltered) {
          const migrated = migrateToFinalExamFilter(alignedSubjects, resolvedGoalDate);
          alignedSubjects = detectOverdueBacklogs(migrated.subjects);
        }

        // One-time sync so Mathematics has all 14 textbook chapters (Ch 01–Ch 14) with CT removed
        if (!parsed.maths14Synced) {
          alignedSubjects = detectOverdueBacklogs(
            syncAll14MathsChapters(alignedSubjects, resolvedGoalDate)
          );
        }

        const pyqData = ensureInitialPyqHotspots(parsed.pyqHotspotsData);
        let withBlueprints = ensureAllChaptersHaveBlueprint(alignedSubjects, pyqData);
        const resolvedPt3Portion = parsed.pt3Portion?.bySubject
          ? parsed.pt3Portion
          : createInitialPt3PortionState(withBlueprints);

        // One-time non-destructive alignment so PT-4 chapters finish 5 days before PT-4 exam
        // (by 13 Jan within 10–15 Jan) AND weekday slots focus strictly on the 6 Major percentage
        // subjects (Maths, Science, SST, English, Hindi, Sanskrit), moving Grade/Oral-only subjects
        // (Computer, GK, Naitik Shiksha) to light weekend/oral slots.
        if (!parsed.pt4RevisionBufferApplied || !parsed.major6PriorityApplied) {
          const existingPt4Ids = getAllPt3ChapterIds(resolvedPt3Portion);
          withBlueprints = autoScheduleChapters(withBlueprints, resolvedGoalDate, {
            includeBacklog: false,
            pt3PriorityChapterIds: existingPt4Ids.size > 0 ? existingPt4Ids : undefined,
            pt3ExamDateISO: resolvedPt3Date,
            pt3DailyTarget: resolvedPt3Portion.dailyTargetChapters || 2,
          });
        }

        const merged: AppState = {
          version: 3,
          theme: parsed.theme === 'light' ? 'light' : 'dark',
          examTitle: needsMilestoneUpgrade
            ? 'DAV Class VII — Full Syllabus Target (Before 1 Feb)'
            : parsed.examTitle || 'DAV Class VII — Full Syllabus Target (Before 1 Feb)',
          examDate: resolvedGoalDate,
          pt3ExamTitle: parsed.pt3ExamTitle
            ? parsed.pt3ExamTitle.replace(/PT[- ]?3/gi, 'PT-4')
            : 'PT-4 Examination',
          pt3ExamDate: resolvedPt3Date,
          subjects: withBlueprints,
          blueprint: parsed.blueprint?.sections ? parsed.blueprint : createDefaultBlueprint(),
          blueprintUploads: Array.isArray(parsed.blueprintUploads) ? parsed.blueprintUploads : [],
          pt3Portion: resolvedPt3Portion,
          revisionQueue: Array.isArray(parsed.revisionQueue) ? parsed.revisionQueue : [],
          mockHistory: Array.isArray(parsed.mockHistory) ? parsed.mockHistory : [],
          pyqHotspotsData: pyqData,
          aiStudyAnalysis: parsed.aiStudyAnalysis ?? null,
          subjectBookLinks: normalizeSubjectBookLinks(
            parsed.subjectBookLinks,
            withBlueprints
          ),
          generatedFinalPapers:
            parsed.generatedFinalPapers && typeof parsed.generatedFinalPapers === 'object'
              ? parsed.generatedFinalPapers
              : {},
          generatedPaperHistory: mergeGeneratedPaperHistory(
            parsed.generatedPaperHistory,
            parsed.generatedFinalPapers
          ),
          finalExamFiltered: true,
          maths14Synced: true,
          pt4RevisionBufferApplied: true,
          major6PriorityApplied: true,
        };
        return merged;
      }
    }
  } catch (err) {
    console.warn('Could not load state from localStorage, using initial workspace:', err);
  }
  const initial = createInitialAppState();
  const initialPyq = ensureInitialPyqHotspots(initial.pyqHotspotsData);
  const initialSubjects = ensureAllChaptersHaveBlueprint(
    detectOverdueBacklogs(initial.subjects),
    initialPyq
  );
  return {
    ...initial,
    pyqHotspotsData: initialPyq,
    blueprintUploads: Array.isArray(initial.blueprintUploads) ? initial.blueprintUploads : [],
    pt3Portion: createInitialPt3PortionState(initialSubjects),
    subjects: initialSubjects,
  };
}

function mergeGeneratedPaperHistory(
  rawHistory: unknown,
  rawMap: unknown
): GeneratedFinalExamPaper[] {
  const byId = new Map<string, GeneratedFinalExamPaper>();
  const addPaper = (p: unknown) => {
    if (!p || typeof p !== 'object') return;
    const rec = p as GeneratedFinalExamPaper;
    if (!rec.id || !Array.isArray(rec.sections)) return;
    byId.set(rec.id, rec);
  };

  if (Array.isArray(rawHistory)) {
    rawHistory.forEach(addPaper);
  }
  if (rawMap && typeof rawMap === 'object') {
    Object.values(rawMap as Record<string, unknown>).forEach(addPaper);
  }

  return Array.from(byId.values())
    .sort((a, b) => (b.generatedAt || '').localeCompare(a.generatedAt || ''))
    .slice(0, 18);
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard },
  { id: 'today', label: "Today's Class", shortLabel: 'Today', icon: CalendarDays },
  { id: 'pt3', label: 'PT-4 Portion', shortLabel: 'PT-4', icon: Target },
  { id: 'subjects', label: 'Subjects & Chapters', shortLabel: 'Subjects', icon: BookOpen },
  { id: 'vault', label: 'DAV Paper Vault', shortLabel: 'Vault', icon: Archive },
  { id: 'paper-gen', label: 'Exam Paper Generator', shortLabel: 'Papers', icon: FileText },
  { id: 'backlog', label: 'Backlog Killer', shortLabel: 'Backlog', icon: Flame },
  { id: 'mock', label: 'Sunday Mock Test', shortLabel: 'Mock', icon: Award },
];

export default function App() {
  const [state, setState] = useState<AppState>(() => loadInitialState());
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [configOpen, setConfigOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [blueprintOpen, setBlueprintOpen] = useState(false);
  const [bulkManager, setBulkManager] = useState<{
    open: boolean;
    preset: BulkManagerPreset;
  }>({ open: false, preset: 'all' });
  const openBulkManager = (preset: BulkManagerPreset = 'all') =>
    setBulkManager({ open: true, preset });
  const [playlistModal, setPlaylistModal] = useState<{
    open: boolean;
    subjectId?: string;
  }>({ open: false });
  const [pyqModal, setPyqModal] = useState<{
    open: boolean;
    subjectId?: string;
  }>({ open: false });
  const [vaultSubjectFilter, setVaultSubjectFilter] = useState<string | undefined>(undefined);
  const [vaultInitialMode, setVaultInitialMode] = useState<'papers' | 'blueprints'>('papers');
  const [lectureTarget, setLectureTarget] = useState<{ subjectId: string; chapterId: string } | null>(null);
  const [dppTarget, setDppTarget] = useState<{ subjectId: string; chapterId: string } | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [aiAnalysisLoading, setAiAnalysisLoading] = useState(false);
  const [aiAnalysisError, setAiAnalysisError] = useState<string | null>(null);

  // Persist to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      console.warn('Failed to persist state to localStorage:', err);
    }
  }, [state]);

  // Sync Tailwind v4 dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (state.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.theme]);

  const pushToast = useCallback(
    (
      type: ToastMessage['type'],
      title: string,
      detail?: string,
      action?: { label: string; onClick: () => void },
      secondaryAction?: { label: string; onClick: () => void }
    ) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [
        ...prev.slice(-3),
        {
          id,
          type,
          title,
          detail,
          actionLabel: action?.label,
          onAction: action?.onClick,
          secondaryActionLabel: secondaryAction?.label,
          onSecondaryAction: secondaryAction?.onClick,
        },
      ]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, action && secondaryAction ? 8500 : 5200);
    },
    []
  );

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Counts for quiet navigation indicators
  const todayISO = getTodayISO();
  const backlogCount = state.subjects.reduce(
    (sum, s) => sum + s.chapters.filter((c) => c.status === 'Backlog').length,
    0
  );
  const todayCount = state.subjects.reduce(
    (sum, s) =>
      sum + s.chapters.filter((c) => c.scheduledDate === todayISO && c.status !== 'Completed').length,
    0
  );
  const vaultPaperCount = state.pyqHotspotsData?.analyzedSources?.length || 0;
  const savedGeneratedPapersCount = mergeGeneratedPaperHistory(
    state.generatedPaperHistory,
    state.generatedFinalPapers
  ).length;
  const pt3SelectedCount = getAllPt3ChapterIds(state.pt3Portion).size;

  // Handlers
  const toggleTheme = () => {
    setState((prev) => ({ ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' }));
  };

  const scheduleSubjectsWithPt4 = useCallback(
    (
      subjects: Subject[],
      examDate: string,
      pt3Portion: Pt3PortionState | undefined,
      pt3ExamDate: string,
      includeBacklog: boolean
    ): Subject[] => {
      const pt3Ids = getAllPt3ChapterIds(pt3Portion);
      return autoScheduleChapters(subjects, examDate, {
        includeBacklog,
        pt3PriorityChapterIds: pt3Ids.size > 0 ? pt3Ids : undefined,
        pt3ExamDateISO: pt3ExamDate,
        pt3DailyTarget: pt3Portion?.dailyTargetChapters || 2,
      });
    },
    []
  );

  const handleUpdateExamMeta = (
    examTitle: string,
    examDate: string,
    pt3ExamTitle: string,
    pt3ExamDate: string
  ) => {
    setState((prev) => ({
      ...prev,
      examTitle,
      examDate,
      pt3ExamTitle,
      pt3ExamDate,
      subjects: scheduleSubjectsWithPt4(
        prev.subjects,
        examDate,
        prev.pt3Portion,
        pt3ExamDate,
        false
      ),
    }));
  };

  const handleAnalyzeWithGemini = async (subjectsOverride?: Subject[]) => {
    const activeSubjects = subjectsOverride || state.subjects;
    if (activeSubjects.length === 0) {
      pushToast('warning', 'No syllabus to analyze', 'Add subjects or reload the DAV Class VII syllabus first.');
      return;
    }

    setAiAnalysisLoading(true);
    setAiAnalysisError(null);

    try {
      const today = getTodayISO();
      const totalChapters = activeSubjects.reduce((sum, s) => sum + s.chapters.length, 0);
      const completedChaptersCount = activeSubjects.reduce(
        (sum, s) => sum + s.chapters.filter((c) => c.status === 'Completed').length,
        0
      );
      const pendingChaptersCount = activeSubjects.reduce(
        (sum, s) => sum + s.chapters.filter((c) => c.status === 'Pending').length,
        0
      );
      const needsRevisionChaptersCount = activeSubjects.reduce(
        (sum, s) => sum + s.chapters.filter((c) => c.status === 'Needs Revision').length,
        0
      );
      const backlogCount = activeSubjects.reduce(
        (sum, s) => sum + s.chapters.filter((c) => c.status === 'Backlog').length,
        0
      );
      const remainingChaptersCount = totalChapters - completedChaptersCount;

      const subjectsSummary = activeSubjects.map((s) => {
        const doneCount = s.chapters.filter((c) => c.status === 'Completed').length;
        const remaining = s.chapters
          .filter((c) => c.status !== 'Completed')
          .map((c) => ({
            title: c.title,
            marksWeightage: c.marksWeightage,
            status: c.status,
            scheduledDate: c.scheduledDate,
            notesSnippet: (c.notes || '').slice(0, 90),
          }));
        return {
          name: s.name,
          tier: s.tier,
          totalMarks: s.totalMarks,
          totalChapters: s.chapters.length,
          completedChapters: doneCount,
          remainingChapters: remaining,
        };
      });

      const activeRevisionConcepts = state.revisionQueue
        .filter((r) => !r.resolved)
        .map((r) => ({
          subjectName: r.subjectName,
          chapterTitle: r.chapterTitle,
          concept: r.concept,
        }));

      const result = await apiAnalyzeProgress({
        todayISO: today,
        pt3ExamTitle: state.pt3ExamTitle || 'PT-4 Examination',
        pt3ExamDate: state.pt3ExamDate,
        syllabusGoalTitle: state.examTitle,
        syllabusGoalDate: state.examDate,
        daysUntilPt3: Math.max(0, diffDaysISO(today, state.pt3ExamDate)),
        daysUntilGoal: Math.max(0, diffDaysISO(today, state.examDate)),
        studyDaysUntilGoal: countStudyDaysBetween(today, state.examDate),
        totalChapters,
        completedChaptersCount,
        pendingChaptersCount,
        needsRevisionChaptersCount,
        remainingChaptersCount,
        backlogCount,
        subjectsSummary,
        activeRevisionConcepts,
      });

      const snapshotKey = computeAnalysisSnapshotKey(
        activeSubjects,
        state.pt3ExamDate,
        state.examDate
      );

      setState((prev) => ({
        ...prev,
        aiStudyAnalysis: {
          generatedAt: new Date().toISOString(),
          snapshotKey,
          paceStatus: result.paceStatus || 'Focused Sprint',
          headline: result.headline || 'Fresh study strategy generated.',
          dailyPaceSummary: result.dailyPaceSummary || '',
          pt3ReadinessNote: result.pt3ReadinessNote || '',
          priorityChapters: Array.isArray(result.priorityChapters) ? result.priorityChapters : [],
          pt3Strategy: Array.isArray(result.pt3Strategy) ? result.pt3Strategy : [],
          subjectWatchlist: Array.isArray(result.subjectWatchlist) ? result.subjectWatchlist : [],
        },
      }));

      pushToast(
        'success',
        'Gemini AI Analysis Updated',
        `${remainingChaptersCount} remaining chapters prioritized for PT-4 & Pre-Feb 1 goal.`
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to analyze remaining syllabus with Gemini.';
      setAiAnalysisError(message);
      pushToast('error', 'Gemini Analysis Failed', message);
    } finally {
      setAiAnalysisLoading(false);
    }
  };

  const handleImportParsedSyllabus = (
    subjects: Subject[],
    blueprint: ExamBlueprint,
    examTitle: string
  ) => {
    setState((prev) => ({
      ...prev,
      examTitle,
      subjects: ensureAllChaptersHaveBlueprint(
        detectOverdueBacklogs(subjects),
        prev.pyqHotspotsData
      ),
      blueprint,
    }));
  };

  const handleLoadSample = () => {
    const sample = createSampleClass7State(state.theme);
    const pyqData = ensureInitialPyqHotspots(sample.pyqHotspotsData);
    const pendingCount = sample.subjects.reduce(
      (sum, s) => sum + s.chapters.filter((c) => c.status === 'Pending').length,
      0
    );
    const revCount = sample.subjects.reduce(
      (sum, s) => sum + s.chapters.filter((c) => c.status === 'Needs Revision').length,
      0
    );
    setState({
      ...sample,
      pyqHotspotsData: pyqData,
      blueprintUploads: [],
      subjects: ensureAllChaptersHaveBlueprint(detectOverdueBacklogs(sample.subjects), pyqData),
    });
    pushToast(
      'success',
      'Loaded Final-Exam Filtered DAV Syllabus',
      `${sample.subjects.length} subjects · ${pendingCount} fresh Term-2 (Phase 1) + ${revCount} Term-1 Carryover (Final Revision Queue) · ${EXCLUDED_TERM1_OFFICIAL_COUNT} non-final Term-1 chapters excluded.`
    );
  };

  const handleExportJson = () => {
    try {
      const payload = {
        backupType: 'vk-pw-topper-progress',
        exportedAt: new Date().toISOString(),
        ...state,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `VK_Topper_Progress_${getTodayISO()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      pushToast(
        'success',
        'Progress & Links Exported',
        `Saved VK_Topper_Progress_${getTodayISO()}.json to your downloads.`
      );
    } catch {
      pushToast('error', 'Export failed');
    }
  };

  const handleImportJson = (jsonText: string): boolean => {
    try {
      const parsed = JSON.parse(jsonText) as Partial<AppState>;
      if (!parsed || !Array.isArray(parsed.subjects)) {
        throw new Error('Invalid backup structure — missing subjects array.');
      }
      const today = getTodayISO();
      const restoredPyq = ensureInitialPyqHotspots(parsed.pyqHotspotsData);
      setState({
        version: 3,
        theme: parsed.theme === 'light' ? 'light' : 'dark',
        examTitle: parsed.examTitle || state.examTitle,
        examDate: parsed.examDate || state.examDate,
        pt3ExamTitle: (parsed.pt3ExamTitle || state.pt3ExamTitle || 'PT-4 Examination').replace(
          /PT[- ]?3/gi,
          'PT-4'
        ),
        pt3ExamDate: parsed.pt3ExamDate || state.pt3ExamDate || getNextUpcomingDateISO(1, 18, today),
        subjects: ensureAllChaptersHaveBlueprint(
          detectOverdueBacklogs(parsed.subjects),
          restoredPyq
        ),
        blueprint: parsed.blueprint?.sections ? parsed.blueprint : state.blueprint,
        blueprintUploads: Array.isArray(parsed.blueprintUploads) ? parsed.blueprintUploads : [],
        pt3Portion: parsed.pt3Portion?.bySubject
          ? parsed.pt3Portion
          : createInitialPt3PortionState(parsed.subjects),
        revisionQueue: Array.isArray(parsed.revisionQueue) ? parsed.revisionQueue : [],
        mockHistory: Array.isArray(parsed.mockHistory) ? parsed.mockHistory : [],
        pyqHotspotsData: restoredPyq,
        aiStudyAnalysis: parsed.aiStudyAnalysis ?? null,
        subjectBookLinks:
          parsed.subjectBookLinks && typeof parsed.subjectBookLinks === 'object'
            ? normalizeSubjectBookLinks(parsed.subjectBookLinks, parsed.subjects)
            : state.subjectBookLinks || {},
        generatedFinalPapers:
          parsed.generatedFinalPapers && typeof parsed.generatedFinalPapers === 'object'
            ? parsed.generatedFinalPapers
            : state.generatedFinalPapers || {},
        generatedPaperHistory: mergeGeneratedPaperHistory(
          parsed.generatedPaperHistory ?? state.generatedPaperHistory,
          parsed.generatedFinalPapers ?? state.generatedFinalPapers
        ),
        finalExamFiltered: true,
        maths14Synced: parsed.maths14Synced ?? true,
      });
      pushToast(
        'success',
        'Progress & Links Restored',
        `${parsed.subjects.length} subjects, ticks, links, and notes restored immediately.`
      );
      setConfigOpen(false);
      return true;
    } catch (err) {
      pushToast(
        'error',
        'Invalid Backup File',
        err instanceof Error ? err.message : 'Please select a valid JSON backup.'
      );
      return false;
    }
  };

  const handleAudiosRestored = (restored: RestoredAudioMeta[]) => {
    if (!restored || restored.length === 0) return;
    const byChapterId = new Map(restored.map((item) => [item.chapterId, item]));
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.map((sub) => ({
        ...sub,
        chapters: sub.chapters.map((ch) => {
          const match = byChapterId.get(ch.id);
          if (!match) return ch;
          return {
            ...ch,
            localAudioName: match.fileName,
            localAudioSize: match.sizeBytes,
          };
        }),
      })),
    }));
  };

  const handleSaveBookLinks = (subjectId: string, links: SubjectBookLink[]) => {
    setState((prev) => {
      const next = { ...(prev.subjectBookLinks || {}) };
      const cleaned = links
        .filter((item) => item && item.url.trim().length > 0)
        .map((item, idx) => ({
          id: item.id || `book-${subjectId}-${Date.now()}-${idx}`,
          label: item.label.trim() || `Textbook ${idx + 1}`,
          url: item.url.trim(),
        }));
      if (cleaned.length > 0) {
        next[subjectId] = cleaned;
      } else {
        delete next[subjectId];
      }
      return { ...prev, subjectBookLinks: next };
    });
  };

  const handleSaveGeneratedPaper = (
    subjectId: string,
    paper: GeneratedFinalExamPaper
  ) => {
    setState((prev) => {
      const nextMap = {
        ...(prev.generatedFinalPapers || {}),
        [subjectId]: paper,
      };
      const existingHistory = mergeGeneratedPaperHistory(
        prev.generatedPaperHistory,
        prev.generatedFinalPapers
      ).filter((p) => p.id !== paper.id);

      return {
        ...prev,
        generatedFinalPapers: nextMap,
        generatedPaperHistory: [paper, ...existingHistory].slice(0, 18),
      };
    });
  };

  const handleDeleteGeneratedPaper = (paperId: string) => {
    setState((prev) => {
      const remaining = mergeGeneratedPaperHistory(
        prev.generatedPaperHistory,
        prev.generatedFinalPapers
      ).filter((p) => p.id !== paperId);

      const nextMap: Record<string, GeneratedFinalExamPaper> = {};
      for (const p of remaining) {
        if (!nextMap[p.subjectId]) {
          nextMap[p.subjectId] = p;
        }
      }

      return {
        ...prev,
        generatedFinalPapers: nextMap,
        generatedPaperHistory: remaining,
      };
    });
    pushToast('info', 'Removed Saved Exam Paper');
  };

  const handleMergePyqData = (incoming: Partial<PyqHotspotsData>) => {
    setState((prev) => ({
      ...prev,
      pyqHotspotsData: mergePyqHotspotsData(prev.pyqHotspotsData, incoming),
    }));
  };

  const handleRemovePyqSource = (sourceId: string) => {
    setState((prev) => ({
      ...prev,
      pyqHotspotsData: removePyqSource(prev.pyqHotspotsData, sourceId),
    }));
  };

  const handleApplyBlueprintDiff = (
    diff: BlueprintDiffResult,
    selectedKeys: {
      addKeys: Set<string>;
      updateKeys: Set<string>;
      dropKeys: Set<string>;
      dropMode: 'remove' | 'mark-excluded';
    },
    uploadRecord: BlueprintUploadRecord
  ) => {
    const previousSubjects = state.subjects;
    const previousUploads = state.blueprintUploads || [];

    const { nextSubjects, addedCount, updatedCount, droppedCount } = applyBlueprintDiffToSubjects(
      previousSubjects,
      diff,
      selectedKeys
    );

    const withMandatoryBlueprints = ensureAllChaptersHaveBlueprint(
      nextSubjects,
      state.pyqHotspotsData
    );
    const rebalancedSubjects = scheduleSubjectsWithPt4(
      withMandatoryBlueprints,
      state.examDate,
      state.pt3Portion,
      state.pt3ExamDate,
      false
    );

    const changeParts: string[] = [];
    if (addedCount > 0) changeParts.push(`+${addedCount} added`);
    if (updatedCount > 0) changeParts.push(`${updatedCount} synced`);
    if (droppedCount > 0)
      changeParts.push(
        `${droppedCount} ${selectedKeys.dropMode === 'remove' ? 'removed' : 'marked excluded'}`
      );

    const recordWithCounts: BlueprintUploadRecord = {
      ...uploadRecord,
      chaptersAnalyzedCount: Math.max(
        uploadRecord.chaptersAnalyzedCount || 0,
        addedCount + updatedCount
      ),
      changesAppliedSummary:
        changeParts.length > 0 ? changeParts.join(' · ') : uploadRecord.changesAppliedSummary,
    };

    setState((prev) => ({
      ...prev,
      subjects: rebalancedSubjects,
      blueprintUploads: [
        recordWithCounts,
        ...(prev.blueprintUploads || []).filter((r) => r.id !== recordWithCounts.id),
      ],
    }));

    pushToast(
      'success',
      `Blueprint Applied: ${diff.examLabel}`,
      changeParts.length > 0
        ? `${changeParts.join(' · ')}. Schedule rebalanced; videos, podcasts, and notes preserved.`
        : 'Chapter blueprints verified and saved.',
      {
        label: 'Undo',
        onClick: () => {
          setState((prev) => ({
            ...prev,
            subjects: previousSubjects,
            blueprintUploads: previousUploads,
          }));
        },
      }
    );
  };

  const handleUpdatePt3Portion = (next: Pt3PortionState) => {
    setState((prev) => {
      const prevIds = getAllPt3ChapterIds(prev.pt3Portion);
      const nextIds = getAllPt3ChapterIds(next);
      const idsChanged =
        prevIds.size !== nextIds.size ||
        Array.from(nextIds).some((id) => !prevIds.has(id));
      const paceChanged =
        (prev.pt3Portion?.dailyTargetChapters || 2) !== (next.dailyTargetChapters || 2);

      return {
        ...prev,
        pt3Portion: next,
        subjects:
          idsChanged || paceChanged
            ? scheduleSubjectsWithPt4(
                prev.subjects,
                prev.examDate,
                next,
                prev.pt3ExamDate,
                false
              )
            : prev.subjects,
      };
    });
  };

  const handleUpdatePt3ExamDate = (nextDate: string) => {
    setState((prev) => {
      const pt3Ids = getAllPt3ChapterIds(prev.pt3Portion);
      return {
        ...prev,
        pt3ExamDate: nextDate,
        subjects:
          pt3Ids.size > 0
            ? scheduleSubjectsWithPt4(
                prev.subjects,
                prev.examDate,
                prev.pt3Portion,
                nextDate,
                false
              )
            : prev.subjects,
      };
    });
  };

  const handleApplyPt3AiSchedule = (
    updates: Array<{ chapterId: string; scheduledDate: string }>,
    aiPlan: Pt3AiPlan
  ) => {
    const previousSubjects = state.subjects;
    const previousPt3 = state.pt3Portion;

    const updateMap = new Map(updates.map((u) => [u.chapterId, u.scheduledDate]));
    const updatedSubjects = previousSubjects.map((sub) => ({
      ...sub,
      chapters: sub.chapters.map((ch) => {
        const nextDate = updateMap.get(ch.id);
        if (!nextDate || ch.status === 'Completed') return ch;
        return {
          ...ch,
          scheduledDate: nextDate,
          status: ch.status === 'Backlog' ? ('Pending' as const) : ch.status,
        };
      }),
    }));

    setState((prev) => ({
      ...prev,
      subjects: updatedSubjects,
      pt3Portion: {
        ...(prev.pt3Portion || createInitialPt3PortionState(updatedSubjects)),
        lastUpdatedAt: new Date().toISOString(),
        aiPlan,
      },
    }));

    pushToast(
      'success',
      `PT-4 Schedule Updated (${updates.length} Chapters)`,
      'Today’s Class and Dashboard are now aligned to your PT-4 portion. You can edit anytime and re-run.',
      {
        label: "Open Today's Class",
        onClick: () => setActiveTab('today'),
      },
      {
        label: 'Undo',
        onClick: () => {
          setState((prev) => ({
            ...prev,
            subjects: previousSubjects,
            pt3Portion: previousPt3,
          }));
        },
      }
    );
  };

  const handleResetAll = () => {
    const today = getTodayISO();
    setState((prev) => ({
      version: 3,
      theme: prev.theme,
      examTitle: 'DAV Class VII — Full Syllabus Target (Before 1 Feb)',
      examDate: getNextUpcomingDateISO(1, 31, today),
      pt3ExamTitle: 'PT-4 Examination',
      pt3ExamDate: getNextUpcomingDateISO(1, 18, today),
      subjects: [],
      blueprint: createDefaultBlueprint(),
      blueprintUploads: prev.blueprintUploads || [],
      pt3Portion: createInitialPt3PortionState([]),
      revisionQueue: [],
      mockHistory: [],
      pyqHotspotsData: prev.pyqHotspotsData || ensureInitialPyqHotspots(null),
      aiStudyAnalysis: null,
      finalExamFiltered: true,
      maths14Synced: true,
    }));
    pushToast('info', 'Workspace cleared', 'You can import a DAV PDF or reload the official Final-Exam filtered Class VII syllabus anytime.');
  };

  const handleRebalanceSchedule = () => {
    const pt3Ids = getAllPt3ChapterIds(state.pt3Portion);
    const pt4Cutoff = getPt4CompletionDeadlineISO(state.pt3ExamDate);
    setState((prev) => ({
      ...prev,
      subjects: scheduleSubjectsWithPt4(
        prev.subjects,
        prev.examDate,
        prev.pt3Portion,
        prev.pt3ExamDate,
        true
      ),
    }));
    pushToast(
      'success',
      pt3Ids.size > 0 ? 'PT-4 Top-Priority Schedule Active' : 'Two-Phase Schedule Rebalanced',
      pt3Ids.size > 0
        ? `${pt3Ids.size} PT-4 chapters scheduled to finish by ${pt4Cutoff ? formatDisplayDate(pt4Cutoff) : state.pt3ExamDate}, keeping pre-exam days free for PT-4 revision.`
        : 'Phase 1 fresh Term-2 chapters prioritized first; Phase 2 Final Revision Queue slotted onto Weekends & Feb.'
    );
  };

  const handleAddSubject = (sub: Omit<Subject, 'id' | 'chapters'>): string => {
    const newId = `sub-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    setState((prev) => ({
      ...prev,
      subjects: [...prev.subjects, { ...sub, id: newId, chapters: [] }],
    }));
    pushToast('success', `Added ${sub.name}`);
    return newId;
  };

  const handleUpdateSubject = (
    subjectId: string,
    patch: Partial<Omit<Subject, 'id' | 'chapters'>>
  ) => {
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) => (s.id === subjectId ? { ...s, ...patch } : s)),
    }));
    pushToast('success', 'Subject updated');
  };

  const handleDeleteSubject = (subjectId: string) => {
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.filter((s) => s.id !== subjectId),
    }));
    pushToast('info', 'Subject removed');
  };

  const handleBulkAddChapters = (subjectId: string, rawLines: string) => {
    const lines = rawLines
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const now = Date.now();
    const newChapters: Chapter[] = lines.map((line, idx) => {
      const [titlePart, marksPart] = line.split('|').map((s) => s.trim());
      const marks = marksPart && !Number.isNaN(Number(marksPart)) ? Number(marksPart) : 8;
      return {
        id: `ch-${now}-${idx}`,
        subjectId,
        title: titlePart || line,
        marksWeightage: marks,
        status: 'Pending',
        youtubeUrl: '',
        driveAudioUrl: '',
        notes: '',
        scheduledDate: addDaysISO(getTodayISO(), idx),
      };
    });

    setState((prev) => {
      const withAdded = prev.subjects.map((s) =>
        s.id === subjectId ? { ...s, chapters: [...s.chapters, ...newChapters] } : s
      );
      return {
        ...prev,
        subjects: ensureAllChaptersHaveBlueprint(withAdded, prev.pyqHotspotsData),
      };
    });

    pushToast('success', `Added ${newChapters.length} chapters`, 'Click Auto-schedule to distribute them by weightage.');
  };

  const handleSaveChapter = (
    subjectId: string,
    chapterData: Omit<Chapter, 'id' | 'subjectId'>,
    existingId?: string
  ) => {
    setState((prev) => {
      const updated = prev.subjects.map((s) => {
        if (s.id !== subjectId) return s;
        if (existingId) {
          return {
            ...s,
            chapters: s.chapters.map((c) => {
              if (c.id !== existingId) return c;
              const nextYtId = extractYouTubeVideoId(chapterData.youtubeUrl || '');
              const prevYtId = extractYouTubeVideoId(c.youtubeUrl || '');
              let nextVideos = c.videos;
              if (nextYtId !== prevYtId) {
                if (nextYtId) {
                  const existingWithout = (c.videos || []).filter((v) => v.videoId !== nextYtId);
                  nextVideos = [
                    {
                      videoId: nextYtId,
                      title: chapterData.title || c.title,
                      label: existingWithout.length > 0 ? 'Part 1' : 'Full Lecture',
                    },
                    ...existingWithout,
                  ];
                } else {
                  nextVideos = [];
                }
              }
              return { ...c, ...chapterData, videos: nextVideos };
            }),
          };
        }
        const initialYtId = extractYouTubeVideoId(chapterData.youtubeUrl || '');
        const created: Chapter = {
          ...chapterData,
          id: `ch-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          subjectId,
          videos: initialYtId
            ? [{ videoId: initialYtId, title: chapterData.title, label: 'Full Lecture' }]
            : [],
        };
        return { ...s, chapters: [...s.chapters, created] };
      });
      return {
        ...prev,
        subjects: ensureAllChaptersHaveBlueprint(
          detectOverdueBacklogs(updated),
          prev.pyqHotspotsData
        ),
      };
    });
    pushToast('success', existingId ? 'Chapter updated' : 'Chapter added');
  };

  const handleApplyPlaylistMapping = (
    subjectId: string,
    mappingByChapterId: Record<string, ChapterVideoPart[]>,
    mode: 'merge' | 'replace'
  ) => {
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) => {
        if (s.id !== subjectId) return s;
        return {
          ...s,
          chapters: s.chapters.map((ch) => {
            const incoming = mappingByChapterId[ch.id];
            if (!incoming || incoming.length === 0) return ch;

            let nextVideos: ChapterVideoPart[];
            if (mode === 'merge') {
              const current = getChapterVideos(ch);
              const seen = new Set(current.map((v) => v.videoId));
              nextVideos = [
                ...current,
                ...incoming.filter((v) => !seen.has(v.videoId)),
              ];
            } else {
              nextVideos = incoming;
            }

            return {
              ...ch,
              videos: nextVideos,
              youtubeUrl: nextVideos[0]
                ? `https://www.youtube.com/watch?v=${nextVideos[0].videoId}`
                : ch.youtubeUrl,
            };
          }),
        };
      }),
    }));
  };

  const handleAttachQuickVideos = (
    subjectId: string,
    chapterId: string,
    videos: ChapterVideoPart[]
  ) => {
    handleUpdateChapterPatch(subjectId, chapterId, {
      videos,
      youtubeUrl: videos[0] ? `https://www.youtube.com/watch?v=${videos[0].videoId}` : '',
    });
  };

  const handleUpdateChapterPatch = (
    subjectId: string,
    chapterId: string,
    patch: Partial<Chapter>
  ) => {
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) =>
        s.id === subjectId
          ? {
              ...s,
              chapters: s.chapters.map((c) => (c.id === chapterId ? { ...c, ...patch } : c)),
            }
          : s
      ),
    }));
  };

  const handleDeleteChapter = (subjectId: string, chapterId: string) => {
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) =>
        s.id === subjectId
          ? { ...s, chapters: s.chapters.filter((c) => c.id !== chapterId) }
          : s
      ),
    }));
    pushToast('info', 'Chapter deleted');
  };

  const handleCoverToday = (subjectId: string, chapterId: string) => {
    const today = getTodayISO();
    const targetSubject = state.subjects.find((s) => s.id === subjectId);
    const targetChapter = targetSubject?.chapters.find((c) => c.id === chapterId);
    const preservedStatus =
      targetChapter?.status === 'Needs Revision'
        ? ('Needs Revision' as const)
        : targetChapter?.status === 'Completed'
          ? ('Completed' as const)
          : ('Pending' as const);

    handleUpdateChapterPatch(subjectId, chapterId, {
      scheduledDate: today,
      status: preservedStatus,
    });
    pushToast(
      'success',
      targetChapter ? `Moved to Today: ${targetChapter.title}` : 'Moved to Today’s Class',
      'Added straight into Today’s Agenda without altering your other chapters.',
      {
        label: "Open Today's Class",
        onClick: () => setActiveTab('today'),
      }
    );
  };

  const handleMoveToSunday = (subjectId: string, chapterId: string) => {
    const sunday = getNextSundayISO(getTodayISO());
    handleUpdateChapterPatch(subjectId, chapterId, {
      scheduledDate: sunday,
      status: 'Pending',
    });
    pushToast('success', 'Moved to Sunday Catch-Up', `Scheduled for ${sunday}.`);
  };

  const handleSkipRescheduleChapter = (
    subjectId: string,
    chapterId: string,
    fromDateISO: string
  ) => {
    const previousSubjects = state.subjects;
    const pt3Ids = getAllPt3ChapterIds(state.pt3Portion);
    const result = skipAndRescheduleChapter(previousSubjects, subjectId, chapterId, {
      fromDateISO,
      examDateISO: state.examDate,
      pt3PriorityChapterIds: pt3Ids.size > 0 ? pt3Ids : undefined,
      pt3ExamDateISO: state.pt3ExamDate,
      pt3DailyTarget: state.pt3Portion?.dailyTargetChapters || 2,
    });

    if (!result) return;

    setState((prev) => ({
      ...prev,
      subjects: result.subjects,
    }));

    const targetSlotLabel = `${formatDisplayDate(result.rescheduledDate)}${
      result.isWeekendSlot ? ' (Weekend)' : ''
    }`;
    const slotName = fromDateISO === getTodayISO() ? "Today's Agenda" : formatDisplayDate(fromDateISO);

    const detail = result.pulledChapter
      ? `Pulled "${result.pulledChapter.chapterTitle}" (${result.pulledChapter.subjectName}${
          result.pulledChapter.isPt4 ? ' · PT-4 Priority' : ''
        }) into ${slotName} to keep your daily target balanced.`
      : `Moved to ${targetSlotLabel}. No other pending chapters remain to fill ${slotName}.`;

    pushToast(
      'info',
      `Rescheduled "${result.skippedChapterTitle}" → ${targetSlotLabel}`,
      detail,
      {
        label: 'Undo',
        onClick: () => {
          setState((prev) => ({
            ...prev,
            subjects: previousSubjects,
          }));
        },
      }
    );
  };

  const handleRemoveFromDay = (
    subjectId: string,
    chapterId: string,
    fromDateISO: string
  ) => {
    const previousSubjects = state.subjects;
    const pt3Ids = getAllPt3ChapterIds(state.pt3Portion);
    const result = removeAndRescheduleChapter(previousSubjects, subjectId, chapterId, {
      fromDateISO,
      examDateISO: state.examDate,
      pt3PriorityChapterIds: pt3Ids.size > 0 ? pt3Ids : undefined,
      pt3ExamDateISO: state.pt3ExamDate,
      pt3DailyTarget: state.pt3Portion?.dailyTargetChapters || 2,
    });

    if (!result) return;

    setState((prev) => ({
      ...prev,
      subjects: result.subjects,
    }));

    const slotName =
      fromDateISO === getTodayISO() ? "Today's Agenda" : formatDisplayDate(fromDateISO);
    const targetSlotLabel = `${formatDisplayDate(result.rescheduledDate)}${
      result.isWeekendSlot ? ' (Weekend)' : ''
    }`;

    pushToast(
      'info',
      `Removed "${result.removedChapterTitle}" → ${targetSlotLabel}`,
      `Removed from ${slotName} without pulling any replacement in, and auto-shifted (${result.removedSubjectName}) to ${targetSlotLabel}.`,
      {
        label: 'Undo',
        onClick: () => {
          setState((prev) => ({
            ...prev,
            subjects: previousSubjects,
          }));
        },
      }
    );
  };

  const handleClearDaySchedule = (dateISO: string) => {
    const previousSubjects = state.subjects;
    const pt3Ids = getAllPt3ChapterIds(state.pt3Portion);
    const result = clearAndRescheduleDay(previousSubjects, dateISO, {
      examDateISO: state.examDate,
      pt3PriorityChapterIds: pt3Ids.size > 0 ? pt3Ids : undefined,
      pt3ExamDateISO: state.pt3ExamDate,
      pt3DailyTarget: state.pt3Portion?.dailyTargetChapters || 2,
    });

    if (result.moved.length === 0) return;

    setState((prev) => ({
      ...prev,
      subjects: result.subjects,
    }));

    const slotName =
      dateISO === getTodayISO() ? "Today's Agenda" : formatDisplayDate(dateISO);
    const uniqueDates = Array.from(
      new Set(result.moved.map((m) => formatDisplayDate(m.rescheduledDate)))
    );
    const datePreview =
      uniqueDates.length <= 2
        ? uniqueDates.join(' & ')
        : `${uniqueDates.slice(0, 2).join(', ')} +${uniqueDates.length - 2} more`;

    pushToast(
      'info',
      `Cleared ${result.moved.length} ${result.moved.length === 1 ? 'chapter' : 'chapters'} from ${slotName}`,
      `${slotName} is now free. Auto-shifted chapters to ${datePreview}.`,
      {
        label: 'Undo',
        onClick: () => {
          setState((prev) => ({
            ...prev,
            subjects: previousSubjects,
          }));
        },
      }
    );
  };

  const handleApplyAssistantActions = (
    actions: StudyAssistantScheduleAction[]
  ): { appliedCount: number; summaryLines: string[]; undo: () => void } => {
    const previousSubjects = state.subjects;
    const today = getTodayISO();
    const pt3Ids = getAllPt3ChapterIds(state.pt3Portion);
    const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

    let workingSubjects = previousSubjects;
    const summaryLines: string[] = [];

    const normalizeChapterText = (txt: string) =>
      txt
        .toLowerCase()
        .replace(/^ch\s*0*\d+\s*[:.-]\s*/i, '')
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const resolveTarget = (
      action: StudyAssistantScheduleAction
    ): { subject: Subject; chapter: Chapter } | null => {
      // 1. Exact ID match
      if (action.chapterId) {
        for (const s of workingSubjects) {
          if (action.subjectId && s.id !== action.subjectId) continue;
          const ch = s.chapters.find((c) => c.id === action.chapterId);
          if (ch) return { subject: s, chapter: ch };
        }
        // Fallback: chapterId across all subjects
        for (const s of workingSubjects) {
          const ch = s.chapters.find((c) => c.id === action.chapterId);
          if (ch) return { subject: s, chapter: ch };
        }
      }

      // Scope subjects by subjectId or subjectName
      const normSub = (action.subjectName || '').toLowerCase().trim();
      let pool = workingSubjects;
      if (action.subjectId) {
        const byId = workingSubjects.filter((s) => s.id === action.subjectId);
        if (byId.length > 0) pool = byId;
      } else if (normSub) {
        const byName = workingSubjects.filter(
          (s) =>
            s.name.toLowerCase().includes(normSub) ||
            normSub.includes(s.name.toLowerCase())
        );
        if (byName.length > 0) pool = byName;
      }

      // 2. Fuzzy title match (exact, normalized prefix-stripped, and keyword overlap)
      const rawTitle = (action.chapterTitle || '').toLowerCase().trim();
      const normTitle = normalizeChapterText(action.chapterTitle || '');
      if (rawTitle) {
        for (const s of pool) {
          const exact = s.chapters.find((c) => c.title.toLowerCase() === rawTitle);
          if (exact) return { subject: s, chapter: exact };
        }
        for (const s of pool) {
          const partial = s.chapters.find((c) => {
            const cRaw = c.title.toLowerCase();
            const cNorm = normalizeChapterText(c.title);
            return (
              cRaw.includes(rawTitle) ||
              rawTitle.includes(cRaw) ||
              (normTitle.length >= 3 && (cNorm.includes(normTitle) || normTitle.includes(cNorm)))
            );
          });
          if (partial) return { subject: s, chapter: partial };
        }
        const words = normTitle.split(' ').filter((w) => w.length >= 4);
        if (words.length > 0) {
          let best: { subject: Subject; chapter: Chapter; score: number } | null = null;
          for (const s of pool) {
            for (const c of s.chapters) {
              const cNorm = normalizeChapterText(c.title);
              const score = words.filter((w) => cNorm.includes(w)).length;
              if (score > 0 && (!best || score > best.score)) {
                best = { subject: s, chapter: c, score };
              }
            }
          }
          if (best) return { subject: best.subject, chapter: best.chapter };
        }
      }

      // 3. Subject-only fallback for Today's Class (e.g., "aaj ka Science skip kar do")
      if (pool.length === 1) {
        const todayCh = pool[0].chapters.find(
          (c) => c.scheduledDate === today && c.status !== 'Completed'
        );
        if (todayCh) return { subject: pool[0], chapter: todayCh };
      }
      return null;
    };

    for (const action of actions) {
      if (action.type === 'rebalance_all') {
        workingSubjects = scheduleSubjectsWithPt4(
          workingSubjects,
          state.examDate,
          state.pt3Portion,
          state.pt3ExamDate,
          true
        );
        const pt4Cutoff = getPt4CompletionDeadlineISO(state.pt3ExamDate);
        summaryLines.push(
          pt3Ids.size > 0 && pt4Cutoff
            ? `Rebalanced full schedule (PT-4 finishes by ${formatDisplayDate(pt4Cutoff)}, Major 6 prioritized)`
            : 'Rebalanced full study schedule (Major 6 subjects prioritized)'
        );
        continue;
      }

      if (action.type === 'skip_chapter') {
        const resolved = resolveTarget(action);
        if (!resolved) continue;
        const fromDate = resolved.chapter.scheduledDate || today;
        const skipRes = skipAndRescheduleChapter(
          workingSubjects,
          resolved.subject.id,
          resolved.chapter.id,
          {
            fromDateISO: fromDate,
            examDateISO: state.examDate,
            pt3PriorityChapterIds: pt3Ids.size > 0 ? pt3Ids : undefined,
            pt3ExamDateISO: state.pt3ExamDate,
            pt3DailyTarget: state.pt3Portion?.dailyTargetChapters || 2,
          }
        );
        if (skipRes) {
          workingSubjects = skipRes.subjects;
          const movedTo = `${formatDisplayDate(skipRes.rescheduledDate)}${
            skipRes.isWeekendSlot ? ' (Weekend)' : ''
          }`;
          summaryLines.push(
            skipRes.pulledChapter
              ? `"${skipRes.skippedChapterTitle}" → ${movedTo} · Pulled "${skipRes.pulledChapter.chapterTitle}" into ${fromDate === today ? 'Today' : formatDisplayDate(fromDate)}`
              : `"${skipRes.skippedChapterTitle}" → ${movedTo}`
          );
        }
        continue;
      }

      if (action.type === 'clear_today') {
        const targetDay =
          action.targetDate && ISO_DATE_RE.test(action.targetDate) ? action.targetDate : today;
        const clearRes = clearAndRescheduleDay(workingSubjects, targetDay, {
          examDateISO: state.examDate,
          pt3PriorityChapterIds: pt3Ids.size > 0 ? pt3Ids : undefined,
          pt3ExamDateISO: state.pt3ExamDate,
          pt3DailyTarget: state.pt3Portion?.dailyTargetChapters || 2,
        });
        if (clearRes.moved.length > 0) {
          workingSubjects = clearRes.subjects;
          const dayLabel = targetDay === today ? "Today's Agenda" : formatDisplayDate(targetDay);
          const shiftedDates = Array.from(
            new Set(clearRes.moved.map((m) => formatDisplayDate(m.rescheduledDate)))
          ).join(', ');
          summaryLines.push(
            `Cleared ${clearRes.moved.length} ${clearRes.moved.length === 1 ? 'chapter' : 'chapters'} from ${dayLabel} → Shifted to ${shiftedDates}`
          );
        }
        continue;
      }

      if (action.type === 'remove_from_today') {
        const hasExplicitChapter = Boolean(
          (action.chapterId && action.chapterId.trim()) ||
            (action.chapterTitle && action.chapterTitle.trim())
        );

        if (!hasExplicitChapter && (action.subjectId || action.subjectName)) {
          const normSub = (action.subjectName || '').toLowerCase().trim();
          const matchedSubIds = new Set(
            workingSubjects
              .filter(
                (s) =>
                  (action.subjectId && s.id === action.subjectId) ||
                  (normSub &&
                    (s.name.toLowerCase().includes(normSub) ||
                      normSub.includes(s.name.toLowerCase())))
              )
              .map((s) => s.id)
          );
          const toShift: Array<{ subjectId: string; chapterId: string }> = [];
          if (matchedSubIds.size > 0) {
            workingSubjects.forEach((s) => {
              if (!matchedSubIds.has(s.id)) return;
              s.chapters.forEach((c) => {
                if (c.scheduledDate === today && c.status !== 'Completed') {
                  toShift.push({ subjectId: s.id, chapterId: c.id });
                }
              });
            });
          }
          if (toShift.length > 0) {
            for (const item of toShift) {
              const res = removeAndRescheduleChapter(
                workingSubjects,
                item.subjectId,
                item.chapterId,
                {
                  fromDateISO: today,
                  examDateISO: state.examDate,
                  pt3PriorityChapterIds: pt3Ids.size > 0 ? pt3Ids : undefined,
                  pt3ExamDateISO: state.pt3ExamDate,
                  pt3DailyTarget: state.pt3Portion?.dailyTargetChapters || 2,
                }
              );
              if (res) {
                workingSubjects = res.subjects;
                const movedTo = `${formatDisplayDate(res.rescheduledDate)}${
                  res.isWeekendSlot ? ' (Weekend)' : ''
                }`;
                summaryLines.push(
                  `Removed "${res.removedChapterTitle}" (${res.removedSubjectName}) from Today → Shifted to ${movedTo}`
                );
              }
            }
            continue;
          }
        }

        const resolved = resolveTarget(action);
        if (!resolved) continue;

        const fromDate = resolved.chapter.scheduledDate || today;
        const res = removeAndRescheduleChapter(
          workingSubjects,
          resolved.subject.id,
          resolved.chapter.id,
          {
            fromDateISO: fromDate,
            examDateISO: state.examDate,
            pt3PriorityChapterIds: pt3Ids.size > 0 ? pt3Ids : undefined,
            pt3ExamDateISO: state.pt3ExamDate,
            pt3DailyTarget: state.pt3Portion?.dailyTargetChapters || 2,
          }
        );
        if (res) {
          workingSubjects = res.subjects;
          const fromLabel = fromDate === today ? 'Today' : formatDisplayDate(fromDate);
          const movedTo = `${formatDisplayDate(res.rescheduledDate)}${
            res.isWeekendSlot ? ' (Weekend)' : ''
          }`;
          summaryLines.push(
            `Removed "${res.removedChapterTitle}" (${res.removedSubjectName}) from ${fromLabel} → Shifted to ${movedTo}`
          );
        }
        continue;
      }

      if (action.type === 'reschedule_chapter') {
        const resolved = resolveTarget(action);
        const targetDate = action.targetDate && ISO_DATE_RE.test(action.targetDate)
          ? action.targetDate
          : null;
        if (!resolved || !targetDate) continue;

        workingSubjects = workingSubjects.map((s) =>
          s.id === resolved.subject.id
            ? {
                ...s,
                chapters: s.chapters.map((c) => {
                  if (c.id !== resolved.chapter.id) return c;
                  const nextStatus =
                    c.status === 'Backlog' && targetDate >= today
                      ? ('Pending' as const)
                      : c.status;
                  return {
                    ...c,
                    scheduledDate: targetDate,
                    status: nextStatus,
                  };
                }),
              }
            : s
        );

        const dateLabel = targetDate === today ? 'Today' : formatDisplayDate(targetDate);
        summaryLines.push(
          `"${resolved.chapter.title}" (${resolved.subject.name}) → ${dateLabel}`
        );
      }
    }

    const undo = () => {
      setState((prev) => ({
        ...prev,
        subjects: previousSubjects,
      }));
      pushToast('info', 'AI Schedule Change Undone', 'Restored your previous schedule.');
    };

    if (summaryLines.length > 0) {
      setState((prev) => ({
        ...prev,
        subjects: workingSubjects,
      }));
      pushToast(
        'success',
        `AI Assistant Updated Schedule (${summaryLines.length})`,
        summaryLines[0],
        {
          label: "Open Today's Class",
          onClick: () => {
            setAssistantOpen(false);
            setActiveTab('today');
          },
        },
        {
          label: 'Undo',
          onClick: undo,
        }
      );
    }

    return {
      appliedCount: summaryLines.length,
      summaryLines,
      undo,
    };
  };

  const handleCompleteAndUnlockDpp = (subject: Subject, chapter: Chapter) => {
    setState((prev) => {
      const marked = prev.subjects.map((s) =>
        s.id === subject.id
          ? {
              ...s,
              chapters: s.chapters.map((c) =>
                c.id === chapter.id
                  ? { ...c, status: 'Completed' as const, completedAt: getTodayISO() }
                  : c
              ),
            }
          : s
      );
      return {
        ...prev,
        subjects: scheduleSubjectsWithPt4(
          marked,
          prev.examDate,
          prev.pt3Portion,
          prev.pt3ExamDate,
          false
        ),
      };
    });
    setLectureTarget(null);
    setDppTarget({ subjectId: subject.id, chapterId: chapter.id });
    pushToast(
      'success',
      'Lecture Completed & DPP Unlocked',
      `Launching 10-question blueprint DPP for ${chapter.title}.`
    );
  };

  const handleToggleChapterComplete = (subjectId: string, chapterId: string) => {
    const previousSubjects = state.subjects;
    const targetSubject = previousSubjects.find((s) => s.id === subjectId);
    const targetChapter = targetSubject?.chapters.find((c) => c.id === chapterId);
    if (!targetChapter) return;

    const markingDone = targetChapter.status !== 'Completed';
    const today = getTodayISO();

    setState((prev) => {
      const updated = prev.subjects.map((s) =>
        s.id === subjectId
          ? {
              ...s,
              chapters: s.chapters.map((c) => {
                if (c.id !== chapterId) return c;
                if (markingDone) {
                  return {
                    ...c,
                    status: 'Completed' as const,
                    completedAt: today,
                  };
                }
                return {
                  ...c,
                  status: 'Pending' as const,
                  completedAt: undefined,
                };
              }),
            }
          : s
      );

      return {
        ...prev,
        subjects: scheduleSubjectsWithPt4(
          updated,
          prev.examDate,
          prev.pt3Portion,
          prev.pt3ExamDate,
          false
        ),
      };
    });

    pushToast(
      markingDone ? 'success' : 'info',
      markingDone ? `Completed: ${targetChapter.title}` : `Marked Pending: ${targetChapter.title}`,
      markingDone
        ? 'AI DPP unlocked and remaining schedule auto-rebalanced.'
        : 'Added back into your remaining study schedule.',
      {
        label: 'Undo',
        onClick: () => {
          setState((prev) => ({ ...prev, subjects: previousSubjects }));
        },
      }
    );
  };

  const handleApplyBulkStatusChanges = (statusById: Record<string, ChapterStatus>) => {
    const previousSubjects = state.subjects;
    const today = getTodayISO();

    let toCompleted = 0;
    let toHyRev = 0;
    let toPending = 0;

    const updatedSubjects = previousSubjects.map((s) => ({
      ...s,
      chapters: s.chapters.map((c) => {
        const nextStatus = statusById[c.id];
        if (!nextStatus || nextStatus === c.status) return c;

        if (nextStatus === 'Completed') {
          toCompleted++;
          return {
            ...c,
            status: 'Completed' as const,
            completedAt: c.completedAt || today,
          };
        }
        if (nextStatus === 'Needs Revision') {
          toHyRev++;
          return {
            ...c,
            status: 'Needs Revision' as const,
            completedAt: undefined,
          };
        }
        toPending++;
        return {
          ...c,
          status: nextStatus,
          completedAt: undefined,
        };
      }),
    }));

    const totalChanged = toCompleted + toHyRev + toPending;
    const rebalancedSubjects = scheduleSubjectsWithPt4(
      updatedSubjects,
      state.examDate,
      state.pt3Portion,
      state.pt3ExamDate,
      false
    );

    setState((prev) => ({
      ...prev,
      subjects: rebalancedSubjects,
    }));

    const summaryParts: string[] = [];
    if (toCompleted > 0) summaryParts.push(`${toCompleted} Completed`);
    if (toHyRev > 0) summaryParts.push(`${toHyRev} Final Revision`);
    if (toPending > 0) summaryParts.push(`${toPending} Phase 1 Pending`);

    const freshPendingLeft = rebalancedSubjects.reduce(
      (sum, s) => sum + s.chapters.filter((c) => c.status === 'Pending').length,
      0
    );

    pushToast(
      'success',
      totalChanged > 0
        ? `Updated ${totalChanged} ${totalChanged === 1 ? 'Chapter' : 'Chapters'} (${summaryParts.join(' · ')})`
        : 'Syllabus Status Verified',
      totalChanged > 0
        ? `Phase 1 now targets ${freshPendingLeft} fresh chapters first; Phase 2 HY chapters unlocked on Weekends & Feb.`
        : 'Two-phase schedule is already up to date.',
      {
        label: 'Re-Analyze with Gemini',
        onClick: () => {
          setActiveTab('dashboard');
          void handleAnalyzeWithGemini(rebalancedSubjects);
          setTimeout(() => {
            document
              .getElementById('gemini-strategy-panel')
              ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 120);
        },
      },
      totalChanged > 0
        ? {
            label: 'Undo',
            onClick: () => {
              setState((prev) => ({ ...prev, subjects: previousSubjects }));
            },
          }
        : undefined
    );
  };

  const handleToggleNeedsRevision = (subjectId: string, chapterId: string) => {
    const previousSubjects = state.subjects;
    const targetSubject = previousSubjects.find((s) => s.id === subjectId);
    const targetChapter = targetSubject?.chapters.find((c) => c.id === chapterId);
    if (!targetChapter || targetChapter.status === 'Completed') return;

    const markingRevision = targetChapter.status !== 'Needs Revision';

    setState((prev) => {
      const updated = prev.subjects.map((s) =>
        s.id === subjectId
          ? {
              ...s,
              chapters: s.chapters.map((c) => {
                if (c.id !== chapterId) return c;
                return {
                  ...c,
                  status: markingRevision ? ('Needs Revision' as const) : ('Pending' as const),
                };
              }),
            }
          : s
      );

      return {
        ...prev,
        subjects: scheduleSubjectsWithPt4(
          updated,
          prev.examDate,
          prev.pt3Portion,
          prev.pt3ExamDate,
          false
        ),
      };
    });

    pushToast(
      markingRevision ? 'success' : 'info',
      markingRevision
        ? `Moved to Final Revision Queue: ${targetChapter.title}`
        : `Returned to Phase 1 Pending: ${targetChapter.title}`,
      markingRevision
        ? 'Notes, NotebookLM Podcast, and AI DPP unlocked immediately. Slotted onto Weekend & February fast-revision track.'
        : 'Prioritized back into your Phase 1 fresh Term-2 study schedule.',
      {
        label: 'Undo',
        onClick: () => {
          setState((prev) => ({ ...prev, subjects: previousSubjects }));
        },
      }
    );
  };

  const handleToggleChapterHard = (subjectId: string, chapterId: string) => {
    const targetSubject = state.subjects.find((s) => s.id === subjectId);
    const targetChapter = targetSubject?.chapters.find((c) => c.id === chapterId);
    if (!targetChapter) return;
    const nextHard = !targetChapter.isHard;

    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) =>
        s.id === subjectId
          ? {
              ...s,
              chapters: s.chapters.map((c) =>
                c.id === chapterId ? { ...c, isHard: nextHard } : c
              ),
            }
          : s
      ),
    }));

    pushToast(
      nextHard ? 'warning' : 'info',
      nextHard ? `Flagged Hard: ${targetChapter.title}` : `Cleared Hard Flag: ${targetChapter.title}`,
      nextHard
        ? 'Synced live to AI Assistant, Sunday Mock Test & March Final Paper Generator for targeted practice.'
        : 'Updated across all modules.'
    );
  };

  const appendWeakConcepts = (
    prevQueue: AppState['revisionQueue'],
    weakConcepts: Array<{ subjectName: string; chapterTitle: string; concept: string; reason: string }>,
    chapterId?: string
  ) => {
    const now = Date.now();
    const today = getTodayISO();
    const existingKeys = new Set(
      prevQueue.filter((r) => !r.resolved).map((r) => `${r.subjectName}::${r.concept.toLowerCase()}`)
    );
    const additions = weakConcepts
      .filter((w) => w.concept?.trim() && !existingKeys.has(`${w.subjectName}::${w.concept.toLowerCase()}`))
      .map((w, idx) => ({
        id: `rev-${now}-${idx}`,
        chapterId,
        subjectName: w.subjectName || 'General',
        chapterTitle: w.chapterTitle || 'Core Chapter',
        concept: w.concept,
        reason: w.reason || 'Flagged for revision from auto-grader.',
        addedAt: today,
        resolved: false,
      }));
    return [...additions, ...prevQueue];
  };

  const handleSaveDppOutcome = (
    subjectId: string,
    chapterId: string,
    score: number,
    maxScore: number,
    percentage: number,
    weakConcepts: Array<{ subjectName: string; chapterTitle: string; concept: string; reason: string }>
  ) => {
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) =>
        s.id === subjectId
          ? {
              ...s,
              chapters: s.chapters.map((c) =>
                c.id === chapterId
                  ? {
                      ...c,
                      dppSummary: {
                        score,
                        maxScore,
                        percentage,
                        completedAt: getTodayISO(),
                      },
                    }
                  : c
              ),
            }
          : s
      ),
      revisionQueue: appendWeakConcepts(prev.revisionQueue, weakConcepts, chapterId),
    }));
  };

  const handleSaveMockRecord = (
    record: MockTestRecord,
    weakConcepts: Array<{ subjectName: string; chapterTitle: string; concept: string; reason: string }>
  ) => {
    setState((prev) => ({
      ...prev,
      mockHistory: [record, ...prev.mockHistory],
      revisionQueue: appendWeakConcepts(prev.revisionQueue, weakConcepts),
    }));
  };

  const handleToggleRevisionResolved = (id: string) => {
    setState((prev) => ({
      ...prev,
      revisionQueue: prev.revisionQueue.map((item) =>
        item.id === id ? { ...item, resolved: !item.resolved } : item
      ),
    }));
    pushToast('success', 'Concept marked as revised');
  };

  // Resolve live modal targets from state so edits reflect immediately
  const activeLectureSubject = lectureTarget
    ? state.subjects.find((s) => s.id === lectureTarget.subjectId) || null
    : null;
  const activeLectureChapter =
    activeLectureSubject && lectureTarget
      ? activeLectureSubject.chapters.find((c) => c.id === lectureTarget.chapterId) || null
      : null;

  const activeDppSubject = dppTarget
    ? state.subjects.find((s) => s.id === dppTarget.subjectId) || null
    : null;
  const activeDppChapter =
    activeDppSubject && dppTarget
      ? activeDppSubject.chapters.find((c) => c.id === dppTarget.chapterId) || null
      : null;

  const activeTabLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label || 'Dashboard';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0b0f19] dark:text-slate-100 transition-colors print:bg-white print:text-black">
      {/* Desktop Sidebar */}
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0e1422] lg:flex">
        {/* Brand */}
        <div className="flex h-16 items-center gap-3 border-b border-slate-200 dark:border-slate-800/90 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 font-display text-sm font-extrabold text-white shrink-0">
            VK
          </div>
          <span className="font-display text-base font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap truncate">
            VK-PW Topper Engine
          </span>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-1 p-3" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const countText =
              item.id === 'backlog' && backlogCount > 0
                ? String(backlogCount)
                : item.id === 'today' && todayCount > 0
                  ? String(todayCount)
                  : item.id === 'pt3' && pt3SelectedCount > 0
                    ? String(pt3SelectedCount)
                    : item.id === 'vault' && vaultPaperCount > 0
                      ? String(vaultPaperCount)
                      : item.id === 'paper-gen' && savedGeneratedPapersCount > 0
                        ? String(savedGeneratedPapersCount)
                        : null;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-indigo-600 text-white font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {countText && (
                  <span
                    className={`font-mono tabular-nums text-xs font-bold ${
                      active
                        ? 'text-indigo-100'
                        : item.id === 'backlog'
                          ? 'text-rose-500'
                          : item.id === 'vault'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-cyan-600 dark:text-cyan-400'
                    }`}
                  >
                    {countText}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer Actions */}
        <div className="space-y-2 border-t border-slate-200 dark:border-slate-800/90 p-3">
          <button
            type="button"
            onClick={() => setAssistantOpen(true)}
            className="flex w-full items-center gap-2.5 rounded-xl border border-cyan-500/40 bg-cyan-500/12 px-3.5 py-2.5 text-xs font-semibold text-cyan-800 dark:text-cyan-300 hover:bg-cyan-500/20 transition-colors whitespace-nowrap"
          >
            <Bot className="h-4 w-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
            AI Study Assistant
          </button>

          <button
            type="button"
            onClick={() => setBackupOpen(true)}
            className="flex w-full items-center gap-2.5 rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3.5 py-2.5 text-xs font-semibold text-cyan-800 dark:text-cyan-300 hover:bg-cyan-500/15 transition-colors whitespace-nowrap"
          >
            <Database className="h-4 w-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
            Backup / Sync Manager
          </button>

          <button
            type="button"
            onClick={() => setConfigOpen(true)}
            className="flex w-full items-center gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <Settings2 className="h-4 w-4 text-indigo-500" />
            Exam Config & PDF Import
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            className="flex w-full items-center justify-between rounded-xl px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors"
          >
            <span className="flex items-center gap-2.5">
              {state.theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-indigo-500" />
              )}
              {state.theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            </span>
          </button>
        </div>
      </aside>

      {/* Main Layout Area */}
      <div className="flex min-h-screen flex-col lg:pl-64 print:pl-0">
        {/* Top Header */}
        <header className="no-print sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800/90 bg-white/90 dark:bg-[#0b0f19]/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-display text-sm font-extrabold text-slate-900 dark:text-white whitespace-nowrap lg:hidden">
              VK-PW Topper Engine
            </span>
            <span className="hidden text-sm font-semibold text-slate-800 dark:text-slate-200 lg:inline whitespace-nowrap">
              {activeTabLabel}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
              aria-label="Toggle theme"
            >
              {state.theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-indigo-500" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setAssistantOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/12 px-3 py-2 text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20 transition-colors whitespace-nowrap"
            >
              <Bot className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">AI Assistant</span>
              <span className="sm:hidden">AI</span>
            </button>
            <button
              type="button"
              onClick={() => setBackupOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20 transition-colors whitespace-nowrap"
            >
              <Database className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Backup / Sync</span>
              <span className="sm:hidden">Sync</span>
            </button>
            <button
              type="button"
              onClick={() => setConfigOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors whitespace-nowrap"
            >
              <Settings2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Exam Config &amp; PDF</span>
              <span className="sm:hidden">Config</span>
            </button>
          </div>
        </header>

        {/* Active View Content */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:pb-10 print:max-w-none print:p-0">
          {activeTab === 'dashboard' && (
            <DashboardView
              state={state}
              aiAnalysisLoading={aiAnalysisLoading}
              aiAnalysisError={aiAnalysisError}
              onRunAiAnalysis={() => void handleAnalyzeWithGemini()}
              onNavigate={setActiveTab}
              onOpenLecture={(sub, ch) => setLectureTarget({ subjectId: sub.id, chapterId: ch.id })}
              onOpenDpp={(sub, ch) => setDppTarget({ subjectId: sub.id, chapterId: ch.id })}
              onToggleChapterComplete={handleToggleChapterComplete}
              onToggleNeedsRevision={handleToggleNeedsRevision}
              onRemoveFromToday={handleRemoveFromDay}
              onOpenBulkManager={openBulkManager}
              onApplyBulkStatusChanges={handleApplyBulkStatusChanges}
              onOpenBlueprint={() => setBlueprintOpen(true)}
              onOpenConfig={() => setConfigOpen(true)}
              onToggleRevisionResolved={handleToggleRevisionResolved}
              onRebalanceSchedule={handleRebalanceSchedule}
            />
          )}

          {activeTab === 'today' && (
            <TodaysClassView
              state={state}
              onOpenLecture={(sub, ch) => setLectureTarget({ subjectId: sub.id, chapterId: ch.id })}
              onOpenDpp={(sub, ch) => setDppTarget({ subjectId: sub.id, chapterId: ch.id })}
              onToggleChapterComplete={handleToggleChapterComplete}
              onToggleChapterHard={handleToggleChapterHard}
              onSkipReschedule={handleSkipRescheduleChapter}
              onRemoveFromDay={handleRemoveFromDay}
              onClearDay={handleClearDaySchedule}
              onRebalanceSchedule={handleRebalanceSchedule}
            />
          )}

          {activeTab === 'pt3' && (
            <Pt3PortionView
              state={state}
              onUpdatePt3Portion={handleUpdatePt3Portion}
              onUpdatePt3ExamDate={handleUpdatePt3ExamDate}
              onApplyPt3AiSchedule={handleApplyPt3AiSchedule}
              onToggleChapterComplete={handleToggleChapterComplete}
              onMoveToToday={handleCoverToday}
              onOpenLecture={(sub, ch) => setLectureTarget({ subjectId: sub.id, chapterId: ch.id })}
              onOpenDpp={(sub, ch) => setDppTarget({ subjectId: sub.id, chapterId: ch.id })}
              onToast={pushToast}
            />
          )}

          {activeTab === 'subjects' && (
            <SubjectsView
              state={state}
              onAddSubject={handleAddSubject}
              onUpdateSubject={handleUpdateSubject}
              onDeleteSubject={handleDeleteSubject}
              onBulkAddChapters={handleBulkAddChapters}
              onSaveChapter={handleSaveChapter}
              onDeleteChapter={handleDeleteChapter}
              onToggleChapterComplete={handleToggleChapterComplete}
              onToggleNeedsRevision={handleToggleNeedsRevision}
              onToggleChapterHard={handleToggleChapterHard}
              onMoveToToday={handleCoverToday}
              onOpenBulkManager={openBulkManager}
              onApplyBulkStatusChanges={handleApplyBulkStatusChanges}
              onOpenLecture={(sub, ch) => setLectureTarget({ subjectId: sub.id, chapterId: ch.id })}
              onOpenDpp={(sub, ch) => setDppTarget({ subjectId: sub.id, chapterId: ch.id })}
              onOpenPlaylistImporter={(subjectId) =>
                setPlaylistModal({ open: true, subjectId })
              }
              onOpenPyqAnalyzer={(subjectId) => {
                setVaultSubjectFilter(subjectId);
                setVaultInitialMode('papers');
                setActiveTab('vault');
              }}
              onOpenBlueprintVault={(subjectId) => {
                setVaultSubjectFilter(subjectId);
                setVaultInitialMode('blueprints');
                setActiveTab('vault');
              }}
              onOpenConfigPdf={() => setConfigOpen(true)}
              onOpenBlueprint={() => setBlueprintOpen(true)}
              onRebalanceSchedule={handleRebalanceSchedule}
            />
          )}

          {activeTab === 'vault' && (
            <PaperVaultView
              state={state}
              initialSubjectId={vaultSubjectFilter}
              initialVaultMode={vaultInitialMode}
              onMergePyqData={handleMergePyqData}
              onRemovePyqSource={handleRemovePyqSource}
              onApplyBlueprintDiff={handleApplyBlueprintDiff}
              onOpenLecture={(sub, ch) => setLectureTarget({ subjectId: sub.id, chapterId: ch.id })}
              onOpenDpp={(sub, ch) => setDppTarget({ subjectId: sub.id, chapterId: ch.id })}
              onToast={pushToast}
            />
          )}

          {activeTab === 'paper-gen' && (
            <ExamPaperGeneratorView
              state={state}
              onSaveBookLinks={handleSaveBookLinks}
              onSaveGeneratedPaper={handleSaveGeneratedPaper}
              onDeleteGeneratedPaper={handleDeleteGeneratedPaper}
              onToast={pushToast}
            />
          )}

          {activeTab === 'backlog' && (
            <BacklogKillerView
              state={state}
              onCoverToday={handleCoverToday}
              onMoveToSunday={handleMoveToSunday}
              onRebalanceAll={handleRebalanceSchedule}
              onToggleChapterComplete={handleToggleChapterComplete}
              onOpenLecture={(sub, ch) => setLectureTarget({ subjectId: sub.id, chapterId: ch.id })}
            />
          )}

          {activeTab === 'mock' && (
            <SundayMockView
              state={state}
              onOpenBlueprint={() => setBlueprintOpen(true)}
              onSaveMockRecord={handleSaveMockRecord}
              onToast={pushToast}
            />
          )}
        </main>
      </div>

      {/* Mobile Compact Bottom Navigation (<= 15% mobile sticky cap combined with 56px top bar) */}
      <nav
        aria-label="Mobile navigation"
        className="no-print fixed inset-x-0 bottom-0 z-30 flex items-center overflow-x-auto border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0e1422]/95 backdrop-blur-md lg:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex min-w-[54px] flex-1 flex-col items-center justify-center gap-0.5 px-1 py-2 text-[10px] font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'text-indigo-600 dark:text-indigo-400 font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals & Drawers */}
      <AiStudyAssistantDrawer
        isOpen={assistantOpen}
        onClose={() => setAssistantOpen(false)}
        state={state}
        onToast={pushToast}
        onApplyScheduleActions={handleApplyAssistantActions}
        onOpenTodaysClass={() => {
          setAssistantOpen(false);
          setActiveTab('today');
        }}
      />

      <BackupRestoreModal
        isOpen={backupOpen}
        onClose={() => setBackupOpen(false)}
        state={state}
        onImportProgressJson={handleImportJson}
        onAudiosRestored={handleAudiosRestored}
        onToast={pushToast}
      />

      <ExamConfigModal
        isOpen={configOpen}
        onClose={() => setConfigOpen(false)}
        state={state}
        onUpdateExamMeta={handleUpdateExamMeta}
        onImportParsedSyllabus={handleImportParsedSyllabus}
        onOpenPlaylistImporter={() => setPlaylistModal({ open: true })}
        onOpenBackupManager={() => {
          setConfigOpen(false);
          setBackupOpen(true);
        }}
        onLoadSample={handleLoadSample}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
        onResetAll={handleResetAll}
        onToast={pushToast}
      />

      <PlaylistImportModal
        isOpen={playlistModal.open}
        initialSubjectId={playlistModal.subjectId}
        subjects={state.subjects}
        onClose={() => setPlaylistModal((prev) => ({ ...prev, open: false }))}
        onApplyPlaylistMapping={handleApplyPlaylistMapping}
        onAttachQuickVideos={handleAttachQuickVideos}
        onToast={pushToast}
      />

      <BlueprintDrawer
        isOpen={blueprintOpen}
        onClose={() => setBlueprintOpen(false)}
        blueprint={state.blueprint}
        onSave={(updated) => {
          setState((prev) => ({ ...prev, blueprint: updated }));
          pushToast('success', 'Exam Blueprint Saved', `${updated.sections.length} sections · ${updated.totalMarks} total marks.`);
        }}
      />

      <BulkChecklistModal
        isOpen={bulkManager.open}
        initialFilter={bulkManager.preset}
        onClose={() => setBulkManager((prev) => ({ ...prev, open: false }))}
        subjects={state.subjects}
        onApplyBulkStatusChanges={handleApplyBulkStatusChanges}
      />

      <PyqAnalyzerModal
        isOpen={pyqModal.open}
        initialSubjectId={pyqModal.subjectId}
        subjects={state.subjects}
        pyqHotspotsData={state.pyqHotspotsData}
        onClose={() => setPyqModal((prev) => ({ ...prev, open: false }))}
        onMergePyqData={handleMergePyqData}
        onToast={pushToast}
      />

      {activeLectureSubject && activeLectureChapter && (
        <LectureRoomModal
          subject={activeLectureSubject}
          chapter={activeLectureChapter}
          examTitle={state.examTitle}
          pyqHotspot={findChapterPyqHotspot(
            state.pyqHotspotsData,
            activeLectureChapter,
            activeLectureSubject
          )}
          subjectPyqPattern={findSubjectPyqPattern(
            state.pyqHotspotsData,
            activeLectureSubject
          )}
          onClose={() => setLectureTarget(null)}
          onUpdateChapter={handleUpdateChapterPatch}
          onCompleteAndUnlockDpp={handleCompleteAndUnlockDpp}
          onOpenDpp={(sub, ch) => {
            setLectureTarget(null);
            setDppTarget({ subjectId: sub.id, chapterId: ch.id });
          }}
          onToast={pushToast}
        />
      )}

      {activeDppSubject && activeDppChapter && (
        <DppModal
          subject={activeDppSubject}
          chapter={activeDppChapter}
          blueprint={state.blueprint}
          pyqSubjectPattern={findSubjectPyqPattern(
            state.pyqHotspotsData,
            activeDppSubject
          )}
          pyqChapterHotspot={findChapterPyqHotspot(
            state.pyqHotspotsData,
            activeDppChapter,
            activeDppSubject
          )}
          onClose={() => setDppTarget(null)}
          onSaveDppOutcome={handleSaveDppOutcome}
          onToast={pushToast}
        />
      )}

      {/* Toast Notification Stack */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="no-print fixed bottom-16 right-4 z-[60] flex w-full max-w-sm flex-col gap-2 lg:bottom-5"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`flex items-start gap-3 rounded-xl border p-3.5 shadow-xl backdrop-blur-md ${
                toast.type === 'success'
                  ? 'border-emerald-500/30 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100'
                  : toast.type === 'error'
                    ? 'border-rose-500/40 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100'
                    : toast.type === 'warning'
                      ? 'border-amber-500/40 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100'
                      : 'border-indigo-500/30 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100'
              }`}
            >
              {toast.type === 'success' && (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
              )}
              {toast.type === 'error' && (
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
              )}
              {toast.type === 'warning' && (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              )}
              {toast.type === 'info' && (
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold">{toast.title}</p>
                {toast.detail && (
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 leading-snug">
                    {toast.detail}
                  </p>
                )}
                {(toast.actionLabel || toast.secondaryActionLabel) && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {toast.actionLabel && toast.onAction && (
                      <button
                        type="button"
                        onClick={() => {
                          toast.onAction?.();
                          dismissToast(toast.id);
                        }}
                        className="inline-flex items-center rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500 transition-colors"
                      >
                        {toast.actionLabel}
                      </button>
                    )}
                    {toast.secondaryActionLabel && toast.onSecondaryAction && (
                      <button
                        type="button"
                        onClick={() => {
                          toast.onSecondaryAction?.();
                          dismissToast(toast.id);
                        }}
                        className="inline-flex items-center rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        {toast.secondaryActionLabel}
                      </button>
                    )}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
