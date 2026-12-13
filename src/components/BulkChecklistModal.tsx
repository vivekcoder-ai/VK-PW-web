import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCheck,
  History,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { ChapterStatus, Subject } from '../types';
import { getTierInfo, isLikelyHyChapter } from '../utils/scheduler';

export type BulkManagerPreset = 'all' | 'hy' | 'term2' | 'hy_queue' | 'completed';

interface BulkChecklistModalProps {
  isOpen: boolean;
  initialFilter?: BulkManagerPreset;
  onClose: () => void;
  subjects: Subject[];
  onApplyBulkStatusChanges: (statusById: Record<string, ChapterStatus>) => void;
}

export const BulkChecklistModal: React.FC<BulkChecklistModalProps> = ({
  isOpen,
  initialFilter = 'all',
  onClose,
  subjects,
  onApplyBulkStatusChanges,
}) => {
  const [draftStatusById, setDraftStatusById] = useState<Record<string, ChapterStatus>>({});
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<BulkManagerPreset>(initialFilter);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const { initialStatusById, detectedHyIds, totalChapters } = useMemo(() => {
    const statusMap: Record<string, ChapterStatus> = {};
    const hySet = new Set<string>();
    let total = 0;

    subjects.forEach((s) => {
      s.chapters.forEach((c) => {
        total++;
        statusMap[c.id] = c.status;
        if (isLikelyHyChapter(c)) {
          hySet.add(c.id);
        }
      });
    });

    return {
      initialStatusById: statusMap,
      detectedHyIds: hySet,
      totalChapters: total,
    };
  }, [subjects]);

  useEffect(() => {
    if (isOpen) {
      setDraftStatusById({ ...initialStatusById });
      setCheckedIds(new Set());
      setSearchQuery('');
      setFilterMode(initialFilter);
      setActionFeedback(null);
    }
  }, [isOpen, initialFilter, initialStatusById]);

  if (!isOpen) return null;

  const getStatus = (id: string): ChapterStatus =>
    draftStatusById[id] || initialStatusById[id] || 'Pending';

  // Live staged metrics
  let stagedCompleted = 0;
  let stagedHyRev = 0;
  let stagedFreshPending = 0;
  let changedToCompleted = 0;
  let changedToHyRev = 0;
  let changedToPending = 0;
  const changedPatch: Record<string, ChapterStatus> = {};

  subjects.forEach((s) => {
    s.chapters.forEach((c) => {
      const curr = getStatus(c.id);
      const orig = initialStatusById[c.id] || c.status;
      if (curr === 'Completed') stagedCompleted++;
      else if (curr === 'Needs Revision') stagedHyRev++;
      else stagedFreshPending++;

      if (curr !== orig) {
        changedPatch[c.id] = curr;
        if (curr === 'Completed') changedToCompleted++;
        else if (curr === 'Needs Revision') changedToHyRev++;
        else changedToPending++;
      }
    });
  });

  const totalChangedCount = Object.keys(changedPatch).length;
  const term2Count = totalChapters - detectedHyIds.size;

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredSubjects = subjects
    .map((sub) => {
      const matchingChapters = sub.chapters.filter((ch) => {
        const st = getStatus(ch.id);
        const isHy = detectedHyIds.has(ch.id);

        let matchesFilter = true;
        if (filterMode === 'hy') matchesFilter = isHy;
        else if (filterMode === 'term2') matchesFilter = !isHy;
        else if (filterMode === 'hy_queue') matchesFilter = st === 'Needs Revision';
        else if (filterMode === 'completed') matchesFilter = st === 'Completed';

        const matchesQuery =
          !normalizedQuery ||
          ch.title.toLowerCase().includes(normalizedQuery) ||
          sub.name.toLowerCase().includes(normalizedQuery) ||
          (ch.notes || '').toLowerCase().includes(normalizedQuery);

        return matchesFilter && matchesQuery;
      });
      return { subject: sub, chapters: matchingChapters };
    })
    .filter((entry) => entry.chapters.length > 0);

  const visibleIds = filteredSubjects.flatMap((entry) =>
    entry.chapters.map((ch) => ch.id)
  );
  const allVisibleChecked =
    visibleIds.length > 0 && visibleIds.every((id) => checkedIds.has(id));
  const allHyChecked =
    detectedHyIds.size > 0 &&
    Array.from(detectedHyIds).every((id) => checkedIds.has(id));

  const toggleCheckOne = (id: string) => {
    setActionFeedback(null);
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllHy = () => {
    setActionFeedback(null);
    if (detectedHyIds.size === 0) {
      setActionFeedback(
        'No Term-1 Final Carryover tags detected automatically — select chapters manually below.'
      );
      return;
    }
    if (allHyChecked) {
      setCheckedIds((prev) => {
        const next = new Set(prev);
        detectedHyIds.forEach((id) => next.delete(id));
        return next;
      });
    } else {
      setCheckedIds((prev) => {
        const next = new Set(prev);
        detectedHyIds.forEach((id) => next.add(id));
        return next;
      });
      setFilterMode('hy');
      setActionFeedback(
        `Selected all ${detectedHyIds.size} Term-1 Final Carryover chapters. Pick "Mark Completed" or "Mark Final Revision" below.`
      );
    }
  };

  const toggleSelectVisible = () => {
    setActionFeedback(null);
    if (visibleIds.length === 0) return;
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleChecked) {
        visibleIds.forEach((id) => next.delete(id));
      } else {
        visibleIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const toggleSelectSubjectIds = (ids: string[]) => {
    if (ids.length === 0) return;
    setActionFeedback(null);
    const allIn = ids.every((id) => checkedIds.has(id));
    setCheckedIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => {
        if (allIn) next.delete(id);
        else next.add(id);
      });
      return next;
    });
  };

  const applyStatusToChecked = (targetStatus: ChapterStatus) => {
    if (checkedIds.size === 0) return;
    const count = checkedIds.size;
    setDraftStatusById((prev) => {
      const next = { ...prev };
      checkedIds.forEach((id) => {
        next[id] = targetStatus;
      });
      return next;
    });
    setCheckedIds(new Set());
    const label =
      targetStatus === 'Completed'
        ? 'Completed'
        : targetStatus === 'Needs Revision'
          ? 'Needs Revision (Final Revision Queue)'
          : 'Phase 1 Pending';
    setActionFeedback(
      `Staged ${count} chapter${count === 1 ? '' : 's'} as ${label}. Click "Save & Rebalance Plan" to apply.`
    );
  };

  const setRowStatus = (chapterId: string, status: ChapterStatus) => {
    setActionFeedback(null);
    setDraftStatusById((prev) => ({
      ...prev,
      [chapterId]: status,
    }));
  };

  const handleConfirm = () => {
    if (totalChangedCount > 0) {
      onApplyBulkStatusChanges(changedPatch);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-manager-title"
    >
      <div className="flex h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-2xl">
        {/* Header */}
        <header className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-6 py-4">
          <div>
            <h2
              id="bulk-manager-title"
              className="text-lg font-bold text-slate-900 dark:text-slate-50"
            >
              Final-Exam Syllabus &amp; Revision Bulk Manager
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Bulk-select Term-1 Final Carryover or fresh Term-2 chapters and mark them Completed, Final Revision Queue, or Phase 1 Pending in seconds.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close bulk syllabus manager"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        {/* Controls, Quick Selection Shortcuts & Filter Tabs */}
        <div className="space-y-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 px-6 py-3.5">
          {/* Row 1: 1-Click Auto-Select HY + Select Visible + Live Tallies */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={toggleSelectAllHy}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  allHyChecked
                    ? 'bg-violet-700 text-white'
                    : 'bg-violet-600 text-white hover:bg-violet-500'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {allHyChecked
                  ? `Deselect Term-1 Carryover (${detectedHyIds.size})`
                  : `Auto-Select Term-1 Carryover (${detectedHyIds.size})`}
              </button>
              <button
                type="button"
                onClick={toggleSelectVisible}
                disabled={visibleIds.length === 0}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                {allVisibleChecked
                  ? `Deselect Visible (${visibleIds.length})`
                  : `Select Visible (${visibleIds.length})`}
              </button>
              {checkedIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => setCheckedIds(new Set())}
                  className="rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  Clear ({checkedIds.size})
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums">
              <span className="font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                {stagedCompleted} Done
              </span>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span className="font-semibold text-violet-600 dark:text-violet-400 whitespace-nowrap">
                {stagedHyRev} Final Rev
              </span>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span className="font-semibold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                {stagedFreshPending} Fresh
              </span>
            </div>
          </div>

          {/* Row 2: Active Bulk Selection Action Bar (appears when 1+ chapters checked) */}
          {checkedIds.size > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-4 py-2.5">
              <span className="text-xs font-bold font-mono tabular-nums text-indigo-800 dark:text-indigo-200 whitespace-nowrap">
                {checkedIds.size} chapter{checkedIds.size === 1 ? '' : 's'} selected — Apply status:
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => applyStatusToChecked('Completed')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors whitespace-nowrap"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Mark Completed
                </button>
                <button
                  type="button"
                  onClick={() => applyStatusToChecked('Needs Revision')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 transition-colors whitespace-nowrap"
                >
                  <History className="h-3.5 w-3.5" />
                  Mark Final Revision
                </button>
                <button
                  type="button"
                  onClick={() => applyStatusToChecked('Pending')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Move to Pending
                </button>
              </div>
            </div>
          )}

          {actionFeedback && (
            <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300">
              {actionFeedback}
            </p>
          )}

          {/* Row 3: Search + Segmented Term / Status Filter */}
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="relative flex-1 max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search subject, chapter, or HY..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 p-1 self-start">
              {(
                [
                  { id: 'all', label: `All Final (${totalChapters})` },
                  { id: 'hy', label: `Term-1 Carryover (${detectedHyIds.size})` },
                  { id: 'term2', label: `Term-2 Fresh (${term2Count})` },
                  { id: 'hy_queue', label: `Final Rev Queue (${stagedHyRev})` },
                  { id: 'completed', label: `Done (${stagedCompleted})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterMode(tab.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                    filterMode === tab.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Grouped Subject Checklists */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {filteredSubjects.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                No matching chapters in this filter
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Try clearing your search or switching back to &ldquo;All&rdquo;.
              </p>
            </div>
          ) : (
            filteredSubjects.map(({ subject, chapters }) => {
              const visibleChapterIds = chapters.map((c) => c.id);
              const visibleHyChapterIds = chapters
                .filter((c) => detectedHyIds.has(c.id))
                .map((c) => c.id);
              const allSubjectVisibleChecked =
                visibleChapterIds.length > 0 &&
                visibleChapterIds.every((id) => checkedIds.has(id));
              const subjectDoneCount = subject.chapters.filter(
                (c) => getStatus(c.id) === 'Completed'
              ).length;
              const subjectHyRevCount = subject.chapters.filter(
                (c) => getStatus(c.id) === 'Needs Revision'
              ).length;

              return (
                <section
                  key={subject.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 overflow-hidden"
                >
                  {/* Subject Group Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-4 py-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: subject.color }}
                        aria-hidden="true"
                      />
                      <h3 className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                        {subject.name}
                      </h3>
                      <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                        · {getTierInfo(subject.tier).shortLabel}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs shrink-0">
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {subjectDoneCount}/{subject.chapters.length} done
                        {subjectHyRevCount > 0 && (
                          <span className="ml-1.5 text-violet-600 dark:text-violet-400">
                            · {subjectHyRevCount} HY rev
                          </span>
                        )}
                      </span>
                      {visibleHyChapterIds.length > 0 && filterMode !== 'hy' && (
                        <button
                          type="button"
                          onClick={() => toggleSelectSubjectIds(visibleHyChapterIds)}
                          className="font-semibold text-violet-600 dark:text-violet-400 hover:underline whitespace-nowrap"
                        >
                          Select HY ({visibleHyChapterIds.length})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleSelectSubjectIds(visibleChapterIds)}
                        className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
                      >
                        {allSubjectVisibleChecked ? 'Unselect Group' : 'Select Group'}
                      </button>
                    </div>
                  </div>

                  {/* Chapters */}
                  <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                    {chapters.map((ch) => {
                      const isSelected = checkedIds.has(ch.id);
                      const status = getStatus(ch.id);
                      const isHy = detectedHyIds.has(ch.id);

                      return (
                        <div
                          key={ch.id}
                          className={`flex flex-col gap-2.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between transition-colors ${
                            isSelected
                              ? 'bg-indigo-500/8 dark:bg-indigo-500/12'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={isSelected}
                            onClick={() => toggleCheckOne(ch.id)}
                            className="flex flex-1 items-center gap-3 min-w-0 text-left"
                          >
                            <span
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors duration-150 ${
                                isSelected
                                  ? 'border-indigo-600 bg-indigo-600 text-white'
                                  : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-transparent'
                              }`}
                            >
                              <Check className="h-3.5 w-3.5 stroke-[3]" />
                            </span>
                            <div className="min-w-0">
                              <p
                                className={`truncate text-sm transition-colors ${
                                  status === 'Completed'
                                    ? 'text-slate-500 dark:text-slate-400 line-through'
                                    : 'font-medium text-slate-900 dark:text-slate-100'
                                }`}
                              >
                                {ch.title}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                                <span
                                  className={
                                    isHy
                                      ? 'font-sans font-semibold text-violet-600 dark:text-violet-400'
                                      : 'font-sans text-slate-500 dark:text-slate-400'
                                  }
                                >
                                  {isHy ? 'Term-I / HY' : 'Term-2 Fresh'}
                                </span>
                                {' · '}
                                {ch.marksWeightage}M
                                {ch.status === 'Backlog' && status === 'Backlog' && (
                                  <span className="font-sans font-semibold text-rose-500">
                                    {' · Backlog'}
                                  </span>
                                )}
                              </p>
                            </div>
                          </button>

                          {/* Direct 3-State Inline Status Switch */}
                          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 self-end sm:self-auto shrink-0">
                            <button
                              type="button"
                              onClick={() => setRowStatus(ch.id, 'Pending')}
                              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                                status === 'Pending' || status === 'Backlog'
                                  ? 'bg-white dark:bg-slate-800 text-amber-700 dark:text-amber-300 shadow-sm'
                                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                              }`}
                            >
                              Pending
                            </button>
                            <button
                              type="button"
                              onClick={() => setRowStatus(ch.id, 'Needs Revision')}
                              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                                status === 'Needs Revision'
                                  ? 'bg-violet-600 text-white shadow-sm'
                                  : 'text-slate-500 dark:text-slate-400 hover:text-violet-700 dark:hover:text-violet-300'
                              }`}
                            >
                              HY Rev
                            </button>
                            <button
                              type="button"
                              onClick={() => setRowStatus(ch.id, 'Completed')}
                              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                                status === 'Completed'
                                  ? 'bg-emerald-600 text-white shadow-sm'
                                  : 'text-slate-500 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-300'
                              }`}
                            >
                              Done
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })
          )}
        </div>

        {/* Footer with Live Two-Phase Delta Preview */}
        <footer className="flex flex-col gap-3 border-t border-slate-200 dark:border-slate-800 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
            {totalChangedCount > 0 ? (
              <span>
                {changedToCompleted > 0 && (
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    +{changedToCompleted} Done
                  </span>
                )}
                {changedToCompleted > 0 && (changedToHyRev > 0 || changedToPending > 0) && ' · '}
                {changedToHyRev > 0 && (
                  <span className="font-semibold text-violet-600 dark:text-violet-400">
                    +{changedToHyRev} HY Rev
                  </span>
                )}
                {changedToHyRev > 0 && changedToPending > 0 && ' · '}
                {changedToPending > 0 && (
                  <span className="font-semibold text-amber-600 dark:text-amber-400">
                    +{changedToPending} Pending
                  </span>
                )}
                {' · '}
                {stagedFreshPending} Phase 1 Fresh left
              </span>
            ) : (
              <span>
                {stagedCompleted} Done · {stagedHyRev} HY Rev · {stagedFreshPending} Phase 1 Fresh
              </span>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors whitespace-nowrap"
            >
              <CheckCheck className="h-4 w-4" />
              Save &amp; Rebalance Plan
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
