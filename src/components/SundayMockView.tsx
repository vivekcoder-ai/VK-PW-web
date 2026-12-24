import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Flag,
  Loader2,
  Play,
  SlidersHorizontal,
  XCircle,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import type {
  AppState,
  AssessmentQuestion,
  GradeAssessmentResponse,
  MockTestRecord,
} from '../types';
import { apiGenerateMockTest, apiGradeAssessment } from '../utils/api';
import { formatDisplayDate, getTodayISO } from '../utils/scheduler';
import {
  getCompactRepoTextSnippets,
  listAllExamRepoCounts,
  subscribeEcosystemRepoUpdated,
  type SubjectRepoCount,
} from '../utils/examPaperStorage';
import {
  buildMockUnifiedContext,
  isChapterWeakOrHard,
} from '../utils/unifiedEcosystem';

interface SundayMockViewProps {
  state: AppState;
  onOpenBlueprint: () => void;
  onSaveMockRecord: (
    record: MockTestRecord,
    weakConcepts: Array<{ subjectName: string; chapterTitle: string; concept: string; reason: string }>
  ) => void;
  onToast: (type: 'success' | 'error' | 'info' | 'warning', title: string, detail?: string) => void;
}

type MockPhase = 'lobby' | 'exam' | 'result';

function formatTimer(sec: number): string {
  const safe = Math.max(0, sec);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const SundayMockView: React.FC<SundayMockViewProps> = ({
  state,
  onOpenBlueprint,
  onSaveMockRecord,
  onToast,
}) => {
  const allChapters = state.subjects.flatMap((subject) =>
    subject.chapters.map((chapter) => ({ subject, chapter }))
  );
  const completedIds = allChapters
    .filter((entry) => entry.chapter.status === 'Completed')
    .map((entry) => entry.chapter.id);
  const completedAndRevisionIds = allChapters
    .filter(
      (entry) =>
        entry.chapter.status === 'Completed' || entry.chapter.status === 'Needs Revision'
    )
    .map((entry) => entry.chapter.id);
  const weakAndBacklogIds = allChapters
    .filter((entry) => isChapterWeakOrHard(entry.chapter))
    .map((entry) => entry.chapter.id);

  const [repoCounts, setRepoCounts] = useState<Record<string, SubjectRepoCount>>({});

  useEffect(() => {
    let active = true;
    const loadCounts = () => {
      listAllExamRepoCounts()
        .then((counts) => {
          if (active) setRepoCounts(counts);
        })
        .catch(() => {});
    };
    loadCounts();
    const unsub = subscribeEcosystemRepoUpdated(loadCounts);
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const [selectedChapterIds, setSelectedChapterIds] = useState<string[]>(() =>
    completedAndRevisionIds.length > 0
      ? completedAndRevisionIds
      : allChapters.slice(0, 4).map((e) => e.chapter.id)
  );

  const selectedEntries = useMemo(
    () => allChapters.filter((e) => selectedChapterIds.includes(e.chapter.id)),
    [allChapters, selectedChapterIds]
  );

  const unifiedMockPreview = useMemo(
    () => buildMockUnifiedContext(state, selectedEntries),
    [state, selectedEntries]
  );

  const selectedRepoDocsCount = useMemo(() => {
    const subIds = new Set(selectedEntries.map((e) => e.subject.id));
    let count = 0;
    subIds.forEach((sid) => {
      count += repoCounts[sid]?.count || 0;
    });
    return count;
  }, [selectedEntries, repoCounts]);

  const [phase, setPhase] = useState<MockPhase>('lobby');
  const [mockPreset, setMockPreset] = useState<'annual-70' | 'pt4-40' | 'custom'>('annual-70');
  const [customMockMarks, setCustomMockMarks] = useState<number>(70);
  const [generating, setGenerating] = useState(false);
  const [grading, setGrading] = useState(false);

  const resolvedMockMarks = useMemo(() => {
    if (mockPreset === 'pt4-40') return 40;
    if (mockPreset === 'custom') {
      return Math.max(20, Math.min(100, Math.round(Number(customMockMarks) || 70)));
    }
    return state.blueprint?.totalMarks > 0 && state.blueprint.totalMarks <= 100
      ? state.blueprint.totalMarks
      : 70;
  }, [mockPreset, customMockMarks, state.blueprint?.totalMarks]);

  const resolvedMockPatternLabel = useMemo(() => {
    if (mockPreset === 'pt4-40') return '40-Mark DAV PT-4 Pattern (Bihar Zone)';
    if (mockPreset === 'custom') return `${resolvedMockMarks}-Mark Custom DAV Pattern`;
    return `${resolvedMockMarks}-Mark DAV Bihar Zone Annual Pattern`;
  }, [mockPreset, resolvedMockMarks]);

  const [mockTitle, setMockTitle] = useState('');
  const [questions, setQuestions] = useState<AssessmentQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [markedReview, setMarkedReview] = useState<Record<string, boolean>>({});
  const [secondsLeft, setSecondsLeft] = useState(45 * 60);
  const [initialDurationSec, setInitialDurationSec] = useState(45 * 60);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [gradedResult, setGradedResult] = useState<GradeAssessmentResponse | null>(null);

  const autoSubmitRef = useRef(false);

  const poolKey = completedAndRevisionIds.join(',');

  // Keep selectedChapterIds synced with newly completed / HY revision chapters in lobby
  useEffect(() => {
    if (phase !== 'lobby') return;
    if (completedAndRevisionIds.length > 0) {
      setSelectedChapterIds(completedAndRevisionIds);
    } else {
      const validSet = new Set(allChapters.map((e) => e.chapter.id));
      setSelectedChapterIds((prev) => {
        const kept = prev.filter((id) => validSet.has(id));
        return kept.length > 0 ? kept : allChapters.slice(0, 4).map((e) => e.chapter.id);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poolKey, state.subjects.length]);

  // Countdown timer during active exam
  useEffect(() => {
    if (phase !== 'exam' || grading) return;
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          if (!autoSubmitRef.current) {
            autoSubmitRef.current = true;
            void handleSubmitExam(true);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, grading, questions, answers]);

  const toggleChapter = (id: string) => {
    setSelectedChapterIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleStartMockTest = async () => {
    const chosen = allChapters.filter((e) => selectedChapterIds.includes(e.chapter.id));
    if (chosen.length === 0) {
      onToast('warning', 'Select at least one chapter to start the mock test');
      return;
    }

    setGenerating(true);
    autoSubmitRef.current = false;
    let repoSnippets: Array<{
      subjectName: string;
      fileName: string;
      docCategory: string;
      excerpt: string;
    }> = [];
    try {
      const unified = buildMockUnifiedContext(state, chosen);
      const uniqueSubIds = Array.from(new Set(chosen.map((e) => e.subject.id)));
      const snippets = await getCompactRepoTextSnippets(uniqueSubIds, 12000).catch(() => []);
      repoSnippets = snippets.map((s) => ({
        subjectName: s.subjectName,
        fileName: s.fileName,
        docCategory: s.docCategory,
        excerpt: s.excerpt,
      }));

      const res = await apiGenerateMockTest({
        examName: state.examTitle,
        chapters: chosen.map((e) => ({
          subjectName: e.subject.name,
          chapterTitle: e.chapter.title,
          marksWeightage: e.chapter.marksWeightage,
          status: e.chapter.status,
          isHard: Boolean(e.chapter.isHard),
          notes: e.chapter.notes,
        })),
        blueprint: state.blueprint,
        targetMarks: resolvedMockMarks,
        durationMinutes: resolvedMockMarks <= 45 ? 45 : 60,
        examPatternLabel: resolvedMockPatternLabel,
        vaultContextSummary: unified.vaultContextSummary || undefined,
        weakTargetsSummary: unified.weakTargetsSummary || undefined,
        linkedBookSummary: unified.linkedBookSummary || undefined,
        driveBookLinks:
          unified.driveBookLinks.length > 0 ? unified.driveBookLinks : undefined,
        repoExtracts: repoSnippets.length > 0 ? repoSnippets : undefined,
      });

      const qs = res.questions || [];
      if (qs.length === 0) {
        throw new Error('Mock test returned no questions.');
      }

      const durationSec = Math.max(20, Math.min(180, Number(res.durationMinutes) || 60)) * 60;
      setMockTitle(res.title || `AITS Sunday Mock Test — ${formatDisplayDate(getTodayISO())}`);
      setQuestions(qs);
      setCurrentIdx(0);
      setAnswers({});
      setMarkedReview({});
      setSecondsLeft(durationSec);
      setInitialDurationSec(durationSec);
      setGradedResult(null);
      setConfirmSubmit(false);
      setPhase('exam');
      onToast(
        'success',
        'AITS Sunday Mock Test Started',
        `${qs.length} questions synced with Vault hotspots, repo extracts & live weak targets.`
      );
    } catch (err) {
      onToast(
        'error',
        'Mock Test Generation Failed',
        err instanceof Error ? err.message : 'Unable to create Sunday Mock Test.'
      );
    } finally {
      repoSnippets.length = 0;
      setGenerating(false);
    }
  };

  const handleSubmitExam = async (timedOut = false) => {
    if (grading || questions.length === 0) return;
    setGrading(true);
    setConfirmSubmit(false);
    if (timedOut) {
      onToast('info', 'Time Up — Auto-Submitting Exam', 'Gemini is evaluating your responses now.');
    }

    try {
      const res = await apiGradeAssessment({
        assessmentType: 'MOCK',
        title: mockTitle,
        questions,
        userAnswers: answers,
      });

      setGradedResult(res);

      // Build section breakdown
      const sectionMap = new Map<string, { scored: number; total: number }>();
      questions.forEach((q) => {
        const g = res.results.find((r) => r.questionId === q.id);
        const cur = sectionMap.get(q.sectionName) || { scored: 0, total: 0 };
        cur.scored += Number(g?.marksAwarded || 0);
        cur.total += Number(g?.maxMarks || q.marks || 1);
        sectionMap.set(q.sectionName, cur);
      });

      const record: MockTestRecord = {
        id: `mock-${Date.now()}`,
        date: getTodayISO(),
        title: mockTitle,
        scoredMarks: res.scoredMarks,
        totalMarks: res.totalMarks,
        percentage: Math.round(res.percentage),
        totalQuestions: questions.length,
        durationTakenSec: Math.max(1, initialDurationSec - secondsLeft),
        sectionBreakdown: Array.from(sectionMap.entries()).map(([section, stats]) => ({
          section,
          scored: Math.round(stats.scored * 10) / 10,
          total: stats.total,
        })),
        weakConcepts: (res.weakConcepts || []).map((w) => w.concept),
      };

      onSaveMockRecord(record, res.weakConcepts || []);
      setPhase('result');
      onToast(
        'success',
        `Mock Test Graded: ${res.scoredMarks}/${res.totalMarks} (${Math.round(res.percentage)}%)`,
        'Saved to Score History and updated Revision Queue.'
      );
    } catch (err) {
      autoSubmitRef.current = false;
      onToast(
        'error',
        'Mock Grading Failed',
        err instanceof Error ? err.message : 'Unable to grade Sunday Mock Test.'
      );
    } finally {
      setGrading(false);
    }
  };

  // PHASE 1: AITS LOBBY & SCORE HISTORY
  if (phase === 'lobby') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              Sunday Mock Test (AITS Style)
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              20-question authentic DAV Class VII Bihar Zone mock test calibrated to your Paper Vault blueprint ({resolvedMockMarks}M pattern) with timer, palette navigator, and AI grading.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenBlueprint}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap self-start sm:self-auto"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-cyan-500" />
            Blueprint Rules ({state.blueprint.totalMarks}M · {state.blueprint.sections.length} Sections)
          </button>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left 7 cols: Chapter Pool Selector + Launch CTA */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-5 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Select Test Syllabus Pool
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Defaults to Completed &amp; Final Revision chapters ({completedAndRevisionIds.length}). Toggle any chapter to customize scope.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedChapterIds(
                      completedIds.length > 0 ? completedIds : allChapters.map((e) => e.chapter.id)
                    )
                  }
                  className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
                >
                  Completed ({completedIds.length})
                </button>
                <span className="text-slate-400">·</span>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedChapterIds(
                      completedAndRevisionIds.length > 0
                        ? completedAndRevisionIds
                        : allChapters.map((e) => e.chapter.id)
                    )
                  }
                  className="font-semibold text-violet-600 dark:text-violet-400 hover:underline whitespace-nowrap"
                >
                  Completed + HY ({completedAndRevisionIds.length})
                </button>
                {weakAndBacklogIds.length > 0 && (
                  <>
                    <span className="text-slate-400">·</span>
                    <button
                      type="button"
                      onClick={() => setSelectedChapterIds(weakAndBacklogIds)}
                      className="font-semibold text-rose-600 dark:text-rose-400 hover:underline whitespace-nowrap"
                    >
                      Weak + Backlog ({weakAndBacklogIds.length})
                    </button>
                  </>
                )}
                <span className="text-slate-400">·</span>
                <button
                  type="button"
                  onClick={() => setSelectedChapterIds(allChapters.map((e) => e.chapter.id))}
                  className="font-semibold text-slate-600 dark:text-slate-300 hover:underline whitespace-nowrap"
                >
                  All ({allChapters.length})
                </button>
              </div>
            </div>

            {allChapters.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                Add subjects and chapters first to generate a Sunday Mock Test.
              </p>
            ) : (
              <div className="max-h-80 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                {allChapters.map(({ subject, chapter }) => {
                  const checked = selectedChapterIds.includes(chapter.id);
                  return (
                    <label
                      key={chapter.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 text-xs cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleChapter(chapter.id)}
                          className="h-4 w-4 accent-indigo-600"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900 dark:text-slate-100">
                            {chapter.title}
                          </p>
                          <p className="text-slate-500 dark:text-slate-400">
                            {subject.name} · {chapter.marksWeightage}M ·{' '}
                            {chapter.status === 'Needs Revision'
                              ? 'Needs Revision (HY)'
                              : chapter.status}
                            {chapter.isHard ? ' · Hard' : ''}
                          </p>
                        </div>
                      </div>
                      <span
                        className="h-2.5 w-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: subject.color }}
                        aria-hidden="true"
                      />
                    </label>
                  );
                })}
              </div>
            )}

            <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
                  DAV Mock Pattern:
                </label>
                <select
                  value={mockPreset}
                  onChange={(e) =>
                    setMockPreset(e.target.value as 'annual-70' | 'pt4-40' | 'custom')
                  }
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:border-cyan-500 focus:outline-none"
                >
                  <option value="annual-70">
                    {state.blueprint?.totalMarks || 70} Marks — DAV Bihar Zone Annual Blueprint
                  </option>
                  <option value="pt4-40">40 Marks — PT-4 Unit Exam Pattern</option>
                  <option value="custom">Custom Marks</option>
                </select>
                {mockPreset === 'custom' && (
                  <input
                    type="number"
                    min={20}
                    max={100}
                    step={5}
                    value={customMockMarks}
                    onChange={(e) => setCustomMockMarks(Number(e.target.value))}
                    aria-label="Custom mock marks"
                    className="w-20 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 font-mono tabular-nums text-xs font-bold text-slate-900 dark:text-slate-100 focus:border-cyan-500 focus:outline-none"
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  <div>
                    {selectedChapterIds.length} chapters selected · 20 Mixed Qs ({resolvedMockMarks}M Pattern)
                  </div>
                  <div className="text-[11px] text-cyan-700 dark:text-cyan-400">
                    Synced · {unifiedMockPreview.vaultHotspotCount} Vault hotspots ·{' '}
                    {unifiedMockPreview.weakTargetCount} Weak/Backlog targets
                    {unifiedMockPreview.linkedBookCount > 0
                      ? ` · ${unifiedMockPreview.linkedBookCount} Drive books`
                      : ''}{' '}
                    · {selectedRepoDocsCount} Repo docs
                  </div>
                </div>
                <button
                  type="button"
                  disabled={generating || selectedChapterIds.length === 0}
                  onClick={() => void handleStartMockTest()}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60 transition-colors"
                >
                  {generating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Generating {resolvedMockMarks}M DAV Mock...
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4 fill-current" />
                      Launch {resolvedMockMarks}M Sunday Mock Test
                    </>
                  )}
                </button>
              </div>
            </div>
          </section>

          {/* Right 5 cols: Mock Test Score History */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-4 lg:col-span-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Mock Test Score History
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Persistent AITS performance tracker.
                </p>
              </div>
              <Award className="h-5 w-5 text-cyan-500" />
            </div>

            {state.mockHistory.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Complete your first Sunday Mock Test to record your score history here.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {state.mockHistory.map((rec) => (
                  <div
                    key={rec.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                          {rec.title}
                        </p>
                        <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {formatDisplayDate(rec.date)} · {rec.totalQuestions} Qs ·{' '}
                          {Math.round(rec.durationTakenSec / 60)} min
                        </p>
                      </div>
                      <span className="font-mono tabular-nums text-base font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
                        {rec.percentage}%
                      </span>
                    </div>

                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-indigo-500"
                        style={{ width: `${Math.min(100, rec.percentage)}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      <span>
                        Score: {rec.scoredMarks} / {rec.totalMarks}
                      </span>
                      <span>{rec.sectionBreakdown.length} sections</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    );
  }

  // PHASE 2: LIVE AITS EXAM INTERFACE
  if (phase === 'exam') {
    const activeQ = questions[currentIdx];
    const isObjective = Array.isArray(activeQ?.options) && activeQ.options.length > 0;
    const answeredCount = questions.filter((q) => (answers[q.id] || '').trim().length > 0).length;
    const reviewCount = questions.filter((q) => markedReview[q.id]).length;
    const isLowTime = secondsLeft < 300;

    return (
      <div className="space-y-6">
        {/* Exam Top Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] px-6 py-4">
          <div className="min-w-0">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              AITS Live Exam Mode · {state.blueprint.examName}
            </p>
            <h1 className="truncate text-lg font-bold text-slate-900 dark:text-slate-50">
              {mockTitle}
            </h1>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 font-mono tabular-nums text-sm font-bold ${
                isLowTime
                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100'
              }`}
            >
              <Clock className="h-4 w-4" />
              {formatTimer(secondsLeft)}
            </div>

            {!confirmSubmit ? (
              <button
                type="button"
                disabled={grading}
                onClick={() => setConfirmSubmit(true)}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors whitespace-nowrap"
              >
                Submit Mock Test
              </button>
            ) : (
              <div className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                <span className="text-xs font-medium text-amber-800 dark:text-amber-200">
                  Submit ({answeredCount}/{questions.length})?
                </span>
                <button
                  type="button"
                  disabled={grading}
                  onClick={() => void handleSubmitExam(false)}
                  className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-500"
                >
                  {grading ? 'Grading...' : 'Confirm'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmSubmit(false)}
                  className="rounded px-2 py-1 text-xs text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </header>

        {grading ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] py-20 text-center space-y-4">
            <Loader2 className="mx-auto h-10 w-10 animate-spin text-indigo-500" />
            <p className="text-base font-bold text-slate-900 dark:text-slate-100">
              Gemini Auto-Grader is evaluating all {questions.length} answers...
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Checking objective keys, applying step-marking for subjective responses, and compiling weak concepts.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Active Question Panel (8 cols) */}
            {activeQ && (
              <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-5 lg:col-span-8">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-4 text-xs text-slate-500 dark:text-slate-400">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                      Question {currentIdx + 1} / {questions.length}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {activeQ.sectionName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {activeQ.subjectName} — {activeQ.chapterTitle}
                    </span>
                  </div>
                  <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                    {activeQ.marks} {activeQ.marks === 1 ? 'Mark' : 'Marks'}
                  </span>
                </div>

                {activeQ.passage && activeQ.passage.trim().length > 0 && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-4 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    <p className="mb-1.5 font-semibold text-slate-900 dark:text-slate-100">
                      Case Study / Source Passage
                    </p>
                    <p className="whitespace-pre-wrap">{activeQ.passage}</p>
                  </div>
                )}

                <p className="whitespace-pre-wrap text-base font-medium leading-relaxed text-slate-900 dark:text-slate-50">
                  {activeQ.question}
                </p>

                {isObjective ? (
                  <div className="space-y-2.5">
                    {activeQ.options.map((opt, idx) => {
                      const selected = answers[activeQ.id] === opt;
                      return (
                        <label
                          key={idx}
                          className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm cursor-pointer transition-colors ${
                            selected
                              ? 'border-indigo-500 bg-indigo-500/12 text-slate-900 dark:text-white font-medium'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                          }`}
                        >
                          <input
                            type="radio"
                            name={`mock-${activeQ.id}`}
                            checked={selected}
                            onChange={() =>
                              setAnswers((prev) => ({ ...prev, [activeQ.id]: opt }))
                            }
                            className="mt-1 accent-indigo-600"
                          />
                          <span>{opt}</span>
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <textarea
                    rows={activeQ.questionType.toLowerCase().includes('long') ? 7 : 4}
                    value={answers[activeQ.id] || ''}
                    onChange={(e) =>
                      setAnswers((prev) => ({ ...prev, [activeQ.id]: e.target.value }))
                    }
                    placeholder="Write your answer clearly with steps/formulas for full marking-scheme credit..."
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-4 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                  />
                )}

                {/* Question Action Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 pt-4">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setMarkedReview((prev) => ({
                          ...prev,
                          [activeQ.id]: !prev[activeQ.id],
                        }))
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                        markedReview[activeQ.id]
                          ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Flag className="h-3.5 w-3.5" />
                      {markedReview[activeQ.id] ? 'Marked for Review' : 'Mark for Review'}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setAnswers((prev) => {
                          const next = { ...prev };
                          delete next[activeQ.id];
                          return next;
                        })
                      }
                      className="rounded-lg px-3 py-2 text-xs font-medium text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      Clear Response
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={currentIdx === 0}
                      onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      Prev
                    </button>
                    <button
                      type="button"
                      disabled={currentIdx === questions.length - 1}
                      onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-40"
                    >
                      Save & Next
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </section>
            )}

            {/* Question Palette Navigator (4 cols) */}
            <aside className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-5 lg:col-span-4 self-start">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Question Palette
                </h2>
                <p className="mt-1 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {answeredCount} Answered · {questions.length - answeredCount} Unanswered ·{' '}
                  {reviewCount} Review
                </p>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {questions.map((q, idx) => {
                  const isAnswered = (answers[q.id] || '').trim().length > 0;
                  const isReview = Boolean(markedReview[q.id]);
                  const isCurrent = idx === currentIdx;

                  let style =
                    'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300';
                  if (isReview) {
                    style =
                      'border-amber-500 bg-amber-500/20 text-amber-800 dark:text-amber-200 font-bold';
                  } else if (isAnswered) {
                    style =
                      'border-emerald-500 bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 font-bold';
                  }

                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setCurrentIdx(idx)}
                      className={`h-10 rounded-lg border font-mono tabular-nums text-xs transition-transform ${style} ${
                        isCurrent ? 'ring-2 ring-indigo-500 ring-offset-2 dark:ring-offset-[#111827]' : ''
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-4 text-xs text-slate-600 dark:text-slate-400">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2">
                    <span className="h-3 w-3 rounded border border-emerald-500 bg-emerald-500/25" />
                    Answered
                  </span>
                  <span className="font-mono tabular-nums">{answeredCount}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2">
                    <span className="h-3 w-3 rounded border border-amber-500 bg-amber-500/25" />
                    Marked for Review
                  </span>
                  <span className="font-mono tabular-nums">{reviewCount}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2">
                    <span className="h-3 w-3 rounded border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900" />
                    Unanswered
                  </span>
                  <span className="font-mono tabular-nums">{questions.length - answeredCount}</span>
                </div>
              </div>
            </aside>
          </div>
        )}
      </div>
    );
  }

  // PHASE 3: DETAILED SCORECARD & EXPLANATIONS
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            AITS Sunday Mock Test Scorecard
          </p>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">{mockTitle}</h1>
        </div>
        <button
          type="button"
          onClick={() => setPhase('lobby')}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
        >
          Back to Mock Test Hub
        </button>
      </div>

      {gradedResult && (
        <>
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-5">
              <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300">Total Score</p>
              <p className="mt-1.5 text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {gradedResult.scoredMarks} / {gradedResult.totalMarks}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Percentage</p>
              <p className="mt-1.5 text-3xl font-bold font-mono tabular-nums text-cyan-600 dark:text-cyan-400">
                {Math.round(gradedResult.percentage)}%
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Concepts Added to Revision Queue
              </p>
              <p className="mt-1.5 text-3xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
                {gradedResult.weakConcepts?.length || 0}
              </p>
            </div>
          </section>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            <span className="font-bold text-slate-900 dark:text-slate-100">Examiner Feedback: </span>
            {gradedResult.overallFeedback}
          </div>

          <div className="space-y-4">
            {questions.map((q, idx) => {
              const g = gradedResult.results.find((r) => r.questionId === q.id);
              const userAns = (answers[q.id] || '').trim() || '(Unattempted)';
              return (
                <article
                  key={q.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>
                      Q{idx + 1} · {q.sectionName} · {q.subjectName} ({q.chapterTitle})
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono font-bold text-slate-900 dark:text-slate-100">
                      {g?.status === 'Correct' ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      ) : (
                        <XCircle className="h-4 w-4 text-rose-500" />
                      )}
                      {g?.marksAwarded ?? 0} / {g?.maxMarks ?? q.marks} Marks
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-pre-wrap">
                    {q.question}
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3">
                      <p className="font-semibold text-slate-600 dark:text-slate-400">Your Answer</p>
                      <p className="mt-1 text-slate-900 dark:text-slate-100 whitespace-pre-wrap">{userAns}</p>
                    </div>
                    <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-3">
                      <p className="font-semibold text-emerald-700 dark:text-emerald-300">Model Answer</p>
                      <p className="mt-1 text-slate-900 dark:text-slate-100 whitespace-pre-wrap">
                        {g?.correctAnswer || q.expectedKeyPoints}
                      </p>
                    </div>
                  </div>
                  {g?.explanation && (
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        Marking Scheme:{' '}
                      </span>
                      {g.explanation}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};
