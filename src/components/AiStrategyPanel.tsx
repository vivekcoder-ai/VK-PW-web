import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCheck,
  CheckCircle2,
  Compass,
  Flame,
  Loader2,
  Play,
  RefreshCw,
  Sparkles,
  Target,
} from 'lucide-react';
import type { AiStudyAnalysis, Chapter, Subject } from '../types';
import { formatDisplayDate } from '../utils/scheduler';

interface AiStrategyPanelProps {
  analysis: AiStudyAnalysis | null | undefined;
  isStale: boolean;
  loading: boolean;
  error: string | null;
  subjects: Subject[];
  pt3ExamTitle: string;
  pt3ExamDate: string;
  examDate: string;
  completedCount: number;
  remainingCount: number;
  onRunAnalysis: () => void;
  onOpenBulkChecklist: () => void;
  onOpenLecture: (subject: Subject, chapter: Chapter) => void;
}

function resolvePriorityMatch(
  subjects: Subject[],
  subjectName: string,
  chapterTitle: string
): { subject: Subject; chapter: Chapter } | null {
  const normSub = subjectName.trim().toLowerCase();
  const normCh = chapterTitle.trim().toLowerCase();

  // Exact match first
  for (const sub of subjects) {
    const subMatch =
      sub.name.toLowerCase() === normSub ||
      sub.name.toLowerCase().includes(normSub) ||
      normSub.includes(sub.name.toLowerCase());
    if (!subMatch) continue;
    const ch = sub.chapters.find(
      (c) =>
        c.title.toLowerCase() === normCh ||
        c.title.toLowerCase().includes(normCh) ||
        normCh.includes(c.title.toLowerCase())
    );
    if (ch) return { subject: sub, chapter: ch };
  }

  // Fallback across all subjects by chapter title
  for (const sub of subjects) {
    const ch = sub.chapters.find(
      (c) =>
        c.title.toLowerCase() === normCh ||
        c.title.toLowerCase().includes(normCh) ||
        normCh.includes(c.title.toLowerCase())
    );
    if (ch) return { subject: sub, chapter: ch };
  }
  return null;
}

function getPaceBadgeConfig(paceStatus: string): {
  label: string;
  colorClass: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  const lower = paceStatus.toLowerCase();
  if (lower.includes('on track')) {
    return {
      label: paceStatus,
      colorClass: 'text-emerald-600 dark:text-emerald-400',
      Icon: CheckCircle2,
    };
  }
  if (lower.includes('high')) {
    return {
      label: paceStatus,
      colorClass: 'text-rose-600 dark:text-rose-400',
      Icon: Flame,
    };
  }
  return {
    label: paceStatus || 'Focused Sprint',
    colorClass: 'text-amber-600 dark:text-amber-400',
    Icon: Target,
  };
}

