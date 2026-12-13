import React from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  Play,
  RefreshCw,
} from 'lucide-react';
import type { AppState, Chapter, Subject } from '../types';
import {
  diffDaysISO,
  formatDisplayDate,
  getNextSundayISO,
  getTierInfo,
  getTodayISO,
} from '../utils/scheduler';
import { ChapterCheckbox } from './ChapterCheckbox';

interface BacklogKillerViewProps {
  state: AppState;
  onCoverToday: (subjectId: string, chapterId: string) => void;
  onMoveToSunday: (subjectId: string, chapterId: string) => void;
  onRebalanceAll: () => void;
  onToggleChapterComplete: (subjectId: string, chapterId: string) => void;
  onOpenLecture: (subject: Subject, chapter: Chapter) => void;
}

export const BacklogKillerView: React.FC<BacklogKillerViewProps> = ({
  state,
  onCoverToday,
  onMoveToSunday,
  onRebalanceAll,
  onToggleChapterComplete,
  onOpenLecture,
}) => {
  const todayISO = getTodayISO();
  const nextSundayISO = getNextSundayISO(todayISO);

  const backlogItems = state.subjects.flatMap((subject) =>
    subject.chapters
      .filter((ch) => ch.status === 'Backlog')
      .map((chapter) => ({
        subject,
        chapter,
        daysOverdue: chapter.scheduledDate
          ? Math.max(1, diffDaysISO(chapter.scheduledDate, todayISO))
          : 1,
      }))
  );

  const totalMarksAtStake = backlogItems.reduce((sum, i) => sum + (i.chapter.marksWeightage || 0), 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Backlog Killer
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Past-date uncompleted lectures automatically land here. Recover them in one click without derailing your exam timeline.
          </p>
        </div>

        {backlogItems.length > 0 && (
          <button
            type="button"
            onClick={onRebalanceAll}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors whitespace-nowrap self-start sm:self-auto"
          >
            <RefreshCw className="h-4 w-4" />
            Auto-Rebalance Entire Schedule
          </button>
        )}
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div
          className={`rounded-xl border p-5 ${
            backlogItems.length > 0
              ? 'border-rose-500/40 bg-rose-500/10'
              : 'border-emerald-500/30 bg-emerald-500/10'
          }`}
        >
          <p className="text-xs font-medium text-slate-600 dark:text-slate-300">Overdue Lectures</p>
          <p
            className={`mt-1.5 text-3xl font-bold font-mono tabular-nums ${
              backlogItems.length > 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {backlogItems.length}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Exam Marks at Stake</p>
          <p className="mt-1.5 text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
            {totalMarksAtStake}
            <span className="ml-1 text-sm font-normal text-slate-400">Marks</span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Next Sunday Catch-Up</p>
          <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-cyan-600 dark:text-cyan-400">
            {formatDisplayDate(nextSundayISO)}
          </p>
        </div>
      </div>

      {/* Backlog Items List */}
      {backlogItems.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-12 text-center space-y-3">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            Zero Backlog — Clean Slate
          </h2>
          <p className="mx-auto max-w-md text-sm text-slate-500 dark:text-slate-400">
            All scheduled past lectures are up to date. Keep finishing your daily classes to maintain zero backlog before exams.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] divide-y divide-slate-200 dark:divide-slate-800">
          {backlogItems.map(({ subject, chapter, daysOverdue }) => (
            <div key={chapter.id} className="p-4 sm:p-6 space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-2.5 min-w-0">
                  <ChapterCheckbox
                    checked={false}
                    chapterTitle={chapter.title}
                    onToggle={() => onToggleChapterComplete(subject.id, chapter.id)}
                  />
                  <div className="space-y-1 pt-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: subject.color }}
                        aria-hidden="true"
                      />
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {subject.name}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{getTierInfo(subject.tier).shortLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{chapter.marksWeightage} Marks</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-semibold text-rose-600 dark:text-rose-400">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {daysOverdue} {daysOverdue === 1 ? 'day' : 'days'} overdue
                        {chapter.scheduledDate ? ` (${formatDisplayDate(chapter.scheduledDate)})` : ''}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                      {chapter.title}
                    </h3>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenLecture(subject, chapter)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-700 transition-colors whitespace-nowrap self-start ml-12 sm:ml-0"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Watch Now
                </button>
              </div>

              {/* 3 One-Click Recovery Actions */}
              <div className="flex flex-wrap items-center gap-2.5 pl-12 pt-1">
                <button
                  type="button"
                  onClick={() => onCoverToday(subject.id, chapter.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors whitespace-nowrap"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  Cover Today
                </button>

                <button
                  type="button"
                  onClick={() => onMoveToSunday(subject.id, chapter.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3.5 py-2 text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20 transition-colors whitespace-nowrap"
                >
                  <CalendarClock className="h-3.5 w-3.5" />
                  Move to Sunday Catch-Up
                </button>

                <button
                  type="button"
                  onClick={onRebalanceAll}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Auto-Rebalance Schedule
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
