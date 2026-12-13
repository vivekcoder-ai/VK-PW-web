import type { Chapter, Pt3PortionState, Subject, WeightageTier } from '../types';

export function getTodayISO(): string {
  const now = new Date();
  return formatLocalISO(now);
}

export function formatLocalISO(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysISO(baseISO: string, days: number): string {
  const [y, m, d] = baseISO.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  return formatLocalISO(dt);
}

export function diffDaysISO(fromISO: string, toISO: string): number {
  const [y1, m1, d1] = fromISO.split('-').map(Number);
  const [y2, m2, d2] = toISO.split('-').map(Number);
  const t1 = new Date(y1, (m1 || 1) - 1, d1 || 1).getTime();
  const t2 = new Date(y2, (m2 || 1) - 1, d2 || 1).getTime();
  return Math.round((t2 - t1) / (1000 * 60 * 60 * 24));
}

export function formatDisplayDate(iso: string): string {
  if (!iso) return 'Unscheduled';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

export function getNextSundayISO(fromISO: string = getTodayISO()): string {
  const [y, m, d] = fromISO.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const dayOfWeek = dt.getDay(); // 0 = Sun
  const daysUntilSunday = dayOfWeek === 0 ? 7 : 7 - dayOfWeek;
  dt.setDate(dt.getDate() + daysUntilSunday);
  return formatLocalISO(dt);
}

/**
 * Resolves the next upcoming occurrence of a calendar date (1-indexed month, day)
 * on or after fromISO (e.g. Jan 18 from Dec 2026 -> 2027-01-18).
 */
export function getNextUpcomingDateISO(
  month: number,
  day: number,
  fromISO: string = getTodayISO()
): string {
  const [y] = fromISO.split('-').map(Number);
  const year = y || new Date().getFullYear();
  const candidateThisYear = formatLocalISO(new Date(year, month - 1, day));
  if (candidateThisYear >= fromISO) {
    return candidateThisYear;
  }
  return formatLocalISO(new Date(year + 1, month - 1, day));
}

/**
 * Counts available non-Sunday study days between fromISO and toISO (mirrors Phase 1 scheduler).
 */
export function countStudyDaysBetween(fromISO: string, toISO: string): number {
  const rawDaysLeft = diffDaysISO(fromISO, toISO);
  if (rawDaysLeft <= 0) return 1;
  const totalSpan = rawDaysLeft > 2 ? rawDaysLeft - 1 : rawDaysLeft;
  let studyDays = 0;
  for (let i = 0; i < totalSpan; i++) {
    const candidate = addDaysISO(fromISO, i);
    const [y, m, d] = candidate.split('-').map(Number);
    const dow = new Date(y, (m || 1) - 1, d || 1).getDay();
    if (dow === 0 && totalSpan > 7) continue;
    studyDays++;
  }
  return Math.max(1, studyDays);
}

/**
 * Dynamically detects Term-1 / Half-Yearly (HY) carryover chapters explicitly included in the
 * Final Exam syllabus, using structured termOrigin metadata first and falling back to notes/title cues.
 */
export function isLikelyHyChapter(chapter: Chapter): boolean {
  if (chapter.termOrigin === 'Term-1 Carryover') return true;
  if (chapter.termOrigin === 'Term-2') return false;
  const combined = `${chapter.title} ${chapter.notes || ''}`;
  return /\b(term[-\s]?i\b|term[-\s]?1\b|half[-\s]?yearly|\bhy\b|carryover)/i.test(combined);
}

export const isFinalExamCarryoverChapter = isLikelyHyChapter;

export interface DynamicSyllabusAnalysis {
  total: number;
  pending: number;
  needsRevision: number;
  completed: number;
  backlog: number;
  studyDaysToGoal: number;
  freshDailyPace: string;
}

/**
 * Dynamically analyzes total chapter count, status distribution, and Phase 1 fresh pace
 * directly from the currently loaded syllabus data.
 */
export function analyzeSyllabusStatus(
  subjects: Subject[],
  examDateISO: string,
  todayISO: string = getTodayISO()
): DynamicSyllabusAnalysis {
  let total = 0;
  let pending = 0;
  let needsRevision = 0;
  let completed = 0;
  let backlog = 0;

  subjects.forEach((s) => {
    s.chapters.forEach((c) => {
      total++;
      if (c.status === 'Completed') completed++;
      else if (c.status === 'Needs Revision') needsRevision++;
      else if (c.status === 'Backlog') backlog++;
      else pending++;
    });
  });

  const studyDaysToGoal = countStudyDaysBetween(todayISO, examDateISO);
  const phase1Load = pending + backlog;
  const freshDailyPace =
    phase1Load > 0 ? (phase1Load / studyDaysToGoal).toFixed(1) : '0.0';

  return {
    total,
    pending,
    needsRevision,
    completed,
    backlog,
    studyDaysToGoal,
    freshDailyPace,
  };
}

/**
 * Deterministic fingerprint of current syllabus completion, HY revision state, & milestone dates
 * so UI detects when the cached Gemini analysis is out of date.
 */
export function computeAnalysisSnapshotKey(
  subjects: Subject[],
  pt3ExamDate: string,
  examDate: string
): string {
  const completedIds: string[] = [];
  const revisionIds: string[] = [];
  let backlogCount = 0;
  let totalCount = 0;
  subjects.forEach((s) => {
    s.chapters.forEach((c) => {
      totalCount++;
      if (c.status === 'Completed') completedIds.push(c.id);
      if (c.status === 'Needs Revision') revisionIds.push(c.id);
      if (c.status === 'Backlog') backlogCount++;
    });
  });
  completedIds.sort();
  revisionIds.sort();
  return `${totalCount}|${completedIds.length}|${revisionIds.length}|${backlogCount}|${pt3ExamDate}|${examDate}|${completedIds.join(',')}|${revisionIds.join(',')}`;
}

export function createInitialPt3PortionState(subjects: Subject[]): Pt3PortionState {
  const bySubject: Pt3PortionState['bySubject'] = {};
  subjects.forEach((s) => {
    bySubject[s.id] = {
      subjectId: s.id,
      status: 'tbd',
      examDate: '',
      chapterIds: [],
      customTopics: [],
      notes: '',
    };
  });
  return {
    dailyTargetChapters: 2,
    bySubject,
    lastUpdatedAt: new Date().toISOString(),
    aiPlan: null,
  };
}

export function getAllPt3ChapterIds(pt3Portion?: Pt3PortionState | null): Set<string> {
  const ids = new Set<string>();
  if (!pt3Portion?.bySubject) return ids;
  Object.values(pt3Portion.bySubject).forEach((entry) => {
    (entry?.chapterIds || []).forEach((id) => ids.add(id));
  });
  return ids;
}

export function computePt3SnapshotKey(
  pt3Portion: Pt3PortionState | undefined,
  pt3ExamDate: string,
  subjects: Subject[]
): string {
  const statusById = new Map<string, string>();
  subjects.forEach((s) => s.chapters.forEach((c) => statusById.set(c.id, c.status)));

  const entries = Object.values(pt3Portion?.bySubject || {})
    .sort((a, b) => a.subjectId.localeCompare(b.subjectId))
    .map((e) => {
      const chSig = [...(e.chapterIds || [])]
        .sort()
        .map((id) => `${id}:${statusById.get(id) || '?'}`)
        .join(',');
      const customSig = [...(e.customTopics || [])].sort().join(',');
      return `${e.subjectId}|${e.status}|${e.examDate || ''}|${chSig}|${customSig}|${e.notes || ''}`;
    })
    .join(';');

  return `${pt3ExamDate}|${pt3Portion?.dailyTargetChapters || 2}|${entries}`;
}

export function getTierInfo(tier: WeightageTier): {
  label: string;
  shortLabel: string;
  weeklyCadence: string;
  weight: number;
} {
  if (tier === 1) {
    return {
      label: 'Heavy Weightage (Tier 1)',
      shortLabel: 'Tier 1 · Heavy',
      weeklyCadence: '3–4 slots / week',
      weight: 4,
    };
  }
  if (tier === 2) {
    return {
      label: 'Medium Weightage (Tier 2)',
      shortLabel: 'Tier 2 · Medium',
      weeklyCadence: '2 slots / week',
      weight: 2,
    };
  }
  return {
    label: 'Light Weightage (Tier 3)',
    shortLabel: 'Tier 3 · Light',
    weeklyCadence: '1 slot / week',
    weight: 1,
  };
}

/**
 * Automatically converts any scheduled Pending chapter from a past date into Backlog.
 * Chapters marked "Needs Revision" (Phase 2 HY track) are intentionally excluded so
 * revision track chapters never clutter the urgent Backlog Killer alarm.
 */
export function detectOverdueBacklogs(subjects: Subject[], todayISO: string = getTodayISO()): Subject[] {
  return subjects.map((subject) => ({
    ...subject,
    chapters: subject.chapters.map((chapter) => {
      if (
        chapter.status === 'Pending' &&
        chapter.scheduledDate &&
        chapter.scheduledDate < todayISO
      ) {
        return { ...chapter, status: 'Backlog' as const };
      }
      return chapter;
    }),
  }));
}

/**
 * Two-Phase Dynamic Weighted Auto-Scheduler & Rebalancer:
 *
 * Phase 1 (Current Priority — Fresh Chapters ONLY):
 *   Distributes ONLY 'Pending' (and optionally 'Backlog') chapters across weekday study days
 *   between today and examDateISO using subject Tier weights (Heavy 4x, Medium 2x, Light 1x)
 *   with smooth interleaving so fresh untouched syllabus finishes cleanly first.
 *
 * Phase 2 (HY Fast-Revision Track — 'Needs Revision' Chapters):
 *   Schedules 'Needs Revision' chapters (ordered by highest marks weightage & Tier priority)
 *   onto dedicated weekend revision slots (Saturday/Sunday) plus post-Phase-1 / February
 *   revision sprint slots (or starting immediately today if 0 Pending chapters remain).
 */
export function autoScheduleChapters(
  subjects: Subject[],
  examDateISO: string,
  options: {
    includeBacklog?: boolean;
    startDateISO?: string;
    pt3PriorityChapterIds?: Set<string>;
    pt3ExamDateISO?: string;
  } = {}
): Subject[] {
  const todayISO = options.startDateISO || getTodayISO();
  const includeBacklog = options.includeBacklog ?? true;
  const pt3Ids = options.pt3PriorityChapterIds;
  const pt3ExamDateISO = options.pt3ExamDateISO;

  const rawDaysLeft = diffDaysISO(todayISO, examDateISO);
  const totalSpan = Math.max(1, rawDaysLeft > 2 ? rawDaysLeft - 1 : Math.max(1, rawDaysLeft));

  // Build Phase 1 weekday study dates (reserving Sundays when > 7 days left)
  const phase1Dates: string[] = [];
  const weekendDates: string[] = [];

  for (let i = 0; i < totalSpan; i++) {
    const candidate = addDaysISO(todayISO, i);
    const [y, m, d] = candidate.split('-').map(Number);
    const dow = new Date(y, (m || 1) - 1, d || 1).getDay();
    if (dow === 0 || dow === 6) {
      weekendDates.push(candidate);
    }
    if (dow === 0 && totalSpan > 7) continue;
    phase1Dates.push(candidate);
  }
  if (phase1Dates.length === 0) {
    phase1Dates.push(todayISO);
  }

  // ---- PHASE 0 (PT-4 Priority Window): If student entered PT-4 chapters, schedule them BEFORE pt3ExamDateISO first ----
  const pt3Assignment = new Map<string, string>();
  if (pt3Ids && pt3Ids.size > 0 && pt3ExamDateISO) {
    const pt3Candidates: Array<{ chapterId: string; tier: WeightageTier; marks: number }> = [];
    subjects.forEach((s) => {
      s.chapters.forEach((c) => {
        if (!pt3Ids.has(c.id)) return;
        if (c.status === 'Completed') return;
        pt3Candidates.push({
          chapterId: c.id,
          tier: s.tier,
          marks: c.marksWeightage || 0,
        });
      });
    });

    if (pt3Candidates.length > 0) {
      pt3Candidates.sort((a, b) => {
        if (a.tier !== b.tier) return a.tier - b.tier;
        return b.marks - a.marks;
      });

      const pt3DaysRaw = Math.max(1, diffDaysISO(todayISO, pt3ExamDateISO) - 1); // leave 1 revision buffer day before PT-4
      const pt3WindowDates: string[] = [];
      for (let i = 0; i < pt3DaysRaw; i++) {
        pt3WindowDates.push(addDaysISO(todayISO, i));
      }
      if (pt3WindowDates.length === 0) pt3WindowDates.push(todayISO);

      const perDay = Math.max(1, Math.ceil(pt3Candidates.length / pt3WindowDates.length));
      pt3Candidates.forEach((item, idx) => {
        const slotIdx = Math.min(pt3WindowDates.length - 1, Math.floor(idx / perDay));
        pt3Assignment.set(item.chapterId, pt3WindowDates[slotIdx]);
      });
    }
  }

  // ---- PHASE 1: Schedule ONLY non-PT-4 Pending (+ optional Backlog) chapters ----
  interface QueueBucket {
    subjectId: string;
    tier: WeightageTier;
    weight: number;
    score: number;
    chapters: Chapter[];
  }

  const phase1Buckets: QueueBucket[] = subjects
    .map((s) => {
      const eligible = s.chapters.filter(
        (c) =>
          !pt3Assignment.has(c.id) &&
          (c.status === 'Pending' || (includeBacklog && c.status === 'Backlog'))
      );
      return {
        subjectId: s.id,
        tier: s.tier,
        weight: getTierInfo(s.tier).weight,
        score: 0,
        chapters: [...eligible],
      };
    })
    .filter((b) => b.chapters.length > 0);

  const orderedPhase1Ids: string[] = [];
  let lastSubjectId: string | null = null;
  let lastTier: WeightageTier | null = null;

  while (phase1Buckets.some((b) => b.chapters.length > 0)) {
    const active = phase1Buckets.filter((b) => b.chapters.length > 0);
    for (const b of active) {
      b.score += b.weight;
    }

    active.sort((a, b) => {
      const aPenalty =
        (a.subjectId === lastSubjectId ? 3 : 0) +
        (a.tier === 1 && lastTier === 1 && active.some((x) => x.tier !== 1) ? 1.5 : 0);
      const bPenalty =
        (b.subjectId === lastSubjectId ? 3 : 0) +
        (b.tier === 1 && lastTier === 1 && active.some((x) => x.tier !== 1) ? 1.5 : 0);
      return b.score - bPenalty - (a.score - aPenalty);
    });

    const chosen = active[0];
    const nextChapter = chosen.chapters.shift();
    if (nextChapter) {
      orderedPhase1Ids.push(nextChapter.id);
      lastSubjectId = chosen.subjectId;
      lastTier = chosen.tier;
    }
    const totalWeight = active.reduce((sum, b) => sum + b.weight, 0);
    chosen.score -= totalWeight;
  }

  const phase1Assignment = new Map<string, string>();
  if (orderedPhase1Ids.length > 0) {
    const slotsPerDay = Math.max(1, Math.ceil(orderedPhase1Ids.length / phase1Dates.length));
    orderedPhase1Ids.forEach((chapterId, index) => {
      const dayIndex = Math.min(phase1Dates.length - 1, Math.floor(index / slotsPerDay));
      phase1Assignment.set(chapterId, phase1Dates[dayIndex]);
    });
  }

  // ---- PHASE 2: Schedule 'Needs Revision' (HY Studied) chapters ----
  const revisionCandidates: Array<{ chapterId: string; tier: WeightageTier; marks: number }> = [];
  subjects.forEach((s) => {
    s.chapters.forEach((c) => {
      if (c.status === 'Needs Revision') {
        revisionCandidates.push({
          chapterId: c.id,
          tier: s.tier,
          marks: c.marksWeightage || 0,
        });
      }
    });
  });

  // Highest blueprint priority first: Tier 1 -> Tier 2 -> Tier 3, then marksWeightage descending
  revisionCandidates.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier;
    return b.marks - a.marks;
  });

  const phase2Assignment = new Map<string, string>();
  if (revisionCandidates.length > 0) {
    const filteredRevision = revisionCandidates.filter((r) => !pt3Assignment.has(r.chapterId));
    const hasPhase1Remaining = orderedPhase1Ids.length > 0;
    const revisionDates: string[] = [];

    if (!hasPhase1Remaining) {
      // Phase 1 is 100% done! Schedule all HY revisions starting today through examDateISO (+ Feb buffer)
      for (let i = 0; i < Math.max(14, totalSpan); i++) {
        revisionDates.push(addDaysISO(todayISO, i));
      }
    } else {
      // Dedicated Weekend revision slots (Sat/Sun) during Phase 1, followed by Post-Phase-1 / Feb sprint days
      const seen = new Set<string>();
      weekendDates.forEach((d) => {
        if (!seen.has(d)) {
          seen.add(d);
          revisionDates.push(d);
        }
      });
      // Append 14 dedicated post-deadline (February) fast-revision sprint days for overflow
      for (let i = 1; i <= 14; i++) {
        const febDay = addDaysISO(examDateISO, i);
        if (!seen.has(febDay)) {
          seen.add(febDay);
          revisionDates.push(febDay);
        }
      }
    }

    // Assign up to 3 fast-revision chapters per weekend/revision slot (scaling up only if needed)
    const revPerSlot = Math.max(2, Math.ceil(filteredRevision.length / Math.max(1, revisionDates.length)));
    filteredRevision.forEach((item, idx) => {
      const slotIdx = Math.min(revisionDates.length - 1, Math.floor(idx / revPerSlot));
      phase2Assignment.set(item.chapterId, revisionDates[slotIdx]);
    });
  }

  return subjects.map((subject) => ({
    ...subject,
    chapters: subject.chapters.map((chapter) => {
      const pt3Date = pt3Assignment.get(chapter.id);
      if (pt3Date) {
        return {
          ...chapter,
          scheduledDate: pt3Date,
          status: chapter.status === 'Backlog' ? ('Pending' as const) : chapter.status,
        };
      }
      const p1Date = phase1Assignment.get(chapter.id);
      if (p1Date) {
        return {
          ...chapter,
          scheduledDate: p1Date,
          status: 'Pending' as const,
        };
      }
      const p2Date = phase2Assignment.get(chapter.id);
      if (p2Date) {
        return {
          ...chapter,
          scheduledDate: p2Date,
        };
      }
      return chapter;
    }),
  }));
}