function formatGeneratedTime(iso: string): string {
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return '';
    return dt.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const AiStrategyPanel: React.FC<AiStrategyPanelProps> = ({
  analysis,
  isStale,
  loading,
  error,
  subjects,
  pt3ExamTitle,
  pt3ExamDate,
  examDate,
  completedCount,
  remainingCount,
  onRunAnalysis,
  onOpenBulkChecklist,
  onOpenLecture,
}) => {
  const paceBadge = analysis ? getPaceBadgeConfig(analysis.paceStatus) : null;
  const PaceIcon = paceBadge?.Icon ?? Target;

  return (
    <section
      id="gemini-strategy-panel"
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden"
    >
      {/* Header Bar */}
      <div className="flex flex-col gap-3 border-b border-slate-200 dark:border-slate-800 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Gemini AI Study Strategist
            </h2>
            {analysis && !loading && (
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                · Updated {formatGeneratedTime(analysis.generatedAt)}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Re-analyzes your remaining unticked chapters for {pt3ExamTitle} ({formatDisplayDate(pt3ExamDate)}) and full syllabus goal ({formatDisplayDate(examDate)}).
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenBulkChecklist}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <CheckCheck className="h-3.5 w-3.5 text-emerald-500" />
            Tick Completed
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onRunAnalysis}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            {loading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Analyzing...
              </>
            ) : (
              <>
                {analysis ? <RefreshCw className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
                {analysis ? 'Re-Analyze with Gemini' : 'Analyze Remaining Syllabus'}
              </>
            )}
          </button>
        </div>
      </div>

      {/* Stale Notice Banner when ticks changed after last Gemini pass */}
      {analysis && isStale && !loading && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-500/20 bg-amber-500/10 px-6 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>
              Your completed chapters or target dates changed since the last Gemini pass. Re-analyze for updated priorities.
            </span>
          </div>
          <button
            type="button"
            onClick={onRunAnalysis}
            className="font-semibold text-amber-800 dark:text-amber-200 underline underline-offset-2 hover:text-amber-900 dark:hover:text-white whitespace-nowrap"
          >
            Refresh Now
          </button>
        </div>
      )}

      {/* Body Content */}
      <div className="p-6">
        {loading ? (
          <div className="py-8 text-center space-y-3">
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-indigo-500" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Building your personalized PT-4 &amp; Pre-Feb 1 strategy...
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                Evaluating {remainingCount} remaining chapters ({completedCount} completed) against DAV blueprint marks
              </p>
            </div>
          </div>
        ) : error ? (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">
                Could not complete Gemini analysis
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">{error}</p>
            </div>
            <button
              type="button"
              onClick={onRunAnalysis}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry Analysis
            </button>
          </div>
        ) : !analysis ? (
          <div className="flex flex-col gap-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3.5 max-w-2xl">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                <Compass className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Tick your completed chapters, then run Gemini AI Re-Analysis
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  First tick every chapter you have already finished using <span className="font-semibold text-slate-800 dark:text-slate-200">Quick Tick Completed</span>. Then click <span className="font-semibold text-slate-800 dark:text-slate-200">Analyze Remaining Syllabus</span> to get your exact daily pace, highest-marks priority chapters for PT-4 ({formatDisplayDate(pt3ExamDate)}), and full completion roadmap before 1 February.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onRunAnalysis}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-4 py-2.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/20 transition-colors whitespace-nowrap shrink-0"
            >
              Run First Analysis
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Strategic Verdict & Pace Summary */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="lg:col-span-7 space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                  <span className={`inline-flex items-center gap-1.5 ${paceBadge?.colorClass}`}>
                    <PaceIcon className="h-4 w-4" />
                    {paceBadge?.label}
                  </span>
                  <span className="text-slate-400" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    {remainingCount} remaining chapters
                  </span>
                </div>
                <p className="text-base font-bold text-slate-900 dark:text-slate-50 leading-snug">
                  {analysis.headline}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {analysis.dailyPaceSummary}
                </p>
              </div>

              <div className="lg:col-span-5 border-t border-slate-200 dark:border-slate-800 pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6 space-y-1.5">
                <p className="text-xs font-semibold text-cyan-600 dark:text-cyan-400">
                  PT-4 Readiness Focus ({formatDisplayDate(pt3ExamDate)})
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {analysis.pt3ReadinessNote}
                </p>
              </div>
            </div>

            <hr className="border-slate-200 dark:border-slate-800" />

            {/* Two-Column Breakdown: Priority Chapters (Left) + PT-4 Strategy & Subject Watchlist (Right) */}
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              {/* Top Priority Chapters */}
              <div className="lg:col-span-7 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    Top Priority Chapters to Attack Next
                  </h3>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Ranked by blueprint marks &amp; urgency
                  </span>
                </div>

                {analysis.priorityChapters.length === 0 ? (
                  <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium py-2">
                    Every chapter is ticked completed — focus on Sunday Mock Tests and weak concept revision!
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800">
                    {analysis.priorityChapters.map((item, idx) => {
                      const matched = resolvePriorityMatch(
                        subjects,
                        item.subjectName,
                        item.chapterTitle
                      );
                      const isDoneNow = matched?.chapter.status === 'Completed';
                      return (
                        <div
                          key={`${item.subjectName}-${item.chapterTitle}-${idx}`}
                          className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                              <span className="font-mono tabular-nums font-semibold text-indigo-600 dark:text-indigo-400">
                                0{idx + 1}.
                              </span>
                              {matched && (
                                <span
                                  className="inline-block h-2 w-2 rounded-sm shrink-0"
                                  style={{ backgroundColor: matched.subject.color }}
                                  aria-hidden="true"
                                />
                              )}
                              <span className="font-medium text-slate-700 dark:text-slate-300">
                                {item.subjectName}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">{item.marksWeightage}M</span>
                              <span aria-hidden="true">·</span>
                              <span
                                className={
                                  item.targetWindow.toLowerCase().includes('pt-4') ||
                                  item.targetWindow.toLowerCase().includes('pt-3')
                                    ? 'font-semibold text-cyan-600 dark:text-cyan-400'
                                    : 'text-slate-500 dark:text-slate-400'
                                }
                              >
                                {item.targetWindow}
                              </span>
                            </div>
                            <p
                              className={`text-sm font-semibold ${
                                isDoneNow
                                  ? 'text-slate-400 dark:text-slate-500 line-through'
                                  : 'text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {item.chapterTitle}
                            </p>
                            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                              {item.reason}
                            </p>
                          </div>

                          {matched && !isDoneNow && (
                            <button
                              type="button"
                              onClick={() => onOpenLecture(matched.subject, matched.chapter)}
                              className="mt-1 inline-flex items-center gap-1 rounded-lg bg-indigo-600/10 dark:bg-indigo-500/15 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-600/20 whitespace-nowrap shrink-0 transition-colors"
                            >
                              <Play className="h-3 w-3 fill-current" />
                              Study
                            </button>
                          )}
                          {isDoneNow && (
                            <span className="mt-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap shrink-0">
                              Done
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right Column: PT-4 Strategy + Subject Watchlist */}
              <div className="lg:col-span-5 space-y-6">
                {/* PT-4 Strategy Bullets */}
                <div className="space-y-2.5">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    PT-4 Execution Tactics
                  </h3>
                  <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {analysis.pt3Strategy.map((tip, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <span className="mt-0.5 font-mono tabular-nums font-bold text-cyan-600 dark:text-cyan-400 shrink-0">
                          {idx + 1}.
                        </span>
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Subject Watchlist */}
                {analysis.subjectWatchlist.length > 0 && (
                  <div className="space-y-2.5 border-t border-slate-200 dark:border-slate-800 pt-5">
                    <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      Subject Focus Watchlist
                    </h3>
                    <div className="divide-y divide-slate-200 dark:divide-slate-800">
                      {analysis.subjectWatchlist.map((w, idx) => (
                        <div key={`${w.subjectName}-${idx}`} className="py-2.5 first:pt-0 last:pb-0 space-y-0.5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {w.subjectName}
                            </span>
                            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                              {w.remainingChapters} left · {w.remainingMarks}M
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-400 leading-snug">
                            {w.actionTip}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
