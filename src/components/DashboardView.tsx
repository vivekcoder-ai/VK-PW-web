import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Calendar,
  CalendarX2,
  Check,
  CheckCheck,
  CheckCircle2,
  ClipboardList,
  FileCheck2,
  History,
  ListChecks,
  Loader2,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Target,
  Zap,
} from 'lucide-react';
import type { AppState, Chapter, ChapterStatus, NavTab, Subject } from '../types';
import {
  analyzeSyllabusStatus,
  computeAnalysisSnapshotKey,
  formatDisplayDate,
  getAllPt3ChapterIds,
  getTodayISO,
  getTierInfo,
  isMajorPercentageSubject,
  sortAgendaWithPt4Priority,
} from '../utils/scheduler';
import { ChapterCheckbox } from './ChapterCheckbox';
import { AiStrategyPanel } from './AiStrategyPanel';
import type { BulkManagerPreset } from './BulkChecklistModal';

interface DashboardViewProps {
  state: AppState;
  aiAnalysisLoading: boolean;
  aiAnalysisError: string | null;
  onRunAiAnalysis: () => void;
  onNavigate: (tab: NavTab) => void;
  onOpenLecture: (subject: Subject, chapter: Chapter) => void;
  onOpenDpp: (subject: Subject, chapter: Chapter) => void;
  onToggleChapterComplete: (subjectId: string, chapterId: string) => void;
  onToggleNeedsRevision: (subjectId: string, chapterId: string) => void;
  onRemoveFromToday?: (subjectId: string, chapterId: string, fromDateISO: string) => void;
  onOpenBulkManager: (preset?: BulkManagerPreset) => void;
  onApplyBulkStatusChanges: (statusById: Record<string, ChapterStatus>) => void;
  onOpenBlueprint: () => void;
  onOpenConfig: () => void;
  onToggleRevisionResolved: (id: string) => void;
  onRebalanceSchedule: () => void;
}

interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isPast: boolean;
}

