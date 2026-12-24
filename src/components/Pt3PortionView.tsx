import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  FileCheck2,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AppState,
  Chapter,
  Pt3AiPlan,
  Pt3PortionState,
  Pt3SubjectPortion,
  Pt3SubjectStatus,
  Subject,
} from '../types';
import {
  addDaysISO,
  computePt3SnapshotKey,
  diffDaysISO,
  formatDisplayDate,
  getPt4CompletionDeadlineISO,
  getTodayISO,
} from '../utils/scheduler';
import { formatQuestionSplitShort } from '../utils/blueprintEngine';
import { findChapterPyqHotspot } from '../data/pyqHotspots';
import { apiParsePt3Portion, apiReschedulePt3 } from '../utils/api';

interface Pt3PortionViewProps {
  state: AppState;
  onUpdatePt3Portion: (next: Pt3PortionState) => void;
  onUpdatePt3ExamDate: (nextDate: string) => void;
  onApplyPt3AiSchedule: (
    updates: Array<{ chapterId: string; scheduledDate: string }>,
    aiPlan: Pt3AiPlan
  ) => void;
  onToggleChapterComplete: (subjectId: string, chapterId: string) => void;
  onMoveToToday?: (subjectId: string, chapterId: string) => void;
  onOpenLecture: (subject: Subject, chapter: Chapter) => void;
  onOpenDpp: (subject: Subject, chapter: Chapter) => void;
  onToast: (type: 'success' | 'error' | 'info' | 'warning', title: string, detail?: string) => void;
}

const STATUS_LABELS: Record<Pt3SubjectStatus, string> = {
  confirmed: 'Confirmed',
  partial: 'Partial (More Coming)',
  tbd: 'Not Announced (TBD)',
};

const DAILY_PACE_OPTIONS = [1, 2, 3, 4];

function buildDefaultSubjectPortion(subjectId: string): Pt3SubjectPortion {
  return {
    subjectId,
    status: 'tbd',
    examDate: '',
    chapterIds: [],
    customTopics: [],
    notes: '',
  };
}

