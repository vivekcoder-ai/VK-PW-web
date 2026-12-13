import React, { useState } from 'react';
import { Calendar, FileCheck2, Play, RefreshCw, Zap } from 'lucide-react';
import type { AppState, Chapter, Subject } from '../types';
import {
  addDaysISO,
  formatDisplayDate,
  getAllPt3ChapterIds,
  getTierInfo,
  getTodayISO,
} from '../utils/scheduler';
import { ChapterCheckbox } from './ChapterCheckbox';

interface TodaysClassViewProps {
  state: AppState;
  onOpenLecture: (subject: Subject, chapter: Chapter) => void;
  onOpenDpp: (subject: Subject, chapter: Chapter) => void;
  onToggleChapterComplete: (subjectId: string, chapterId: string) => void;
  onRebalanceSchedule: () => void;
}

export const TodaysClassView: React.FC<TodaysClassViewProps> = ({
  state,
  onOpenLecture,
  onOpenDpp,
  onToggleChapterComplete,
  onRebalanceSchedule,
}) => {
  const todayISO = getTodayISO();
  const [selectedDate, setSelectedDate] = useState(todayISO);

  const upcomingDays = Array.from({ length: 7 }, (_, i) => addDaysISO(todayISO, i));

  const allEntries = state.subjects.flatMap((subject) =>
    subject.chapters.map((chapter) => ({ subject, chapter }))
  );

  const dayClasses = allEntries.filter((entry) => entry.chapter.scheduledDate === selectedDate);
  const completedCount = dayClasses.filter((e) => e.chapter.status === 'Completed').length;
  const pt3ChapterIds = getAllPt3ChapterIds(state.pt3Portion);

  const isSelectedSunday = (() => {
    const [y, m, d] = selectedDate.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1).getDay() === 0;
  })();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Today&apos;s Class & Study Schedule
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Weighted daily study slots interleaved across Heavy, Medium, and Light subjects to avoid burnout.
          </p>
        </div>
        <button
          type="button"
          onClick={onRebalanceSchedule}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <RefreshCw className="h-4 w-4" />
          Auto-Rebalance Schedule
        </button>
      </div>

      {/* 7-Day Interactive Selector Strip */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {upcomingDays.map((iso) => {
          const count = allEntries.filter((e) => e.chapter.scheduledDate === iso).length;
          const active = iso === selectedDate;
          const isToday = iso === todayISO;
          return (
            <button
              key={iso}
              type="button"
              onClick={() => setSelectedDate(iso)}
              className={`rounded-xl border px-3 py-3 text-left transition-colors ${
                active
                  ? 'border-indigo-500 bg-indigo-600 text-white'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-800 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <p
                className={`text-[11px] font-medium ${
                  active ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {isToday ? 'Today' : formatDisplayDate(iso).split(',')[0]}
              </p>
              <p className="mt-0.5 text-sm font-bold font-mono tabular-nums">
                {formatDisplayDate(iso).split(',')[1]?.trim() || iso}
              </p>
              <p
                className={`mt-1 text-[11px] font-mono tabular-nums ${
                  active ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {count} {count === 1 ? 'class' : 'classes'}
              </p>
            </button>
          );
        })}
      </div>

      {/* Selected Day Agenda */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Calendar className="h-4 w-4 text-indigo-500" />
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {selectedDate === todayISO ? "Today's Agenda" : `Schedule for ${formatDisplayDate(selectedDate)}`}
            </h2>
            {isSelectedSunday && (
              <span className="text-xs font-medium text-cyan-600 dark:text-cyan-400">
                · Sunday AITS Mock &amp; HY Fast Revision Day
              </span>
            )}
            {!isSelectedSunday && dayClasses.some((e) => e.chapter.status === 'Needs Revision') && (
              <span className="text-xs font-medium text-violet-600 dark:text-violet-400">
                · Includes Phase 2 HY Fast Revision Slots
              </span>
            )}
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {completedCount} / {dayClasses.length} Completed
          </span>
        </div>

        {dayClasses.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {isSelectedSunday
                ? 'Sunday is reserved for your AITS Mock Test & Backlog Catch-Up'
                : 'No lectures scheduled for this date'}
            </p>
            <p className="mx-auto max-w-md text-xs text-slate-500 dark:text-slate-400">
              Run Auto-Rebalance to evenly distribute all pending chapters across the remaining days before your exam.
            </p>
            <button
              type="button"
              onClick={onRebalanceSchedule}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              Generate Weighted Schedule
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {dayClasses.map(({ subject, chapter }, idx) => {
              const isDone = chapter.status === 'Completed';
              const isHyRevision = chapter.status === 'Needs Revision';
              return (
                <div
                  key={chapter.id}
                  className="flex flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <ChapterCheckbox
                      checked={isDone}
                      chapterTitle={chapter.title}
                      onToggle={() => onToggleChapterComplete(subject.id, chapter.id)}
                    />
                    <div className="min-w-0 space-y-1.5 pt-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono tabular-nums font-semibold text-slate-400">
                          Slot {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className="inline-block h-2.5 w-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: subject.color }}
                          aria-hidden="true"
                        />
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          {subject.name}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{getTierInfo(subject.tier).shortLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{chapter.marksWeightage} Marks</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            isDone
                              ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                              : isHyRevision
                                ? 'font-semibold text-violet-600 dark:text-violet-400'
                                : 'font-medium text-amber-600 dark:text-amber-400'
                          }
                        >
                          {isDone
                            ? 'Completed'
                            : isHyRevision
                              ? 'Phase 2 · HY Fast Revision'
                              : 'Phase 1 · Fresh Class'}
                        </span>
                        {pt3ChapterIds.has(chapter.id) && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-cyan-600 dark:text-cyan-400">
                              PT-4 Portion
                            </span>
                          </>
                        )}
                      </div>

                      <h3
                        className={`text-base font-bold transition-colors ${
                          isDone
                            ? 'text-slate-500 dark:text-slate-400 line-through'
                            : 'text-slate-900 dark:text-slate-50'
                        }`}
                      >
                        {chapter.title}
                      </h3>
                      {chapter.notes && (
                        <p className="line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
                          {chapter.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 pl-12 sm:pl-0 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenLecture(subject, chapter)}
                      className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap ${
                        isHyRevision
                          ? 'bg-violet-600 hover:bg-violet-500'
                          : 'bg-indigo-600 hover:bg-indigo-500'
                      }`}
                    >
                      {isHyRevision ? (
                        <>
                          <Zap className="h-3.5 w-3.5" />
                          Fast Revision
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5 fill-current" />
                          {isDone ? 'Review Lecture' : 'Start Lecture'}
                        </>
                      )}
                    </button>

                    {(isDone || isHyRevision) && (
                      <button
                        type="button"
                        onClick={() => onOpenDpp(subject, chapter)}
                        className="inline-flex items-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-4 py-2 text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20 transition-colors whitespace-nowrap"
                      >
                        <FileCheck2 className="h-3.5 w-3.5" />
                        {chapter.dppSummary
                          ? `Retake DPP (${chapter.dppSummary.percentage}%)`
                          : 'Attempt AI DPP'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