function computeCountdown(examDateISO: string): CountdownParts {
  const [y, m, d] = (examDateISO || getTodayISO()).split('-').map(Number);
  const target = new Date(y, (m || 1) - 1, d || 1, 9, 0, 0).getTime();
  const diff = target - Date.now();
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, isPast: true };
  }
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return { days, hours, minutes, seconds, isPast: false };
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  state,
  aiAnalysisLoading,
  aiAnalysisError,
  onRunAiAnalysis,
  onNavigate,
  onOpenLecture,
  onOpenDpp,
  onToggleChapterComplete,
  onToggleNeedsRevision,
  onRemoveFromToday,
  onOpenBulkManager,
  onApplyBulkStatusChanges,
  onOpenBlueprint,
  onOpenConfig,
  onToggleRevisionResolved,
  onRebalanceSchedule,
}) => {
  const [schedulePhase, setSchedulePhase] = useState<'phase1' | 'phase2'>('phase1');
  const [showAllHyQueue, setShowAllHyQueue] = useState(false);
  const [hySelectMode, setHySelectMode] = useState(false);
  const [selectedHyIds, setSelectedHyIds] = useState<Set<string>>(new Set());

  const [goalCountdown, setGoalCountdown] = useState<CountdownParts>(() =>
    computeCountdown(state.examDate)
  );
  const [pt3Countdown, setPt3Countdown] = useState<CountdownParts>(() =>
    computeCountdown(state.pt3ExamDate)
  );

  useEffect(() => {
    const sync = () => {
      setGoalCountdown(computeCountdown(state.examDate));
      setPt3Countdown(computeCountdown(state.pt3ExamDate));
    };
    sync();
    const timer = setInterval(sync, 1000);
    return () => clearInterval(timer);
  }, [state.examDate, state.pt3ExamDate]);

  const todayISO = getTodayISO();
  const allChapterEntries = state.subjects.flatMap((subject) =>
    subject.chapters.map((chapter) => ({ subject, chapter }))
  );

  const analysis = analyzeSyllabusStatus(state.subjects, state.examDate, todayISO);
  const totalChapters = analysis.total;
  const completedCount = analysis.completed;
  const remainingCount = totalChapters - completedCount;

  const pt3Ids = getAllPt3ChapterIds(state.pt3Portion);
  const pt3Total = pt3Ids.size;
  const pt3Done = allChapterEntries.filter(
    (e) => pt3Ids.has(e.chapter.id) && e.chapter.status === 'Completed'
  ).length;
  const pt3Pending = Math.max(0, pt3Total - pt3Done);
  const pt3ReadinessPct = pt3Total > 0 ? Math.round((pt3Done / pt3Total) * 100) : 0;

  const todayFreshClasses = sortAgendaWithPt4Priority(
    allChapterEntries.filter(
      (e) => e.chapter.scheduledDate === todayISO && e.chapter.status === 'Pending'
    ),
    pt3Ids
  );
  const todayPt4Count = todayFreshClasses.filter((e) => pt3Ids.has(e.chapter.id)).length;
  const hyRevisionEntries = allChapterEntries
    .filter((e) => e.chapter.status === 'Needs Revision')
    .sort((a, b) => {
      const dateCmp = (a.chapter.scheduledDate || '9999-12-31').localeCompare(
        b.chapter.scheduledDate || '9999-12-31'
      );
      if (dateCmp !== 0) return dateCmp;
      if (a.subject.tier !== b.subject.tier) return a.subject.tier - b.subject.tier;
      return b.chapter.marksWeightage - a.chapter.marksWeightage;
    });

  const activeRevision = state.revisionQueue.filter((r) => !r.resolved);

  const majorSubjectCount = state.subjects.filter((s) => isMajorPercentageSubject(s)).length;
  const gradeOnlySubjectCount = Math.max(0, state.subjects.length - majorSubjectCount);
  // Mastery percentage tracks the 6 Major percentage-counting subjects (Maths, Science, SST, English, Hindi, Sanskrit)
  const completionPct =
    analysis.majorTotal > 0
      ? analysis.majorCompletionPct
      : totalChapters > 0
        ? Math.round((completedCount / totalChapters) * 100)
        : 0;

  const currentSnapshotKey = computeAnalysisSnapshotKey(
    state.subjects,
    state.pt3ExamDate,
    state.examDate
  );
  const isAnalysisStale = Boolean(
    state.aiStudyAnalysis && state.aiStudyAnalysis.snapshotKey !== currentSnapshotKey
  );

  // SVG Ring math
  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (completionPct / 100) * ringCircumference;

  return (
    <div className="space-y-8">
      {/* Focal Hero Banner: Dual Milestones (PT-4 + Full Syllabus Goal) & Progress Ring */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 lg:p-8">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-4 flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>DAV Class VII Mission</span>
              <span aria-hidden="true">·</span>
              <span>
                {majorSubjectCount} Major (% Score)
                {gradeOnlySubjectCount > 0 ? ` · ${gradeOnlySubjectCount} Grade/Oral` : ''}
              </span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={onOpenConfig}
                className="inline-flex items-center gap-1 font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                <Calendar className="h-3 w-3" />
                Edit Dates
              </button>
              {(() => {
                const paperIds = new Set<string>();
                (state.generatedPaperHistory || []).forEach((p) => paperIds.add(p.id));
                Object.values(state.generatedFinalPapers || {}).forEach((p) => paperIds.add(p.id));
                if (paperIds.size === 0) return null;
                return (
                  <>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => onNavigate('paper-gen')}
                      className="inline-flex items-center gap-1 font-semibold text-cyan-600 dark:text-cyan-400 hover:underline"
                    >
                      <FileCheck2 className="h-3 w-3" />
                      My Exam Papers ({paperIds.size})
                    </button>
                  </>
                );
              })()}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]">
              {state.examTitle}
            </h1>

            {/* Dual Milestone Countdown Strip (Hairline-separated, zero nested cards) */}
            <div className="grid grid-cols-1 gap-6 pt-1 sm:grid-cols-2 sm:divide-x sm:divide-slate-200 dark:sm:divide-slate-800">
              {/* Milestone 1: PT-4 Exam (18 Jan) */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-cyan-600 dark:text-cyan-400">
                    {state.pt3ExamTitle || 'PT-4 Examination'}
                  </span>
                  <span className="text-slate-400" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    {formatDisplayDate(state.pt3ExamDate)}
                  </span>
                </div>
                <div className="flex items-baseline gap-4 font-mono tabular-nums">
                  <div>
                    <span className="text-3xl font-bold text-cyan-600 dark:text-cyan-400">
                      {String(pt3Countdown.days).padStart(2, '0')}
                    </span>
                    <span className="ml-1 text-xs font-sans font-medium text-slate-500 dark:text-slate-400">
                      Days
                    </span>
                  </div>
                  <div>
                    <span className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                      {String(pt3Countdown.hours).padStart(2, '0')}
                    </span>
                    <span className="ml-1 text-xs font-sans font-medium text-slate-500 dark:text-slate-400">
                      Hrs
                    </span>
                  </div>
                  <div>
                    <span className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                      {String(pt3Countdown.minutes).padStart(2, '0')}
                    </span>
                    <span className="ml-1 text-xs font-sans font-medium text-slate-500 dark:text-slate-400">
                      Min
                    </span>
                  </div>
                </div>
                {pt3Total > 0 && (
                  <div className="space-y-1.5 pt-0.5 max-w-xs">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-cyan-700 dark:text-cyan-300">
                        PT-4 Readiness
                      </span>
                      <span className="font-mono tabular-nums font-bold text-slate-800 dark:text-slate-100">
                        {pt3ReadinessPct}%{' '}
                        <span className="font-normal text-slate-500 dark:text-slate-400">
                          ({pt3Done}/{pt3Total})
                        </span>
                      </span>
                    </div>
                    <div
                      className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
                      role="progressbar"
                      aria-valuenow={pt3ReadinessPct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label="PT-4 Readiness Progress"
                    >
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-indigo-500 transition-all duration-500"
                        style={{ width: `${pt3ReadinessPct}%` }}
                      />
                    </div>
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    {pt3Total > 0
                      ? pt3Pending > 0
                        ? `${pt3Pending} PT-4 ${pt3Pending === 1 ? 'chapter' : 'chapters'} prioritized first`
                        : 'All PT-4 chapters completed!'
                      : 'Add partial or full PT-4 chapters anytime'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => onNavigate('pt3')}
                    className="inline-flex items-center gap-1 font-semibold text-cyan-600 dark:text-cyan-400 hover:underline whitespace-nowrap"
                  >
                    Edit PT-4 Portion &amp; AI Schedule
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </div>

              {/* Milestone 2: Full Syllabus Target (31 Jan — Before 1 Feb) */}
              <div className="space-y-1.5 sm:pl-6 border-t border-slate-200 dark:border-slate-800 pt-4 sm:border-t-0 sm:pt-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                    Full Syllabus Deadline
                  </span>
                  <span className="text-slate-400" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    {formatDisplayDate(state.examDate)}
                  </span>
                </div>
                <div className="flex items-baseline gap-4 font-mono tabular-nums">
                  <div>
                    <span className="text-3xl font-bold text-indigo-600 dark:text-indigo-400">
                      {String(goalCountdown.days).padStart(2, '0')}
                    </span>
                    <span className="ml-1 text-xs font-sans font-medium text-slate-500 dark:text-slate-400">
                      Days
                    </span>
                  </div>
                  <div>
                    <span className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                      {String(goalCountdown.hours).padStart(2, '0')}
                    </span>
                    <span className="ml-1 text-xs font-sans font-medium text-slate-500 dark:text-slate-400">
                      Hrs
                    </span>
                  </div>
                  <div>
                    <span className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                      {String(goalCountdown.minutes).padStart(2, '0')}
                    </span>
                    <span className="ml-1 text-xs font-sans font-medium text-slate-500 dark:text-slate-400">
                      Min
                    </span>
                  </div>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  Major 6 pace:{' '}
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {analysis.majorFreshDailyPace} ch/day
                  </span>{' '}
                  across {analysis.studyDaysToGoal} study days
                  {analysis.majorNeedsRevision > 0 && (
                    <span className="text-violet-600 dark:text-violet-400">
                      {' '}
                      · {analysis.majorNeedsRevision} in Final Revision Queue
                    </span>
                  )}
                </p>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('today')}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Start Today&apos;s Class ({todayFreshClasses.length})
              </button>
              <button
                type="button"
                onClick={() => onOpenBulkManager('all')}
                className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition-colors whitespace-nowrap"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Bulk Tick Completed
              </button>
              <button
                type="button"
                onClick={() => onOpenBulkManager('hy')}
                className="inline-flex items-center gap-2 rounded-lg border border-violet-500/40 bg-violet-500/10 px-4 py-2 text-xs font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-500/20 transition-colors whitespace-nowrap"
              >
                <History className="h-3.5 w-3.5" />
                Final Revision Manager
              </button>
              <button
                type="button"
                disabled={aiAnalysisLoading}
                onClick={onRunAiAnalysis}
                className="inline-flex items-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-4 py-2 text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20 disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                {aiAnalysisLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                {aiAnalysisLoading ? 'Analyzing...' : 'Re-Analyze with Gemini'}
              </button>
            </div>
          </div>

          {/* Syllabus Completion Ring */}
          <div className="flex items-center gap-5 border-t border-slate-200 dark:border-slate-800 pt-6 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8 shrink-0">
            <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
              <svg className="h-28 w-28 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
                <circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="8"
                  className="text-slate-200 dark:text-slate-800"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="none"
                  stroke="url(#pwRingGradient)"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="transition-all duration-500"
                />
                <defs>
                  <linearGradient id="pwRingGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#6366f1" />
                    <stop offset="100%" stopColor="#06b6d4" />
                  </linearGradient>
                </defs>
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
                  {completionPct}%
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Major 6</span>
              </div>
            </div>
            <div className="space-y-1.5 text-xs">
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                Major 6 Mastery (% Score)
              </p>
              <p className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                {analysis.majorCompleted} / {analysis.majorTotal} major chapters done
              </p>
              {analysis.gradeOnlyTotal > 0 && (
                <p className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                  +{analysis.gradeOnlyCompleted}/{analysis.gradeOnlyTotal} Grade/Oral (non-%)
                </p>
              )}
              <button
                type="button"
                onClick={onRebalanceSchedule}
                className="inline-flex items-center gap-1 pt-1 font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Auto-rebalance plan
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Column KPI Row */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Completed Lectures</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
            {completedCount}
            <span className="ml-1.5 text-sm font-normal text-slate-400">/ {totalChapters}</span>
          </p>
          <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
            {analysis.pending} fresh pending left
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('backlog')}
          className={`text-left rounded-xl border p-5 transition-colors ${
            analysis.backlog > 0
              ? 'border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/15'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between">
            <p
              className={`text-xs font-semibold ${
                analysis.backlog > 0
                  ? 'text-rose-700 dark:text-rose-300'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Backlog Counter
            </p>
            <AlertTriangle
              className={`h-4 w-4 ${
                analysis.backlog > 0 ? 'text-rose-500' : 'text-slate-400'
              }`}
            />
          </div>
          <p
            className={`mt-2 text-2xl font-bold font-mono tabular-nums ${
              analysis.backlog > 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-slate-900 dark:text-slate-50'
            }`}
          >
            {analysis.backlog}
          </p>
          <p
            className={`mt-1 text-xs ${
              analysis.backlog > 0
                ? 'text-rose-700 dark:text-rose-300'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {analysis.backlog > 0 ? 'Click to open Backlog Killer' : 'Zero backlog — right on track'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setSchedulePhase('phase1');
            document
              .getElementById('dashboard-schedule-panel')
              ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 hover:border-indigo-500/40 transition-colors"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Today&apos;s Fresh Classes
          </p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
            {todayFreshClasses.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {todayPt4Count > 0 ? (
              <span className="font-semibold text-cyan-600 dark:text-cyan-400">
                {todayPt4Count} PT-4 Priority · {formatDisplayDate(todayISO)}
              </span>
            ) : (
              <>Phase 1 · {formatDisplayDate(todayISO)}</>
            )}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            if (analysis.needsRevision === 0) {
              onOpenBulkManager('hy');
            } else {
              setSchedulePhase('phase2');
              document
                .getElementById('dashboard-schedule-panel')
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
          }}
          className={`text-left rounded-xl border p-5 transition-colors ${
            analysis.needsRevision > 0
              ? 'border-violet-500/40 bg-violet-500/10 hover:bg-violet-500/15'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:border-violet-500/40'
          }`}
        >
          <div className="flex items-center justify-between">
            <p
              className={`text-xs font-semibold ${
                analysis.needsRevision > 0
                  ? 'text-violet-700 dark:text-violet-300'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Final Revision Queue
            </p>
            <History
              className={`h-4 w-4 ${
                analysis.needsRevision > 0 ? 'text-violet-500' : 'text-slate-400'
              }`}
            />
          </div>
          <p
            className={`mt-2 text-2xl font-bold font-mono tabular-nums ${
              analysis.needsRevision > 0
                ? 'text-violet-600 dark:text-violet-400'
                : 'text-slate-900 dark:text-slate-50'
            }`}
          >
            {analysis.needsRevision}
          </p>
          <p
            className={`mt-1 text-xs ${
              analysis.needsRevision > 0
                ? 'text-violet-700 dark:text-violet-300'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {analysis.needsRevision > 0
              ? 'Phase 2 · Final-Exam Term-1 carryover'
              : 'Click to tag Term-1 Final chapters'}
          </p>
        </button>
      </section>

      {/* Gemini AI Study Strategist (On-Demand Re-Analysis for PT-4 & Pre-Feb 1 Goal) */}
      <AiStrategyPanel
        analysis={state.aiStudyAnalysis}
        isStale={isAnalysisStale}
        loading={aiAnalysisLoading}
        error={aiAnalysisError}
        subjects={state.subjects}
        pt3ExamTitle={state.pt3ExamTitle || 'PT-4 Examination'}
        pt3ExamDate={state.pt3ExamDate}
        examDate={state.examDate}
        completedCount={completedCount}
        remainingCount={remainingCount}
        onRunAnalysis={onRunAiAnalysis}
        onOpenBulkChecklist={() => onOpenBulkManager('all')}
        onOpenLecture={onOpenLecture}
      />

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 7 columns: Today's Scheduled Classes & Subject Mastery */}
        <div className="space-y-6 lg:col-span-7">
          {/* Two-Phase Study Schedule: Phase 1 Fresh Classes vs Phase 2 HY Revision Queue */}
          <section
            id="dashboard-schedule-panel"
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]"
          >
            <div className="flex flex-col gap-3 border-b border-slate-200 dark:border-slate-800 px-6 py-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSchedulePhase('phase1');
                      setHySelectMode(false);
                      setSelectedHyIds(new Set());
                    }}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      schedulePhase === 'phase1'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    Phase 1 · Fresh Term-2 ({todayFreshClasses.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSchedulePhase('phase2')}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      schedulePhase === 'phase2'
                        ? 'bg-white dark:bg-slate-800 text-violet-700 dark:text-violet-300 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    Phase 2 · Final Revision Queue ({hyRevisionEntries.length})
                  </button>
                </div>

                <div className="flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => onOpenBulkManager('hy')}
                    className="font-semibold text-violet-600 dark:text-violet-400 hover:underline whitespace-nowrap"
                  >
                    Manage Final Revision
                  </button>
                  <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('today')}
                    className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
                  >
                    Full Schedule
                  </button>
                </div>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                {schedulePhase === 'phase1'
                  ? 'Phase 1 Priority: Only fresh Term-2 Final Exam chapters are scheduled here so you finish untouched syllabus fast.'
                  : 'Phase 2 Fast-Track: Only Term-1 chapters explicitly included in the Final Exam — scheduled on Weekend & Feb slots with Notes, NotebookLM Podcast, and AI DPP unlocked immediately.'}
              </p>
            </div>

            {schedulePhase === 'phase1' ? (
              todayFreshClasses.length === 0 ? (
                <div className="p-8 text-center space-y-3">
                  <BookOpen className="mx-auto h-7 w-7 text-slate-400" />
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    {analysis.pending === 0 && hyRevisionEntries.length > 0
                      ? 'All Phase 1 fresh Term-2 chapters are complete! Ready for the Final Revision Queue.'
                      : 'No fresh Phase 1 classes scheduled for today.'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {analysis.pending === 0 && hyRevisionEntries.length > 0
                      ? `Switch to Phase 2 to fast-revise your ${hyRevisionEntries.length} Final-Exam Term-1 carryover chapters with Notes, NotebookLM Podcast, and Blueprint DPPs.`
                      : 'Pull a chapter from Backlog Killer, run Auto-Rebalance, or fast-revise Term-1 Final chapters in Phase 2.'}
                  </p>
                  <div className="flex flex-wrap justify-center gap-3 pt-1">
                    {hyRevisionEntries.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSchedulePhase('phase2')}
                        className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
                      >
                        Open Final Revision Queue ({hyRevisionEntries.length})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onRebalanceSchedule}
                      className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                    >
                      Auto-Schedule Remaining
                    </button>
                  </div>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {todayFreshClasses.map(({ subject, chapter }) => {
                    const isPt4Priority = pt3Ids.has(chapter.id);
                    return (
                      <div
                        key={chapter.id}
                        className={`flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${
                          isPt4Priority ? 'border-l-2 border-l-cyan-500/75 bg-cyan-500/[0.03]' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <ChapterCheckbox
                            checked={chapter.status === 'Completed'}
                            chapterTitle={chapter.title}
                            onToggle={() => onToggleChapterComplete(subject.id, chapter.id)}
                          />
                          <button
                            type="button"
                            onClick={() => onOpenLecture(subject, chapter)}
                            className="min-w-0 flex-1 text-left space-y-1"
                          >
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                              <span
                                className="inline-block h-2.5 w-2.5 rounded-sm shrink-0"
                                style={{ backgroundColor: subject.color }}
                                aria-hidden="true"
                              />
                              <span className="font-medium text-slate-700 dark:text-slate-300">
                                {subject.name}
                              </span>
                              {isPt4Priority && (
                                <span className="inline-flex items-center gap-1 rounded-md border border-cyan-500/35 bg-cyan-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-700 dark:text-cyan-300">
                                  <Target className="h-2.5 w-2.5" />
                                  PT-4 Priority
                                </span>
                              )}
                              <span aria-hidden="true">·</span>
                              <span>{getTierInfo(subject.tier).shortLabel}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">{chapter.marksWeightage}M</span>
                            </div>
                            <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {chapter.title}
                            </p>
                          </button>
                        </div>
                      <div className="flex items-center gap-2 pl-12 sm:pl-0 shrink-0">
                        {onRemoveFromToday && (
                          <button
                            type="button"
                            onClick={() => onRemoveFromToday(subject.id, chapter.id, todayISO)}
                            title="Remove from Today and auto-shift to next free day (keeps Today lighter)"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-300 whitespace-nowrap transition-colors"
                          >
                            <CalendarX2 className="h-3.5 w-3.5" />
                            Remove
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onToggleNeedsRevision(subject.id, chapter.id)}
                          title="Already studied in Half-Yearly? Move to Phase 2 Revision Queue"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-violet-500/40 hover:bg-violet-500/10 hover:text-violet-700 dark:hover:text-violet-300 whitespace-nowrap transition-colors"
                        >
                          <History className="h-3.5 w-3.5" />
                          HY Rev
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenLecture(subject, chapter)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600/10 dark:bg-indigo-500/15 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-600/20 whitespace-nowrap transition-colors"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                          Lecture Room
                        </button>
                      </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : hyRevisionEntries.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <History className="mx-auto h-7 w-7 text-violet-500" />
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Final Revision Queue is clear
                </p>
                <p className="mx-auto max-w-md text-xs text-slate-500 dark:text-slate-400">
                  Every Term-1 Final-Exam carryover chapter is either done or moved. Use Final Revision Manager to bulk-tag or adjust Term-1 Final chapters anytime.
                </p>
                <button
                  type="button"
                  onClick={() => onOpenBulkManager('hy')}
                  className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 transition-colors"
                >
                  <History className="h-3.5 w-3.5" />
                  Open Final Revision Manager
                </button>
              </div>
            ) : (
              <div>
                {/* Inline Bulk Selection Bar for Phase 2 HY Revision Queue */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 px-4 py-2.5 sm:px-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (hySelectMode) {
                          setHySelectMode(false);
                          setSelectedHyIds(new Set());
                        } else {
                          setHySelectMode(true);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        hySelectMode
                          ? 'border-indigo-500 bg-indigo-600 text-white'
                          : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <ListChecks className="h-3.5 w-3.5" />
                      {hySelectMode ? 'Done Selecting' : 'Bulk Select'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const allIds = hyRevisionEntries.map((e) => e.chapter.id);
                        const allSelected =
                          allIds.length > 0 && allIds.every((id) => selectedHyIds.has(id));
                        if (allSelected) {
                          setSelectedHyIds(new Set());
                        } else {
                          setHySelectMode(true);
                          setSelectedHyIds(new Set(allIds));
                        }
                      }}
                      className="text-xs font-semibold text-violet-600 dark:text-violet-400 hover:underline whitespace-nowrap"
                    >
                      {hyRevisionEntries.every((e) => selectedHyIds.has(e.chapter.id))
                        ? 'Deselect All'
                        : `Select All (${hyRevisionEntries.length})`}
                    </button>
                  </div>

                  {selectedHyIds.size > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono tabular-nums text-xs font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {selectedHyIds.size} selected
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const patch: Record<string, ChapterStatus> = {};
                          selectedHyIds.forEach((id) => {
                            patch[id] = 'Completed';
                          });
                          onApplyBulkStatusChanges(patch);
                          setSelectedHyIds(new Set());
                          setHySelectMode(false);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors whitespace-nowrap"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        Mark Completed
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const patch: Record<string, ChapterStatus> = {};
                          selectedHyIds.forEach((id) => {
                            patch[id] = 'Pending';
                          });
                          onApplyBulkStatusChanges(patch);
                          setSelectedHyIds(new Set());
                          setHySelectMode(false);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Move to Phase 1
                      </button>
                    </div>
                  )}
                </div>

                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {(showAllHyQueue ? hyRevisionEntries : hyRevisionEntries.slice(0, 10)).map(
                    ({ subject, chapter }) => {
                      const isRowSelected = selectedHyIds.has(chapter.id);
                      const toggleRowSelection = () => {
                        setSelectedHyIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(chapter.id)) next.delete(chapter.id);
                          else next.add(chapter.id);
                          return next;
                        });
                      };

                      return (
                        <div
                          key={chapter.id}
                          className={`flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6 transition-colors ${
                            hySelectMode && isRowSelected
                              ? 'bg-indigo-500/8 dark:bg-indigo-500/12'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            {hySelectMode ? (
                              <button
                                type="button"
                                role="checkbox"
                                aria-checked={isRowSelected}
                                aria-label={`Select ${chapter.title} for bulk update`}
                                onClick={toggleRowSelection}
                                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
                              >
                                <span
                                  className={`flex h-5 w-5 items-center justify-center rounded-md border transition-colors ${
                                    isRowSelected
                                      ? 'border-indigo-600 bg-indigo-600 text-white'
                                      : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-transparent'
                                  }`}
                                >
                                  <Check className="h-3.5 w-3.5 stroke-[3]" />
                                </span>
                              </button>
                            ) : (
                              <ChapterCheckbox
                                checked={chapter.status === 'Completed'}
                                chapterTitle={chapter.title}
                                onToggle={() => onToggleChapterComplete(subject.id, chapter.id)}
                              />
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                hySelectMode
                                  ? toggleRowSelection()
                                  : onOpenLecture(subject, chapter)
                              }
                              className="min-w-0 flex-1 text-left space-y-1"
                            >
                              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                                <span
                                  className="inline-block h-2.5 w-2.5 rounded-sm shrink-0"
                                  style={{ backgroundColor: subject.color }}
                                  aria-hidden="true"
                                />
                                <span className="font-medium text-slate-700 dark:text-slate-300">
                                  {subject.name}
                                </span>
                                {pt3Ids.has(chapter.id) && (
                                  <span className="inline-flex items-center gap-1 rounded-md border border-cyan-500/35 bg-cyan-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-700 dark:text-cyan-300">
                                    <Target className="h-2.5 w-2.5" />
                                    PT-4 Priority
                                  </span>
                                )}
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">{chapter.marksWeightage}M</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums font-semibold text-violet-600 dark:text-violet-400">
                                  {chapter.scheduledDate
                                    ? `Slot: ${formatDisplayDate(chapter.scheduledDate)}`
                                    : 'Weekend / Feb Slot'}
                                </span>
                              </div>
                              <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {chapter.title}
                              </p>
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pl-12 sm:pl-0 shrink-0">
                            <button
                              type="button"
                              onClick={() => onOpenLecture(subject, chapter)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 whitespace-nowrap transition-colors"
                            >
                              <Zap className="h-3.5 w-3.5" />
                              Fast Revision
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenDpp(subject, chapter)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20 whitespace-nowrap transition-colors"
                            >
                              <FileCheck2 className="h-3.5 w-3.5" />
                              AI DPP
                            </button>
                          </div>
                        </div>
                      );
                    }
                  )}
                </div>

                {hyRevisionEntries.length > 10 && (
                  <div className="border-t border-slate-200 dark:border-slate-800 px-6 py-3 text-center">
                    <button
                      type="button"
                      onClick={() => setShowAllHyQueue((v) => !v)}
                      className="text-xs font-semibold text-violet-600 dark:text-violet-400 hover:underline"
                    >
                      {showAllHyQueue
                        ? 'Show compact HY queue (top 10)'
                        : `Show all ${hyRevisionEntries.length} Final Revision chapters`}
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Subject-wise Progress Breakdown */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Subject Completion Tracker
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('subjects')}
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
              >
                Manage All ({state.subjects.length})
              </button>
            </div>

            {state.subjects.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No subjects added yet. Import a DAV syllabus PDF or load the sample syllabus.
              </p>
            ) : (
              <div className="space-y-3.5">
                {state.subjects.map((sub) => {
                  const total = sub.chapters.length;
                  const done = sub.chapters.filter((c) => c.status === 'Completed').length;
                  const hyRev = sub.chapters.filter((c) => c.status === 'Needs Revision').length;
                  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
                  const isMajor = isMajorPercentageSubject(sub);
                  return (
                    <div key={sub.id} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-2.5 w-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: sub.color }}
                            aria-hidden="true"
                          />
                          <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                            {sub.name}
                          </span>
                          {isMajor ? (
                            <span className="text-[10px] font-semibold text-cyan-700 dark:text-cyan-400 shrink-0">
                              Major · %
                            </span>
                          ) : (
                            <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500 shrink-0">
                              Grade / Oral Only
                            </span>
                          )}
                        </div>
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400 shrink-0">
                          {done}/{total} · {pct}%
                          {hyRev > 0 && (
                            <span className="ml-1.5 text-violet-600 dark:text-violet-400">
                              ({hyRev} HY)
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${pct}%`, backgroundColor: sub.color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right 5 columns: Active Exam Blueprint & Revision Queue */}
        <div className="space-y-6 lg:col-span-5">
          {/* Active Exam Blueprint Summary */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Active Exam Blueprint
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {state.blueprint.examName} · {state.blueprint.totalMarks} Marks ·{' '}
                  {state.blueprint.durationMinutes} min
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenBlueprint}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Edit Rules
              </button>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {state.blueprint.sections.map((sec) => (
                <div key={sec.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-800 dark:text-slate-200 truncate">
                      {sec.questionType}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400 truncate">{sec.name}</p>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      {sec.count} × {sec.marksPerQuestion}M
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">
                      {sec.count * sec.marksPerQuestion} Marks
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Persistent Revision Queue */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Revision Queue
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Auto-tagged weak concepts from AI DPP & Sunday Mock grading.
                </p>
              </div>
              <Sparkles className="h-4 w-4 text-cyan-500 shrink-0" />
            </div>

            {activeRevision.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center space-y-1.5">
                <ClipboardList className="mx-auto h-6 w-6 text-slate-400" />
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Revision queue is clean
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Weak concepts missed in AI DPPs or Sunday Mocks will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {activeRevision.slice(0, 6).map((item) => (
                  <div key={item.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {item.subjectName} · {item.chapterTitle}
                      </p>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {item.concept}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {item.reason}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleRevisionResolved(item.id)}
                      title="Mark concept revised"
                      className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:border-emerald-500 hover:bg-emerald-500/10 hover:text-emerald-500 transition-colors"
                      aria-label={`Mark ${item.concept} as revised`}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