export const Pt3PortionView: React.FC<Pt3PortionViewProps> = ({
  state,
  onUpdatePt3Portion,
  onUpdatePt3ExamDate,
  onApplyPt3AiSchedule,
  onToggleChapterComplete,
  onMoveToToday,
  onOpenLecture,
  onOpenDpp,
  onToast,
}) => {
  const todayISO = getTodayISO();
  const [activeSubjectId, setActiveSubjectId] = useState<string>(
    () => state.subjects[0]?.id || ''
  );
  const [customTopicDraft, setCustomTopicDraft] = useState('');
  const [chapterSearch, setChapterSearch] = useState('');

  // Quick-paste AI smart fill drawer
  const [pasteDrawerOpen, setPasteDrawerOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [parsingPaste, setParsingPaste] = useState(false);

  // AI Rescheduler state
  const [rescheduling, setRescheduling] = useState(false);
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);

  useEffect(() => {
    if (
      state.subjects.length > 0 &&
      !state.subjects.some((s) => s.id === activeSubjectId)
    ) {
      setActiveSubjectId(state.subjects[0].id);
    }
  }, [state.subjects, activeSubjectId]);

  const pt3Portion: Pt3PortionState = useMemo(() => {
    const existing = state.pt3Portion;
    const bySubject: Record<string, Pt3SubjectPortion> = {};
    state.subjects.forEach((s) => {
      const saved = existing?.bySubject?.[s.id];
      const validIds = new Set(s.chapters.map((c) => c.id));
      bySubject[s.id] = saved
        ? {
            ...saved,
            subjectId: s.id,
            chapterIds: (saved.chapterIds || []).filter((id) => validIds.has(id)),
            customTopics: Array.isArray(saved.customTopics) ? saved.customTopics : [],
          }
        : buildDefaultSubjectPortion(s.id);
    });
    return {
      dailyTargetChapters: existing?.dailyTargetChapters || 2,
      bySubject,
      lastUpdatedAt: existing?.lastUpdatedAt || new Date().toISOString(),
      aiPlan: existing?.aiPlan ?? null,
    };
  }, [state.pt3Portion, state.subjects]);

  const activeSubject =
    state.subjects.find((s) => s.id === activeSubjectId) || state.subjects[0] || null;
  const activeEntry: Pt3SubjectPortion | null = activeSubject
    ? pt3Portion.bySubject[activeSubject.id] || buildDefaultSubjectPortion(activeSubject.id)
    : null;

  // Lookup maps for quick task actions
  const subjectById = useMemo(
    () => new Map(state.subjects.map((s) => [s.id, s])),
    [state.subjects]
  );
  const chapterLookup = useMemo(() => {
    const map = new Map<string, { subject: Subject; chapter: Chapter }>();
    state.subjects.forEach((s) =>
      s.chapters.forEach((c) => map.set(c.id, { subject: s, chapter: c }))
    );
    return map;
  }, [state.subjects]);

  // Aggregate PT-4 metrics
  const metrics = useMemo(() => {
    let totalChapters = 0;
    let completedChapters = 0;
    let customTopicsCount = 0;
    let confirmedSubjects = 0;
    let partialSubjects = 0;
    let tbdSubjects = 0;
    let totalMarks = 0;

    state.subjects.forEach((s) => {
      const entry = pt3Portion.bySubject[s.id];
      if (!entry) {
        tbdSubjects++;
        return;
      }
      if (entry.status === 'confirmed') confirmedSubjects++;
      else if (entry.status === 'partial') partialSubjects++;
      else tbdSubjects++;

      customTopicsCount += entry.customTopics.length;
      const selectedSet = new Set(entry.chapterIds);
      s.chapters.forEach((c) => {
        if (!selectedSet.has(c.id)) return;
        totalChapters++;
        totalMarks += Number(c.marksWeightage) || 0;
        if (c.status === 'Completed') completedChapters++;
      });
    });

    const daysLeft = Math.max(0, diffDaysISO(todayISO, state.pt3ExamDate));
    const remainingChapters = Math.max(0, totalChapters - completedChapters);

    return {
      totalChapters,
      completedChapters,
      remainingChapters,
      customTopicsCount,
      confirmedSubjects,
      partialSubjects,
      tbdSubjects,
      totalMarks,
      daysLeft,
    };
  }, [state.subjects, pt3Portion.bySubject, todayISO, state.pt3ExamDate]);

  const currentSnapshotKey = useMemo(
    () => computePt3SnapshotKey(pt3Portion, state.pt3ExamDate, state.subjects),
    [pt3Portion, state.pt3ExamDate, state.subjects]
  );
  const isPlanStale = Boolean(
    pt3Portion.aiPlan && pt3Portion.aiPlan.snapshotKey !== currentSnapshotKey
  );

  // Helpers to update a single subject's PT-4 portion immediately (autosaved)
  const updateSubjectPortion = (
    subjectId: string,
    updater: (prev: Pt3SubjectPortion) => Pt3SubjectPortion
  ) => {
    const prevEntry =
      pt3Portion.bySubject[subjectId] || buildDefaultSubjectPortion(subjectId);
    const nextEntry = updater(prevEntry);
    onUpdatePt3Portion({
      ...pt3Portion,
      bySubject: {
        ...pt3Portion.bySubject,
        [subjectId]: nextEntry,
      },
      lastUpdatedAt: new Date().toISOString(),
    });
  };

  const handleToggleChapterInPt3 = (subjectId: string, chapterId: string) => {
    updateSubjectPortion(subjectId, (prev) => {
      const exists = prev.chapterIds.includes(chapterId);
      const nextIds = exists
        ? prev.chapterIds.filter((id) => id !== chapterId)
        : [...prev.chapterIds, chapterId];
      // Automatically promote 'tbd' -> 'partial' when user ticks their first chapter
      let nextStatus = prev.status;
      if (!exists && prev.status === 'tbd') {
        nextStatus = 'partial';
      } else if (nextIds.length === 0 && prev.customTopics.length === 0 && prev.status === 'partial') {
        nextStatus = 'tbd';
      }
      return {
        ...prev,
        status: nextStatus,
        chapterIds: nextIds,
      };
    });
  };

  const handleAddCustomTopic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSubject) return;
    const topic = customTopicDraft.trim();
    if (!topic) return;

    updateSubjectPortion(activeSubject.id, (prev) => {
      if (prev.customTopics.some((t) => t.toLowerCase() === topic.toLowerCase())) {
        return prev;
      }
      return {
        ...prev,
        status: prev.status === 'tbd' ? 'partial' : prev.status,
        customTopics: [...prev.customTopics, topic],
      };
    });
    setCustomTopicDraft('');
  };

  const handleRemoveCustomTopic = (subjectId: string, topicIndex: number) => {
    updateSubjectPortion(subjectId, (prev) => ({
      ...prev,
      customTopics: prev.customTopics.filter((_, idx) => idx !== topicIndex),
    }));
  };

  const handleSelectPendingTerm2ForActive = () => {
    if (!activeSubject) return;
    const freshIds = activeSubject.chapters
      .filter((c) => c.status !== 'Needs Revision')
      .slice(0, 4)
      .map((c) => c.id);
    if (freshIds.length === 0) return;

    updateSubjectPortion(activeSubject.id, (prev) => ({
      ...prev,
      status: prev.status === 'tbd' ? 'partial' : prev.status,
      chapterIds: Array.from(new Set([...prev.chapterIds, ...freshIds])),
    }));
    onToast(
      'info',
      `Added ${freshIds.length} chapters to ${activeSubject.name} PT-4`,
      'You can tick or untick individual chapters anytime.'
    );
  };

  const handleClearActiveSubject = () => {
    if (!activeSubject) return;
    updateSubjectPortion(activeSubject.id, (prev) => ({
      ...prev,
      status: 'tbd',
      chapterIds: [],
      customTopics: [],
      notes: '',
      examDate: '',
    }));
  };

  // Smart-parse pasted WhatsApp/partial PT-4 note with Gemini
  const handleSmartParsePaste = async () => {
    if (!pasteText.trim()) return;
    setParsingPaste(true);
    try {
      const refYear = Number((state.pt3ExamDate || todayISO).slice(0, 4)) || new Date().getFullYear();
      const res = await apiParsePt3Portion({
        rawText: pasteText.trim(),
        allSubjects: state.subjects.map((s) => ({
          id: s.id,
          name: s.name,
          chapters: s.chapters.map((c) => ({ id: c.id, title: c.title })),
        })),
        referenceYear: refYear,
      });

      const nextBySubject = { ...pt3Portion.bySubject };
      let matchedTotal = 0;

      res.subjects.forEach((parsedSub) => {
        const prev = nextBySubject[parsedSub.subjectId] || buildDefaultSubjectPortion(parsedSub.subjectId);
        const mergedChapters = Array.from(new Set([...prev.chapterIds, ...parsedSub.chapterIds]));
        const mergedTopics = Array.from(new Set([...prev.customTopics, ...parsedSub.customTopics]));
        matchedTotal += parsedSub.chapterIds.length + parsedSub.customTopics.length;
        nextBySubject[parsedSub.subjectId] = {
          subjectId: parsedSub.subjectId,
          status: parsedSub.status,
          examDate: parsedSub.examDate || prev.examDate || '',
          chapterIds: mergedChapters,
          customTopics: mergedTopics,
          notes: parsedSub.notes || prev.notes || '',
        };
      });

      onUpdatePt3Portion({
        ...pt3Portion,
        bySubject: nextBySubject,
        lastUpdatedAt: new Date().toISOString(),
      });

      setPasteText('');
      setPasteDrawerOpen(false);
      onToast(
        'success',
        `Smart-Matched ${matchedTotal} PT-4 Items`,
        res.summary || 'Review or edit any subject below, then click AI Reschedule.'
      );
    } catch (err) {
      onToast(
        'error',
        'Could Not Parse PT-4 Note',
        err instanceof Error ? err.message : 'Please try again or tick chapters manually.'
      );
    } finally {
      setParsingPaste(false);
    }
  };

  // Run Gemini AI Rescheduler + Study Plan
  const handleRunAiReschedule = async () => {
    if (metrics.totalChapters === 0 && metrics.customTopicsCount === 0) {
      onToast(
        'warning',
        'Add Your PT-4 Portion First',
        'Tick at least one chapter (or add a topic) for any subject you know so far, then run AI Reschedule.'
      );
      return;
    }

    setRescheduling(true);
    setRescheduleError(null);

    try {
      const selectedChapterIds = new Set<string>();
      const pt3SubjectsPayload = state.subjects.map((s) => {
        const entry = pt3Portion.bySubject[s.id] || buildDefaultSubjectPortion(s.id);
        const chosenSet = new Set(entry.chapterIds);
        entry.chapterIds.forEach((id) => selectedChapterIds.add(id));

        return {
          subjectId: s.id,
          subjectName: s.name,
          tier: s.tier,
          status: entry.status,
          examDate: entry.examDate || undefined,
          notes: entry.notes || undefined,
          customTopics: entry.customTopics,
          chapters: s.chapters
            .filter((c) => chosenSet.has(c.id))
            .map((c) => {
              const hotspot = findChapterPyqHotspot(state.pyqHotspotsData, c, s);
              return {
                id: c.id,
                title: c.title,
                status: c.status,
                marksWeightage: c.marksWeightage,
                priorityTier: c.blueprintAnalysis?.priorityTier,
                questionSplitSummary: c.blueprintAnalysis
                  ? formatQuestionSplitShort(c.blueprintAnalysis.questionSplit)
                  : undefined,
                isPyqHotspot: Boolean(hotspot),
              };
            }),
        };
      });

      const otherPendingChapters = state.subjects.flatMap((s) =>
        s.chapters
          .filter((c) => !selectedChapterIds.has(c.id) && c.status !== 'Completed')
          .map((c) => ({
            id: c.id,
            subjectId: s.id,
            subjectName: s.name,
            tier: s.tier,
            title: c.title,
            marksWeightage: c.marksWeightage,
            status: c.status,
          }))
      );

      const res = await apiReschedulePt3({
        todayISO,
        pt3ExamTitle: state.pt3ExamTitle || 'PT-4 Examination',
        pt3ExamDate: state.pt3ExamDate,
        fullSyllabusGoalDate: state.examDate,
        dailyTargetChapters: pt3Portion.dailyTargetChapters,
        pt3Subjects: pt3SubjectsPayload,
        otherPendingChapters,
      });

      const nextPlan: Pt3AiPlan = {
        generatedAt: new Date().toISOString(),
        snapshotKey: currentSnapshotKey,
        readinessHeadline: res.readinessHeadline,
        strategySummary: res.strategySummary,
        rescheduledChapterCount: res.chapterScheduleUpdates.length,
        dailyPlan: res.dailyPlan || [],
        subjectTips: res.subjectTips || [],
        unannouncedSubjectsAdvice: res.unannouncedSubjectsAdvice || '',
      };

      onApplyPt3AiSchedule(res.chapterScheduleUpdates, nextPlan);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to reschedule PT-4 portion with Gemini AI.';
      setRescheduleError(msg);
      onToast('error', 'AI Reschedule Failed', msg);
    } finally {
      setRescheduling(false);
    }
  };

  const filteredActiveChapters = useMemo(() => {
    if (!activeSubject) return [];
    const q = chapterSearch.trim().toLowerCase();
    if (!q) return activeSubject.chapters;
    return activeSubject.chapters.filter((c) => c.title.toLowerCase().includes(q));
  }, [activeSubject, chapterSearch]);

  return (
    <div className="space-y-6">
      {/* Top Hero Header & Primary Action */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-cyan-600 dark:text-cyan-400">
                {state.pt3ExamTitle || 'PT-4 Examination'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {metrics.daysLeft} {metrics.daysLeft === 1 ? 'Day' : 'Days'} Left ({formatDisplayDate(state.pt3ExamDate)})
              </span>
              {(() => {
                const cutoff = getPt4CompletionDeadlineISO(state.pt3ExamDate, todayISO);
                if (!cutoff || cutoff >= state.pt3ExamDate) return null;
                const revStart = addDaysISO(cutoff, 1);
                const revEnd = addDaysISO(state.pt3ExamDate, -1);
                return (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-emerald-600 dark:text-emerald-400">
                      Finish by {formatDisplayDate(cutoff)} (Revision Buffer:{' '}
                      {revStart === revEnd
                        ? formatDisplayDate(revStart)
                        : `${formatDisplayDate(revStart)} – ${formatDisplayDate(revEnd)}`}
                      )
                    </span>
                  </>
                );
              })()}
              <span aria-hidden="true">·</span>
              <span>Editable Anytime</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]">
              PT-4 Portion Manager &amp; AI Rescheduler
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Enter whatever PT-4 chapters you know right now—even if only 1–2 subjects are announced. Edit anytime later and let Gemini AI reschedule your daily classes, revision buffers, and exam strategy automatically.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setPasteDrawerOpen((v) => !v)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <ClipboardPaste className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
              Paste Partial Note (AI Match)
              {pasteDrawerOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              disabled={rescheduling}
              onClick={() => void handleRunAiReschedule()}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              {rescheduling ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  AI Rescheduling PT-4...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  {pt3Portion.aiPlan ? 'Re-Run AI Reschedule & Plan' : 'AI Reschedule & Build PT-4 Plan'}
                </>
              )}
            </button>
          </div>
        </div>

        {/* Inline Controls & Live Portion KPI Strip (Hairline divided, zero nested cards) */}
        <div className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-200 dark:border-slate-800 pt-5 sm:grid-cols-2 lg:grid-cols-4">
          {/* Control 1: PT-4 Exam Start Date */}
          <div className="space-y-1">
            <label
              htmlFor="pt3-start-date"
              className="block text-xs font-medium text-slate-500 dark:text-slate-400"
            >
              PT-4 Start Date
            </label>
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
              <input
                id="pt3-start-date"
                type="date"
                value={state.pt3ExamDate}
                onChange={(e) => {
                  if (e.target.value) onUpdatePt3ExamDate(e.target.value);
                }}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 font-mono tabular-nums text-xs font-semibold text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Control 2: Daily Target Pace */}
          <div className="space-y-1">
            <span className="block text-xs font-medium text-slate-500 dark:text-slate-400">
              Daily Study Pace (Chapters/Day)
            </span>
            <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-1">
              {DAILY_PACE_OPTIONS.map((n) => {
                const active = pt3Portion.dailyTargetChapters === n;
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() =>
                      onUpdatePt3Portion({
                        ...pt3Portion,
                        dailyTargetChapters: n,
                        lastUpdatedAt: new Date().toISOString(),
                      })
                    }
                    className={`rounded-md px-2.5 py-1 font-mono tabular-nums text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {n}/day
                  </button>
                );
              })}
            </div>
          </div>

          {/* Metric 3: PT-4 Chapters Readiness */}
          <div className="space-y-1">
            <span className="block text-xs font-medium text-slate-500 dark:text-slate-400">
              Entered PT-4 Chapters
            </span>
            <p className="font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-slate-50">
              {metrics.completedChapters}/{metrics.totalChapters}{' '}
              <span className="font-sans text-xs font-medium text-slate-500 dark:text-slate-400">
                Done · {metrics.remainingChapters} left
                {metrics.customTopicsCount > 0 ? ` · +${metrics.customTopicsCount} topics` : ''}
              </span>
            </p>
          </div>

          {/* Metric 4: Subject Portion Info Coverage */}
          <div className="space-y-1">
            <span className="block text-xs font-medium text-slate-500 dark:text-slate-400">
              Subjects Info Status
            </span>
            <p className="font-mono tabular-nums text-xs font-semibold text-slate-700 dark:text-slate-300 pt-1">
              <span className="text-emerald-600 dark:text-emerald-400">
                {metrics.confirmedSubjects} Confirmed
              </span>
              <span className="mx-1.5 text-slate-400" aria-hidden="true">·</span>
              <span className="text-amber-600 dark:text-amber-400">
                {metrics.partialSubjects} Partial
              </span>
              <span className="mx-1.5 text-slate-400" aria-hidden="true">·</span>
              <span className="text-slate-500 dark:text-slate-400">
                {metrics.tbdSubjects} TBD
              </span>
            </p>
          </div>
        </div>

        {/* Collapsible Smart-Paste Drawer */}
        {pasteDrawerOpen && (
          <div className="mt-5 border-t border-slate-200 dark:border-slate-800 pt-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Paste Whatever PT-4 Info You Have Right Now
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Paste a WhatsApp notice or rough note (e.g. &quot;Maths: Ch 8, 9, 10; Science: Light &amp; Respiration (19 Jan); Hindi: Ch 12 + Grammar Tenses; SST abhi nahi bataya&quot;). Gemini will match chapters and merge without wiping your existing edits.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPasteDrawerOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close paste panel"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <textarea
              rows={3}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder="Example: Maths Ch 8, 9, 10 (exam 18 Jan). Science: Light, Electric Current. English: Ch 6 + Active Passive Voice. SST & Sanskrit not announced yet."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={parsingPaste || !pasteText.trim()}
                onClick={() => void handleSmartParsePaste()}
                className="inline-flex items-center gap-2 rounded-lg bg-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-500 disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                {parsingPaste ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Matching Chapters...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    Smart Match into PT-4 Portion
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Main Split Workspace: Left 7 Cols = Editable PT-4 Portion Builder | Right 5 Cols = AI Rescheduled Plan */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* LEFT 7 COLS: Subject-wise Editable PT-4 Portion Builder */}
        <div className="space-y-6 lg:col-span-7">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
            {/* Subject Selector Bar */}
            <div className="border-b border-slate-200 dark:border-slate-800 px-5 pt-4 pb-3">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  1. Select PT-4 Chapters by Subject
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Auto-saved · Edit anytime
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {state.subjects.map((sub) => {
                  const entry = pt3Portion.bySubject[sub.id];
                  const count = (entry?.chapterIds.length || 0) + (entry?.customTopics.length || 0);
                  const active = activeSubject?.id === sub.id;
                  const statusShort =
                    entry?.status === 'confirmed'
                      ? 'Confirmed'
                      : entry?.status === 'partial'
                        ? 'Partial'
                        : 'TBD';
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => {
                        setActiveSubjectId(sub.id);
                        setChapterSearch('');
                      }}
                      className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: sub.color }}
                        aria-hidden="true"
                      />
                      <span>{sub.name}</span>
                      <span
                        className={`font-mono tabular-nums text-[11px] ${
                          active ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {count > 0 ? count : statusShort}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Subject Editor */}
            {activeSubject && activeEntry && (
              <div className="p-5 space-y-5">
                {/* Portion Status + Subject Exam Date + Teacher Note */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                  <div className="sm:col-span-7 space-y-1.5">
                    <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                      {activeSubject.name} Portion Status
                    </span>
                    <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-1">
                      {(['confirmed', 'partial', 'tbd'] as Pt3SubjectStatus[]).map((st) => {
                        const isSelected = activeEntry.status === st;
                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={() =>
                              updateSubjectPortion(activeSubject.id, (prev) => ({
                                ...prev,
                                status: st,
                              }))
                            }
                            className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                              isSelected
                                ? st === 'confirmed'
                                  ? 'bg-emerald-600 text-white'
                                  : st === 'partial'
                                    ? 'bg-amber-600 text-white'
                                    : 'bg-slate-700 text-white dark:bg-slate-700'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                            }`}
                          >
                            {STATUS_LABELS[st]}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="sm:col-span-5 space-y-1.5">
                    <label
                      htmlFor="subject-pt3-date"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                    >
                      {activeSubject.name} Exam Date (Optional)
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        id="subject-pt3-date"
                        type="date"
                        value={activeEntry.examDate || ''}
                        onChange={(e) =>
                          updateSubjectPortion(activeSubject.id, (prev) => ({
                            ...prev,
                            examDate: e.target.value,
                          }))
                        }
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 font-mono tabular-nums text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                      />
                      {activeEntry.examDate && (
                        <button
                          type="button"
                          onClick={() =>
                            updateSubjectPortion(activeSubject.id, (prev) => ({
                              ...prev,
                              examDate: '',
                            }))
                          }
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="Clear subject exam date"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Optional note */}
                <div className="space-y-1">
                  <label
                    htmlFor="subject-pt3-note"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                  >
                    Quick Note / Uncertainty (Optional)
                  </label>
                  <input
                    id="subject-pt3-note"
                    type="text"
                    value={activeEntry.notes || ''}
                    onChange={(e) =>
                      updateSubjectPortion(activeSubject.id, (prev) => ({
                        ...prev,
                        notes: e.target.value,
                      }))
                    }
                    placeholder={`e.g. Teacher confirmed these ${activeSubject.name} chapters, might add 1 more next week`}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                {/* Chapter Checklist Header & Filter */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      Tick Chapters Included in PT-4 ({activeEntry.chapterIds.length} of{' '}
                      {activeSubject.chapters.length} selected)
                    </span>
                    <div className="flex items-center gap-3 text-xs">
                      <button
                        type="button"
                        onClick={handleSelectPendingTerm2ForActive}
                        className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        Quick-Pick First 4 Term-2
                      </button>
                      {(activeEntry.chapterIds.length > 0 || activeEntry.customTopics.length > 0) && (
                        <button
                          type="button"
                          onClick={handleClearActiveSubject}
                          className="font-medium text-rose-600 dark:text-rose-400 hover:underline"
                        >
                          Clear Subject
                        </button>
                      )}
                    </div>
                  </div>

                  {activeSubject.chapters.length > 6 && (
                    <input
                      type="text"
                      value={chapterSearch}
                      onChange={(e) => setChapterSearch(e.target.value)}
                      placeholder={`Filter ${activeSubject.name} chapters...`}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                    />
                  )}

                  {/* Hairline-divided Chapter Selection List */}
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                    {filteredActiveChapters.length === 0 ? (
                      <p className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                        No chapters match your search.
                      </p>
                    ) : (
                      filteredActiveChapters.map((ch) => {
                        const selected = activeEntry.chapterIds.includes(ch.id);
                        const isDone = ch.status === 'Completed';
                        const hotspot = findChapterPyqHotspot(
                          state.pyqHotspotsData,
                          ch,
                          activeSubject
                        );
                        return (
                          <div
                            key={ch.id}
                            className={`flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors ${
                              selected
                                ? 'bg-indigo-500/8 dark:bg-indigo-500/12'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-900/50'
                            }`}
                          >
                            <label className="flex items-start gap-3 min-w-0 flex-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={selected}
                                onChange={() =>
                                  handleToggleChapterInPt3(activeSubject.id, ch.id)
                                }
                                className="mt-0.5 h-4 w-4 rounded accent-indigo-600 shrink-0 cursor-pointer"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                  {ch.title}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                                  <span
                                    className={
                                      isDone
                                        ? 'font-sans font-semibold text-emerald-600 dark:text-emerald-400'
                                        : ch.status === 'Needs Revision'
                                          ? 'font-sans font-semibold text-violet-600 dark:text-violet-400'
                                          : ch.status === 'Backlog'
                                            ? 'font-sans font-semibold text-rose-600 dark:text-rose-400'
                                            : 'font-sans text-slate-600 dark:text-slate-400'
                                    }
                                  >
                                    {ch.status}
                                  </span>
                                  {' · '}
                                  {ch.marksWeightage}M
                                  {ch.blueprintAnalysis
                                    ? ` · ${ch.blueprintAnalysis.priorityTier}`
                                    : ''}
                                  {hotspot ? ' · PYQ Hotspot' : ''}
                                  {ch.scheduledDate
                                    ? ` · Scheduled ${formatDisplayDate(ch.scheduledDate)}`
                                    : ''}
                                </p>
                              </div>
                            </label>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {onMoveToToday && !isDone && (
                                <button
                                  type="button"
                                  disabled={ch.scheduledDate === todayISO}
                                  onClick={() => onMoveToToday(activeSubject.id, ch.id)}
                                  title={
                                    ch.scheduledDate === todayISO
                                      ? "Already in Today's Agenda"
                                      : "Pull into Today's Agenda right now"
                                  }
                                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                                    ch.scheduledDate === todayISO
                                      ? 'border-cyan-500/35 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 cursor-default'
                                      : 'border-cyan-500/35 bg-cyan-500/8 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20'
                                  }`}
                                >
                                  <CalendarPlus className="h-3 w-3" />
                                  {ch.scheduledDate === todayISO ? 'Today ✓' : 'Move to Today'}
                                </button>
                              )}
                              {selected && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => onOpenLecture(activeSubject, ch)}
                                    className="rounded-md px-2 py-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10 whitespace-nowrap"
                                  >
                                    Study
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onOpenDpp(activeSubject, ch)}
                                    className="rounded-md px-2 py-1 text-[11px] font-semibold text-cyan-700 dark:text-cyan-400 hover:bg-cyan-500/10 whitespace-nowrap"
                                  >
                                    DPP
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Custom / Extra Unlisted Topics (e.g. Grammar, Map Work, Writing Skills) */}
                <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-2.5">
                  <span className="block text-xs font-bold text-slate-900 dark:text-slate-100">
                    Extra / Unlisted PT-4 Topics (Grammar, Diagrams, Map Work, etc.)
                  </span>
                  <form onSubmit={handleAddCustomTopic} className="flex gap-2">
                    <input
                      type="text"
                      value={customTopicDraft}
                      onChange={(e) => setCustomTopicDraft(e.target.value)}
                      placeholder={`Add extra ${activeSubject.name} topic for PT-4...`}
                      className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!customTopicDraft.trim()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 px-3.5 py-2 text-xs font-semibold text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-40 whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Topic
                    </button>
                  </form>

                  {activeEntry.customTopics.length > 0 && (
                    <ul className="divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800">
                      {activeEntry.customTopics.map((topic, idx) => (
                        <li
                          key={`${topic}-${idx}`}
                          className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-slate-800 dark:text-slate-200"
                        >
                          <span>{topic}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveCustomTopic(activeSubject.id, idx)}
                            className="text-slate-400 hover:text-rose-500 p-0.5"
                            aria-label={`Remove ${topic}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* All-Subjects PT-4 Portion Overview Table */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                All-Subjects PT-4 Portion Summary
              </h2>
              <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                {metrics.totalChapters} Chapters · {metrics.totalMarks}M Blueprint Weight
              </span>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {state.subjects.map((sub) => {
                const entry = pt3Portion.bySubject[sub.id] || buildDefaultSubjectPortion(sub.id);
                const selectedChapters = sub.chapters.filter((c) =>
                  entry.chapterIds.includes(c.id)
                );
                const doneCount = selectedChapters.filter((c) => c.status === 'Completed').length;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setActiveSubjectId(sub.id)}
                    className={`flex w-full items-start justify-between gap-4 px-5 py-3.5 text-left transition-colors ${
                      activeSubject?.id === sub.id
                        ? 'bg-indigo-500/6 dark:bg-indigo-500/10'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-900/40'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className="h-2.5 w-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: sub.color }}
                          aria-hidden="true"
                        />
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {sub.name}
                        </span>
                        <span className="text-slate-400" aria-hidden="true">·</span>
                        <span
                          className={`font-semibold ${
                            entry.status === 'confirmed'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : entry.status === 'partial'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {STATUS_LABELS[entry.status]}
                        </span>
                        {entry.examDate && (
                          <>
                            <span className="text-slate-400" aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums text-cyan-700 dark:text-cyan-400">
                              Exam {formatDisplayDate(entry.examDate)}
                            </span>
                          </>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                        {selectedChapters.length === 0 && entry.customTopics.length === 0
                          ? entry.notes || 'No chapters added yet — click to add whenever announced.'
                          : [
                              ...selectedChapters.map((c) => c.title),
                              ...entry.customTopics.map((t) => `[Topic] ${t}`),
                            ].join(' · ')}
                      </p>
                    </div>
                    <span className="font-mono tabular-nums text-xs font-semibold text-slate-600 dark:text-slate-300 shrink-0 whitespace-nowrap">
                      {selectedChapters.length > 0
                        ? `${doneCount}/${selectedChapters.length} Done`
                        : 'Edit'}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* RIGHT 5 COLS: AI Rescheduled PT-4 Action Plan & Strategy */}
        <div className="space-y-5 lg:col-span-5">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  2. AI Rescheduled PT-4 Plan
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Automatically updates Today&apos;s Class, Dashboard &amp; Study Schedule.
                </p>
              </div>
              {pt3Portion.aiPlan && (
                <button
                  type="button"
                  disabled={rescheduling}
                  onClick={() => void handleRunAiReschedule()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${rescheduling ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              )}
            </div>

            {isPlanStale && (
              <div className="flex items-center justify-between gap-3 border-b border-amber-500/30 bg-amber-500/10 px-5 py-3 text-xs text-amber-800 dark:text-amber-300">
                <span>
                  You updated your PT-4 portion — click Re-Run so AI updates the timetable.
                </span>
                <button
                  type="button"
                  disabled={rescheduling}
                  onClick={() => void handleRunAiReschedule()}
                  className="font-bold underline whitespace-nowrap"
                >
                  Re-Schedule Now
                </button>
              </div>
            )}

            {rescheduleError && (
              <div className="m-5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{rescheduleError}</span>
              </div>
            )}

            {!pt3Portion.aiPlan ? (
              <div className="p-6 text-center space-y-4">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div className="space-y-1.5">
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Ready When You Are
                  </p>
                  <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    Tick whatever PT-4 chapters you currently know on the left (even partial info works), then click <strong>AI Reschedule &amp; Build PT-4 Plan</strong>. Gemini will move PT-4 chapters ahead of your PT-4 date, keep buffer days for TBD subjects, and shift non-PT-4 chapters neatly after PT-4.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={rescheduling || (metrics.totalChapters === 0 && metrics.customTopicsCount === 0)}
                  onClick={() => void handleRunAiReschedule()}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 transition-colors"
                >
                  {rescheduling ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Building Your PT-4 Plan...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      AI Reschedule &amp; Build PT-4 Plan
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {/* Summary Block */}
                <div className="p-5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    <span className="font-sans font-semibold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Schedule Synced ({pt3Portion.aiPlan.rescheduledChapterCount} chapters updated)
                    </span>
                    <span>
                      {new Date(pt3Portion.aiPlan.generatedAt).toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                    {pt3Portion.aiPlan.readinessHeadline}
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {pt3Portion.aiPlan.strategySummary}
                  </p>
                </div>

                {/* Day-by-Day Actionable Timeline */}
                <div className="max-h-[480px] overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
                  {pt3Portion.aiPlan.dailyPlan.map((day, dIdx) => (
                    <div key={`${day.date}-${dIdx}`} className="p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                          {day.dayLabel || formatDisplayDate(day.date)}
                        </p>
                        <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 truncate max-w-[60%]">
                          {day.focusTitle}
                        </span>
                      </div>

                      <div className="space-y-2">
                        {day.tasks.map((task, tIdx) => {
                          const linked = task.chapterId
                            ? chapterLookup.get(task.chapterId)
                            : undefined;
                          const isDone = linked?.chapter.status === 'Completed';
                          const subObj = linked?.subject || subjectById.get(task.subjectId);

                          return (
                            <div
                              key={`${day.date}-${tIdx}`}
                              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 px-3 py-2.5 space-y-1.5"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                                    {subObj && (
                                      <span
                                        className="h-2 w-2 rounded-xs shrink-0"
                                        style={{ backgroundColor: subObj.color }}
                                        aria-hidden="true"
                                      />
                                    )}
                                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                                      {task.subjectName}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span
                                      className={
                                        task.taskType.includes('Revision')
                                          ? 'font-semibold text-violet-600 dark:text-violet-400'
                                          : task.taskType.includes('DPP') || task.taskType.includes('PYQ')
                                            ? 'font-semibold text-cyan-600 dark:text-cyan-400'
                                            : 'font-semibold text-indigo-600 dark:text-indigo-400'
                                      }
                                    >
                                      {task.taskType}
                                    </span>
                                  </div>
                                  <p
                                    className={`text-xs font-semibold ${
                                      isDone
                                        ? 'line-through text-slate-400 dark:text-slate-500'
                                        : 'text-slate-900 dark:text-slate-100'
                                    }`}
                                  >
                                    {task.chapterTitle}
                                  </p>
                                </div>

                                {linked && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onToggleChapterComplete(linked.subject.id, linked.chapter.id)
                                    }
                                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors ${
                                      isDone
                                        ? 'border-emerald-500 bg-emerald-500 text-white'
                                        : 'border-slate-300 dark:border-slate-700 text-transparent hover:border-indigo-500'
                                    }`}
                                    title={isDone ? 'Mark Pending' : 'Mark Completed'}
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>

                              <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                                {task.reason}
                              </p>

                              {linked && (
                                <div className="flex items-center gap-3 pt-0.5 text-[11px]">
                                  <button
                                    type="button"
                                    onClick={() => onOpenLecture(linked.subject, linked.chapter)}
                                    className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                                  >
                                    <Play className="h-3 w-3" />
                                    Lecture Room
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onOpenDpp(linked.subject, linked.chapter)}
                                    className="inline-flex items-center gap-1 font-semibold text-cyan-700 dark:text-cyan-400 hover:underline"
                                  >
                                    <FileCheck2 className="h-3 w-3" />
                                    Blueprint DPP
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Subject-wise Strategy & TBD Advice */}
                {(pt3Portion.aiPlan.subjectTips.length > 0 ||
                  pt3Portion.aiPlan.unannouncedSubjectsAdvice) && (
                  <div className="p-5 space-y-3.5 bg-slate-50/50 dark:bg-slate-900/30">
                    {pt3Portion.aiPlan.subjectTips.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                          Subject-Wise PT-4 Focus
                        </p>
                        <div className="space-y-2">
                          {pt3Portion.aiPlan.subjectTips.map((tip, idx) => (
                            <div key={idx} className="text-xs space-y-0.5">
                              <p className="font-semibold text-slate-800 dark:text-slate-200">
                                {tip.subjectName}{' '}
                                <span className="font-normal text-slate-500 dark:text-slate-400">
                                  · {tip.statusNote}
                                </span>
                              </p>
                              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                                {tip.priorityTip}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {pt3Portion.aiPlan.unannouncedSubjectsAdvice && (
                      <div className="border-t border-slate-200 dark:border-slate-800 pt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          Unannounced / Partial Subjects Plan:{' '}
                        </span>
                        {pt3Portion.aiPlan.unannouncedSubjectsAdvice}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
