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

/**
 * Identifies the 6 Major DAV Class VII subjects that count toward the final exam percentage:
 * Mathematics, Science, Social Science (SST/SSC), English, Hindi, and Sanskrit.
 * Other subjects (Computer & AI, General Knowledge, Naitik/Dharma Shiksha, Art/Oral) are
 * Grade / Oral-only and do NOT affect the student's overall percentage.
 */
export function isMajorPercentageSubject(
  subject: Pick<Subject, 'id' | 'name' | 'tier'>
): boolean {
  const combined = `${subject.id} ${subject.name}`.toLowerCase();
  if (
    /(naitik|dharma|moral|computer|\bict\b|general\s*knowledge|\bgk\b|drawing|music|\bart\b|craft|physical\s*ed|supw)/i.test(
      combined
    )
  ) {
    return false;
  }
  if (
    /(math|science|social|\bsst\b|\bssc\b|english|\beng\b|hindi|sanskrit|\bsans\b)/i.test(
      combined
    )
  ) {
    return true;
  }
  return subject.tier !== 3;
}

export interface DynamicSyllabusAnalysis {
  total: number;
  pending: number;
  needsRevision: number;
  completed: number;
  backlog: number;
  studyDaysToGoal: number;
  freshDailyPace: string;
  majorTotal: number;
  majorPending: number;
  majorNeedsRevision: number;
  majorCompleted: number;
  majorBacklog: number;
  majorCompletionPct: number;
  majorFreshDailyPace: string;
  gradeOnlyTotal: number;
  gradeOnlyCompleted: number;
}

/**
 * Dynamically analyzes total chapter count, status distribution, and Phase 1 fresh pace
 * directly from the currently loaded syllabus data, separating Major 6 (% counting)
 * subjects from Grade / Oral-only subjects.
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

  let majorTotal = 0;
  let majorPending = 0;
  let majorNeedsRevision = 0;
  let majorCompleted = 0;
  let majorBacklog = 0;

  let gradeOnlyTotal = 0;
  let gradeOnlyCompleted = 0;

  subjects.forEach((s) => {
    const isMajor = isMajorPercentageSubject(s);
    s.chapters.forEach((c) => {
      total++;
      if (isMajor) {
        majorTotal++;
      } else {
        gradeOnlyTotal++;
      }

      if (c.status === 'Completed') {
        completed++;
        if (isMajor) majorCompleted++;
        else gradeOnlyCompleted++;
      } else if (c.status === 'Needs Revision') {
        needsRevision++;
        if (isMajor) majorNeedsRevision++;
      } else if (c.status === 'Backlog') {
        backlog++;
        if (isMajor) majorBacklog++;
      } else {
        pending++;
        if (isMajor) majorPending++;
      }
    });
  });

  const studyDaysToGoal = countStudyDaysBetween(todayISO, examDateISO);
  const phase1Load = pending + backlog;
  const freshDailyPace =
    phase1Load > 0 ? (phase1Load / studyDaysToGoal).toFixed(1) : '0.0';

  const majorPhase1Load = majorPending + majorBacklog;
  const majorFreshDailyPace =
    majorPhase1Load > 0 ? (majorPhase1Load / studyDaysToGoal).toFixed(1) : '0.0';
  const majorCompletionPct =
    majorTotal > 0 ? Math.round((majorCompleted / majorTotal) * 100) : 0;

  return {
    total,
    pending,
    needsRevision,
    completed,
    backlog,
    studyDaysToGoal,
    freshDailyPace,
    majorTotal,
    majorPending,
    majorNeedsRevision,
    majorCompleted,
    majorBacklog,
    majorCompletionPct,
    majorFreshDailyPace,
    gradeOnlyTotal,
    gradeOnlyCompleted,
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

/**
 * Computes the PT-4 syllabus completion cutoff date so the student always gets dedicated
 * revision days before `pt3ExamDateISO` (e.g. for an 18 Jan PT-4 exam, finishes by 13 Jan —
 * right inside the 10–15 Jan window — leaving 14–17 Jan purely for PT-4 revision).
 */
export function getPt4CompletionDeadlineISO(
  pt3ExamDateISO?: string,
  todayISO: string = getTodayISO()
): string | null {
  if (!pt3ExamDateISO) return null;
  const daysLeft = diffDaysISO(todayISO, pt3ExamDateISO);
  if (daysLeft <= 1) return todayISO;
  let revisionBufferDays = 1;
  if (daysLeft >= 10) {
    revisionBufferDays = 5;
  } else if (daysLeft >= 6) {
    revisionBufferDays = 3;
  }
  const cutoff = addDaysISO(pt3ExamDateISO, -revisionBufferDays);
  return cutoff < todayISO ? todayISO : cutoff;
}

export function isPt4RevisionBufferDate(
  dateISO: string,
  pt3ExamDateISO?: string,
  todayISO: string = getTodayISO()
): boolean {
  const cutoff = getPt4CompletionDeadlineISO(pt3ExamDateISO, todayISO);
  if (!cutoff || !pt3ExamDateISO) return false;
  return dateISO > cutoff && dateISO < pt3ExamDateISO;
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
 * Sorts a day's agenda entries so PT-4 Priority chapters always appear first,
 * followed by incomplete chapters before completed ones, preserving relative subject balance.
 */
export function sortAgendaWithPt4Priority<T extends { subject: Subject; chapter: Chapter }>(
  entries: T[],
  pt4ChapterIds: Set<string>
): T[] {
  return [...entries].sort((a, b) => {
    const aPt4 = pt4ChapterIds.has(a.chapter.id) ? 0 : 1;
    const bPt4 = pt4ChapterIds.has(b.chapter.id) ? 0 : 1;
    if (aPt4 !== bPt4) return aPt4 - bPt4;

    const aMajor = isMajorPercentageSubject(a.subject) ? 0 : 1;
    const bMajor = isMajorPercentageSubject(b.subject) ? 0 : 1;
    if (aMajor !== bMajor) return aMajor - bMajor;

    const aDone = a.chapter.status === 'Completed' ? 1 : 0;
    const bDone = b.chapter.status === 'Completed' ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;

    return 0;
  });
}

interface WeightedQueueBucket {
  subjectId: string;
  tier: WeightageTier;
  weight: number;
  score: number;
  chapters: Chapter[];
}

/**
 * Interleaves chapters across subjects using Tier weights (Heavy 4x, Medium 2x, Light 1x)
 * while penalizing consecutive same-subject or back-to-back Heavy Tier 1 slots to avoid burnout.
 */
function interleaveSubjectsByTier(
  subjects: Subject[],
  filterChapter: (chapter: Chapter, subject: Subject) => boolean,
  sortWithinSubject?: (a: Chapter, b: Chapter) => number
): string[] {
  const buckets: WeightedQueueBucket[] = subjects
    .map((s) => {
      const eligible = s.chapters.filter((c) => filterChapter(c, s));
      if (sortWithinSubject) {
        eligible.sort(sortWithinSubject);
      }
      return {
        subjectId: s.id,
        tier: s.tier,
        weight: getTierInfo(s.tier).weight,
        score: 0,
        chapters: [...eligible],
      };
    })
    .filter((b) => b.chapters.length > 0);

  const orderedIds: string[] = [];
  let lastSubjectId: string | null = null;
  let lastTier: WeightageTier | null = null;

  while (buckets.some((b) => b.chapters.length > 0)) {
    const active = buckets.filter((b) => b.chapters.length > 0);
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
      orderedIds.push(nextChapter.id);
      lastSubjectId = chosen.subjectId;
      lastTier = chosen.tier;
    }
    const totalWeight = active.reduce((sum, b) => sum + b.weight, 0);
    chosen.score -= totalWeight;
  }

  return orderedIds;
}

/**
 * PT-4 First + Two-Phase Dynamic Weighted Auto-Scheduler & Rebalancer:
 *
 * Phase 0 (PT-4 Top Priority):
 *   All pending chapters tagged under "PT-4 Portion" are scheduled FIRST starting today,
 *   balanced across Heavy (Tier 1), Medium (Tier 2), and Light (Tier 3) subjects,
 *   finishing before pt3ExamDateISO ahead of non-PT-4 annual chapters.
 *
 * Phase 1 (Remaining Fresh Annual Chapters):
 *   Distributes non-PT-4 'Pending' (and optionally 'Backlog') chapters across study days
 *   strictly AFTER the PT-4 priority window finishes, interleaved by subject Tier weights.
 *
 * Phase 2 (HY Fast-Revision Track — 'Needs Revision' Chapters):
 *   Schedules remaining non-PT-4 'Needs Revision' chapters onto dedicated weekend
 *   revision slots (Saturday/Sunday) plus post-Phase-1 / February revision sprint slots.
 */
export function autoScheduleChapters(
  subjects: Subject[],
  examDateISO: string,
  options: {
    includeBacklog?: boolean;
    startDateISO?: string;
    pt3PriorityChapterIds?: Set<string>;
    pt3ExamDateISO?: string;
    pt3DailyTarget?: number;
  } = {}
): Subject[] {
  const todayISO = options.startDateISO || getTodayISO();
  const includeBacklog = options.includeBacklog ?? true;
  const pt3Ids = options.pt3PriorityChapterIds;
  const pt3ExamDateISO = options.pt3ExamDateISO;
  const desiredPt3DailyPace = Math.max(1, options.pt3DailyTarget || 2);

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

  // ---- PHASE 0 (PT-4 Top Priority Window): Finish all PT-4 chapters before the revision buffer ----
  // Major 6 percentage subjects (Maths, Science, SST, English, Hindi, Sanskrit) strictly lead PT-4 slots.
  const pt3Assignment = new Map<string, string>();
  let lastPt3DateISO: string | null = null;
  const pt4CutoffISO = getPt4CompletionDeadlineISO(pt3ExamDateISO, todayISO);

  if (pt3Ids && pt3Ids.size > 0) {
    const orderedMajorPt3Ids = interleaveSubjectsByTier(
      subjects,
      (c, s) =>
        isMajorPercentageSubject(s) &&
        pt3Ids.has(c.id) &&
        c.status !== 'Completed' &&
        (includeBacklog || c.status !== 'Backlog'),
      (a, b) => (b.marksWeightage || 0) - (a.marksWeightage || 0)
    );
    const orderedMinorPt3Ids = interleaveSubjectsByTier(
      subjects,
      (c, s) =>
        !isMajorPercentageSubject(s) &&
        pt3Ids.has(c.id) &&
        c.status !== 'Completed' &&
        (includeBacklog || c.status !== 'Backlog'),
      (a, b) => (b.marksWeightage || 0) - (a.marksWeightage || 0)
    );
    const orderedPt3Ids = [...orderedMajorPt3Ids, ...orderedMinorPt3Ids];

    if (orderedPt3Ids.length > 0) {
      const pt3WindowDates: string[] = [];
      // Reserve a dedicated pre-PT-4 revision buffer (5 days when >=10 days left, e.g. finish by 13 Jan for 18 Jan exam)
      const pt3DaysRaw = pt4CutoffISO
        ? Math.max(1, diffDaysISO(todayISO, pt4CutoffISO) + 1)
        : Math.max(1, Math.ceil(orderedPt3Ids.length / desiredPt3DailyPace));

      for (let i = 0; i < pt3DaysRaw; i++) {
        pt3WindowDates.push(addDaysISO(todayISO, i));
      }
      if (pt3WindowDates.length === 0) pt3WindowDates.push(todayISO);

      // Pack PT-4 chapters at desiredPt3DailyPace (or faster if needed to finish by pt4CutoffISO)
      // so all PT-4 syllabus finishes within the 10–15 Jan revision cutoff!
      const minRequiredPerDay = Math.ceil(orderedPt3Ids.length / pt3WindowDates.length);
      const perDay = Math.max(desiredPt3DailyPace, minRequiredPerDay);

      for (let idx = 0; idx < orderedPt3Ids.length; idx++) {
        const chapterId = orderedPt3Ids[idx];
        const slotIdx = Math.min(pt3WindowDates.length - 1, Math.floor(idx / perDay));
        const assignedDate = pt3WindowDates[slotIdx];
        pt3Assignment.set(chapterId, assignedDate);
        if (!lastPt3DateISO || assignedDate > lastPt3DateISO) {
          lastPt3DateISO = assignedDate;
        }
      }
    }
  }

  const isProtectedPt4RevisionOrExamDay = (d: string): boolean => {
    if (!pt3Ids || pt3Ids.size === 0 || !pt4CutoffISO || !pt3ExamDateISO) return false;
    return d > pt4CutoffISO && d <= pt3ExamDateISO;
  };

  // ---- PHASE 1 (Major 6 Percentage Subjects First): Schedule non-PT-4 Major Pending (+ optional Backlog) chapters ----
  // Grade / Oral-only subjects (Computer, GK, Naitik Shiksha) do NOT steal weekday slots from Major 6 subjects;
  // they are scheduled separately on light weekend/oral slots (or after Major 6 finish).
  const orderedMajorPhase1Ids = interleaveSubjectsByTier(
    subjects,
    (c, s) =>
      isMajorPercentageSubject(s) &&
      !pt3Assignment.has(c.id) &&
      (c.status === 'Pending' || (includeBacklog && c.status === 'Backlog'))
  );
  const orderedGradeOnlyPhase1Ids = interleaveSubjectsByTier(
    subjects,
    (c, s) =>
      !isMajorPercentageSubject(s) &&
      !pt3Assignment.has(c.id) &&
      (c.status === 'Pending' || (includeBacklog && c.status === 'Backlog'))
  );

  const phase1Assignment = new Map<string, string>();
  const resolvedLastPt3Date: string | null = lastPt3DateISO;

  if (orderedMajorPhase1Ids.length > 0) {
    let availablePhase1Dates = phase1Dates;
    if (resolvedLastPt3Date) {
      const afterPt3AndBuffer = phase1Dates.filter(
        (d) => d > resolvedLastPt3Date && !isProtectedPt4RevisionOrExamDay(d)
      );
      if (afterPt3AndBuffer.length > 0) {
        availablePhase1Dates = afterPt3AndBuffer;
      } else {
        const afterPt3 = phase1Dates.filter((d) => d > resolvedLastPt3Date);
        if (afterPt3.length > 0) {
          availablePhase1Dates = afterPt3;
        } else {
          availablePhase1Dates = [
            addDaysISO(
              pt3ExamDateISO && pt3ExamDateISO > resolvedLastPt3Date
                ? pt3ExamDateISO
                : resolvedLastPt3Date,
              1
            ),
          ];
        }
      }
    }

    const slotsPerDay = Math.max(
      1,
      Math.ceil(orderedMajorPhase1Ids.length / availablePhase1Dates.length)
    );
    orderedMajorPhase1Ids.forEach((chapterId, index) => {
      const dayIndex = Math.min(
        availablePhase1Dates.length - 1,
        Math.floor(index / slotsPerDay)
      );
      phase1Assignment.set(chapterId, availablePhase1Dates[dayIndex]);
    });
  }

  // Schedule Grade / Oral-only pending chapters onto light weekend / oral catch-up slots
  // so weekday energy stays 100% focused on the 6 Major percentage subjects.
  if (orderedGradeOnlyPhase1Ids.length > 0) {
    const gradeDates: string[] = [];
    if (orderedMajorPhase1Ids.length === 0 && pt3Assignment.size === 0) {
      gradeDates.push(...phase1Dates);
    } else {
      weekendDates.forEach((d) => {
        if (resolvedLastPt3Date && d <= resolvedLastPt3Date) return;
        if (isProtectedPt4RevisionOrExamDay(d)) return;
        gradeDates.push(d);
      });
      if (gradeDates.length === 0) {
        for (let i = 1; i <= 7; i++) {
          const fallbackDay = addDaysISO(examDateISO, i);
          gradeDates.push(fallbackDay);
        }
      }
    }
    const gradePerSlot = Math.max(
      1,
      Math.ceil(orderedGradeOnlyPhase1Ids.length / Math.max(1, gradeDates.length))
    );
    orderedGradeOnlyPhase1Ids.forEach((chapterId, idx) => {
      const slotIdx = Math.min(gradeDates.length - 1, Math.floor(idx / gradePerSlot));
      phase1Assignment.set(chapterId, gradeDates[slotIdx]);
    });
  }

  const orderedPhase1Ids = [...orderedMajorPhase1Ids, ...orderedGradeOnlyPhase1Ids];

  // ---- PHASE 2: Schedule remaining non-PT-4 'Needs Revision' (HY Studied) chapters ----
  const revisionCandidates: Array<{ chapterId: string; tier: WeightageTier; marks: number }> = [];
  subjects.forEach((s) => {
    s.chapters.forEach((c) => {
      if (c.status === 'Needs Revision' && !pt3Assignment.has(c.id)) {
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
    const hasPhase1Remaining = orderedPhase1Ids.length > 0 || pt3Assignment.size > 0;
    const revisionDates: string[] = [];

    if (!hasPhase1Remaining) {
      // Phase 0 & Phase 1 are 100% done! Schedule all HY revisions starting today through examDateISO (+ Feb buffer)
      for (let i = 0; i < Math.max(14, totalSpan); i++) {
        revisionDates.push(addDaysISO(todayISO, i));
      }
    } else {
      // Dedicated Weekend revision slots (Sat/Sun) after PT-4, followed by Post-Phase-1 / Feb sprint days
      const seen = new Set<string>();
      weekendDates.forEach((d) => {
        if (lastPt3DateISO && d <= lastPt3DateISO) return;
        if (isProtectedPt4RevisionOrExamDay(d)) return;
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
      if (revisionDates.length === 0) {
        revisionDates.push(addDaysISO(lastPt3DateISO || todayISO, 1));
      }
    }

    // Assign up to 3 fast-revision chapters per weekend/revision slot (scaling up only if needed)
    const revPerSlot = Math.max(
      2,
      Math.ceil(revisionCandidates.length / Math.max(1, revisionDates.length))
    );
    revisionCandidates.forEach((item, idx) => {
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

export interface SkipRescheduleResult {
  subjects: Subject[];
  skippedChapterTitle: string;
  skippedSubjectName: string;
  rescheduledDate: string;
  isWeekendSlot: boolean;
  pulledChapter: {
    subjectName: string;
    chapterTitle: string;
    isPt4: boolean;
    fromDate: string;
  } | null;
}

/**
 * Removes a chapter from the given agenda date (`fromDateISO`), automatically pulls the
 * next highest-priority pending chapter (strongly favoring PT-4 Portion and subject/tier
 * balance) into `fromDateISO`, and smoothly places the skipped chapter on the earliest
 * available future day or weekend slot without overloading daily study targets.
 */
export function skipAndRescheduleChapter(
  subjects: Subject[],
  subjectId: string,
  chapterId: string,
  options: {
    fromDateISO?: string;
    examDateISO: string;
    pt3PriorityChapterIds?: Set<string>;
    pt3ExamDateISO?: string;
    pt3DailyTarget?: number;
  }
): SkipRescheduleResult | null {
  const todayISO = getTodayISO();
  const pt4Ids = options.pt3PriorityChapterIds || new Set<string>();
  const dailyTarget = Math.max(2, options.pt3DailyTarget || 2);

  const sourceSubject = subjects.find((s) => s.id === subjectId);
  const skippedChapter = sourceSubject?.chapters.find((c) => c.id === chapterId);
  if (!sourceSubject || !skippedChapter) return null;

  const fromDateISO = options.fromDateISO || skippedChapter.scheduledDate || todayISO;

  // Remaining incomplete chapters staying on `fromDateISO` after skipping this chapter
  const remainingOnDay: Array<{ subject: Subject; chapter: Chapter }> = [];
  subjects.forEach((s) => {
    s.chapters.forEach((c) => {
      if (
        c.id !== chapterId &&
        c.scheduledDate === fromDateISO &&
        c.status !== 'Completed'
      ) {
        remainingOnDay.push({ subject: s, chapter: c });
      }
    });
  });

  const remainingSubjectIds = new Set(remainingOnDay.map((e) => e.subject.id));
  const hasHeavyOnDay = remainingOnDay.some((e) => e.subject.tier === 1);

  // Step 1: Select the next highest-priority pending chapter to pull into `fromDateISO`
  interface Candidate {
    subject: Subject;
    chapter: Chapter;
    isPt4: boolean;
    isMajor: boolean;
    isFresh: boolean;
    sameSubjectClash: boolean;
    heavyBurnout: boolean;
    isUrgentBacklogOrHard: boolean;
  }

  const candidates: Candidate[] = [];
  subjects.forEach((s) => {
    const isMajor = isMajorPercentageSubject(s);
    s.chapters.forEach((c) => {
      if (c.id === chapterId) return;
      if (c.status === 'Completed') return;
      if (c.scheduledDate === fromDateISO) return;
      // When rescheduling a future day in the 7-day view, avoid stealing upcoming earlier-day
      // classes (today .. fromDateISO - 1) unless they are overdue Backlog.
      if (
        fromDateISO > todayISO &&
        c.status !== 'Backlog' &&
        c.scheduledDate &&
        c.scheduledDate >= todayISO &&
        c.scheduledDate < fromDateISO
      ) {
        return;
      }

      candidates.push({
        subject: s,
        chapter: c,
        isPt4: pt4Ids.has(c.id),
        isMajor,
        isFresh: c.status === 'Pending' || c.status === 'Backlog',
        sameSubjectClash: remainingSubjectIds.has(s.id),
        heavyBurnout: hasHeavyOnDay && s.tier === 1,
        isUrgentBacklogOrHard: c.status === 'Backlog' || Boolean(c.isHard),
      });
    });
  });

  candidates.sort((a, b) => {
    // 1. PT-4 Portion chapters strictly first
    if (a.isPt4 !== b.isPt4) return a.isPt4 ? -1 : 1;
    // 2. Major 6 percentage subjects ahead of Grade / Oral-only subjects
    if (a.isMajor !== b.isMajor) return a.isMajor ? -1 : 1;
    // 3. Fresh Pending/Backlog chapters before Needs Revision
    if (a.isFresh !== b.isFresh) return a.isFresh ? -1 : 1;
    // 4. Avoid duplicate subject on the same day when another subject is available
    if (a.sameSubjectClash !== b.sameSubjectClash) return a.sameSubjectClash ? 1 : -1;
    // 5. Balance Heavy vs Medium/Light if Today already has a Heavy (Tier 1) slot
    if (a.heavyBurnout !== b.heavyBurnout) return a.heavyBurnout ? 1 : -1;
    // 6. Backlog or Hard-flagged chapters get a priority boost
    if (a.isUrgentBacklogOrHard !== b.isUrgentBacklogOrHard) {
      return a.isUrgentBacklogOrHard ? -1 : 1;
    }
    // 7. Earlier scheduled date first (pulling smoothly from the next day in the queue)
    const aDate = a.chapter.scheduledDate || '9999-12-31';
    const bDate = b.chapter.scheduledDate || '9999-12-31';
    if (aDate !== bDate) return aDate.localeCompare(bDate);
    // 8. Higher-tier subject first when no Heavy subject is on the day yet
    if (a.subject.tier !== b.subject.tier) return a.subject.tier - b.subject.tier;
    // 9. Higher marks weightage tie-breaker
    return (b.chapter.marksWeightage || 0) - (a.chapter.marksWeightage || 0);
  });

  const chosen = candidates[0] || null;

  // Step 2: Count incomplete chapters & subjects per future date AFTER pulling `chosen`
  // so a slot vacated on tomorrow (or another day) is immediately eligible for the skipped chapter.
  const countByDate = new Map<string, number>();
  const subjectsByDate = new Map<string, Set<string>>();

  subjects.forEach((s) => {
    s.chapters.forEach((c) => {
      if (c.id === chapterId) return;
      if (chosen && c.id === chosen.chapter.id) return;
      if (c.status === 'Completed') return;
      if (!c.scheduledDate) return;
      countByDate.set(c.scheduledDate, (countByDate.get(c.scheduledDate) || 0) + 1);
      let subSet = subjectsByDate.get(c.scheduledDate);
      if (!subSet) {
        subSet = new Set<string>();
        subjectsByDate.set(c.scheduledDate, subSet);
      }
      subSet.add(s.id);
    });
  });

  const horizonDays = Math.min(
    60,
    Math.max(14, diffDaysISO(fromDateISO, options.examDateISO || addDaysISO(fromDateISO, 14)))
  );
  const candidateDates: string[] = [];
  for (let i = 1; i <= horizonDays; i++) {
    candidateDates.push(addDaysISO(fromDateISO, i));
  }

  const isWeekendISO = (iso: string): boolean => {
    const [y, m, d] = iso.split('-').map(Number);
    const dow = new Date(y, (m || 1) - 1, d || 1).getDay();
    return dow === 0 || dow === 6;
  };

  const pickBestDate = (dates: string[], capacity: number): string | null => {
    if (dates.length === 0) return null;
    // Pass 1: earliest date under daily capacity without same-subject clash
    const ideal = dates.find(
      (d) =>
        (countByDate.get(d) || 0) < capacity &&
        !(subjectsByDate.get(d)?.has(subjectId))
    );
    if (ideal) return ideal;
    // Pass 2: earliest date under daily capacity
    const open = dates.find((d) => (countByDate.get(d) || 0) < capacity);
    if (open) return open;
    return null;
  };

  const isSkippedPt4 = pt4Ids.has(chapterId);
  const isSkippedRevision = skippedChapter.status === 'Needs Revision';

  let rescheduledDate: string | null = null;

  // Priority A: If skipped chapter is PT-4, keep it on or before the PT-4 revision cutoff
  // (e.g., 13 Jan for an 18 Jan exam) so pre-PT-4 revision days stay protected
  if (isSkippedPt4 && options.pt3ExamDateISO && options.pt3ExamDateISO > fromDateISO) {
    const pt4Cutoff = getPt4CompletionDeadlineISO(options.pt3ExamDateISO, todayISO);
    const beforeCutoffDates =
      pt4Cutoff && pt4Cutoff > fromDateISO
        ? candidateDates.filter((d) => d <= pt4Cutoff)
        : candidateDates.filter((d) => d < options.pt3ExamDateISO!);
    rescheduledDate = pickBestDate(beforeCutoffDates, dailyTarget);
    if (!rescheduledDate && beforeCutoffDates.length > 0) {
      // Pick the lightest day on or before the PT-4 revision cutoff (preferring no same-subject clash)
      rescheduledDate = [...beforeCutoffDates].sort((a, b) => {
        const diff = (countByDate.get(a) || 0) - (countByDate.get(b) || 0);
        if (diff !== 0) return diff;
        const aClash = subjectsByDate.get(a)?.has(subjectId) ? 1 : 0;
        const bClash = subjectsByDate.get(b)?.has(subjectId) ? 1 : 0;
        if (aClash !== bClash) return aClash - bClash;
        return a.localeCompare(b);
      })[0];
    }
  }

  // Priority B: If skipped chapter is Phase 2 HY Revision (non-PT-4), prefer the next open weekend slot
  if (!rescheduledDate && isSkippedRevision) {
    const weekendCandidates = candidateDates.filter(isWeekendISO);
    rescheduledDate = pickBestDate(weekendCandidates, Math.max(3, dailyTarget));
  }

  // Priority C: Earliest open day or weekend slot across the lookahead window
  if (!rescheduledDate) {
    rescheduledDate = pickBestDate(candidateDates, dailyTarget);
  }

  // Fallback: earliest day with the minimum scheduled chapter count
  if (!rescheduledDate) {
    rescheduledDate =
      [...candidateDates].sort((a, b) => {
        const diff = (countByDate.get(a) || 0) - (countByDate.get(b) || 0);
        if (diff !== 0) return diff;
        const aClash = subjectsByDate.get(a)?.has(subjectId) ? 1 : 0;
        const bClash = subjectsByDate.get(b)?.has(subjectId) ? 1 : 0;
        if (aClash !== bClash) return aClash - bClash;
        return a.localeCompare(b);
      })[0] || addDaysISO(fromDateISO, 1);
  }

  const nextSubjects = subjects.map((s) => ({
    ...s,
    chapters: s.chapters.map((c) => {
      if (s.id === subjectId && c.id === chapterId) {
        return {
          ...c,
          scheduledDate: rescheduledDate!,
          status: c.status === 'Backlog' ? ('Pending' as const) : c.status,
        };
      }
      if (chosen && s.id === chosen.subject.id && c.id === chosen.chapter.id) {
        return {
          ...c,
          scheduledDate: fromDateISO,
          status: c.status === 'Backlog' ? ('Pending' as const) : c.status,
        };
      }
      return c;
    }),
  }));

  return {
    subjects: nextSubjects,
    skippedChapterTitle: skippedChapter.title,
    skippedSubjectName: sourceSubject.name,
    rescheduledDate,
    isWeekendSlot: isWeekendISO(rescheduledDate),
    pulledChapter: chosen
      ? {
          subjectName: chosen.subject.name,
          chapterTitle: chosen.chapter.title,
          isPt4: chosen.isPt4,
          fromDate: chosen.chapter.scheduledDate,
        }
      : null,
  };
}

export interface RemoveRescheduleResult {
  subjects: Subject[];
  removedChapterTitle: string;
  removedSubjectName: string;
  rescheduledDate: string;
  isWeekendSlot: boolean;
}

export interface ClearDayRescheduleEntry {
  subjectId: string;
  subjectName: string;
  chapterId: string;
  chapterTitle: string;
  rescheduledDate: string;
  isWeekendSlot: boolean;
}

export interface ClearDayRescheduleResult {
  subjects: Subject[];
  moved: ClearDayRescheduleEntry[];
}

/**
 * Finds the next available future date after `fromDateISO` for a chapter being moved off
 * a day, respecting the PT-4 pre-exam revision buffer cutoff, Major 6 vs Grade/Oral balance,
 * daily study capacity, and same-subject clash avoidance.
 */
function findNextFreeFutureDate(
  subjects: Subject[],
  sourceSubject: Subject,
  chapter: Chapter,
  fromDateISO: string,
  options: {
    examDateISO: string;
    pt3PriorityChapterIds?: Set<string>;
    pt3ExamDateISO?: string;
    pt3DailyTarget?: number;
  }
): { rescheduledDate: string; isWeekendSlot: boolean } {
  const todayISO = getTodayISO();
  const pt4Ids = options.pt3PriorityChapterIds || new Set<string>();
  const dailyTarget = Math.max(2, options.pt3DailyTarget || 2);
  const subjectId = sourceSubject.id;

  const countByDate = new Map<string, number>();
  const subjectsByDate = new Map<string, Set<string>>();

  subjects.forEach((s) => {
    s.chapters.forEach((c) => {
      if (c.id === chapter.id) return;
      if (c.status === 'Completed') return;
      if (!c.scheduledDate) return;
      countByDate.set(c.scheduledDate, (countByDate.get(c.scheduledDate) || 0) + 1);
      let subSet = subjectsByDate.get(c.scheduledDate);
      if (!subSet) {
        subSet = new Set<string>();
        subjectsByDate.set(c.scheduledDate, subSet);
      }
      subSet.add(s.id);
    });
  });

  const horizonDays = Math.min(
    60,
    Math.max(14, diffDaysISO(fromDateISO, options.examDateISO || addDaysISO(fromDateISO, 14)))
  );
  const candidateDates: string[] = [];
  for (let i = 1; i <= horizonDays; i++) {
    candidateDates.push(addDaysISO(fromDateISO, i));
  }

  const isWeekendISO = (iso: string): boolean => {
    const [y, m, d] = iso.split('-').map(Number);
    const dow = new Date(y, (m || 1) - 1, d || 1).getDay();
    return dow === 0 || dow === 6;
  };

  const pickBestDate = (dates: string[], capacity: number): string | null => {
    if (dates.length === 0) return null;
    // Pass 1: earliest date under daily capacity without same-subject clash
    const ideal = dates.find(
      (d) =>
        (countByDate.get(d) || 0) < capacity &&
        !(subjectsByDate.get(d)?.has(subjectId))
    );
    if (ideal) return ideal;
    // Pass 2: earliest date under daily capacity
    const open = dates.find((d) => (countByDate.get(d) || 0) < capacity);
    if (open) return open;
    return null;
  };

  const isPt4 = pt4Ids.has(chapter.id);
  const isMajor = isMajorPercentageSubject(sourceSubject);
  const isRevision = chapter.status === 'Needs Revision';

  let rescheduledDate: string | null = null;

  // Priority A: PT-4 chapter stays on or before the pre-PT-4 revision cutoff (e.g., 13 Jan)
  if (isPt4 && options.pt3ExamDateISO && options.pt3ExamDateISO > fromDateISO) {
    const pt4Cutoff = getPt4CompletionDeadlineISO(options.pt3ExamDateISO, todayISO);
    const beforeCutoffDates =
      pt4Cutoff && pt4Cutoff > fromDateISO
        ? candidateDates.filter((d) => d <= pt4Cutoff)
        : candidateDates.filter((d) => d < options.pt3ExamDateISO!);
    const preferredPool = !isMajor
      ? beforeCutoffDates.filter(isWeekendISO)
      : beforeCutoffDates;
    rescheduledDate =
      pickBestDate(preferredPool, dailyTarget) ||
      pickBestDate(beforeCutoffDates, dailyTarget);
    if (!rescheduledDate && beforeCutoffDates.length > 0) {
      rescheduledDate = [...beforeCutoffDates].sort((a, b) => {
        const diff = (countByDate.get(a) || 0) - (countByDate.get(b) || 0);
        if (diff !== 0) return diff;
        const aClash = subjectsByDate.get(a)?.has(subjectId) ? 1 : 0;
        const bClash = subjectsByDate.get(b)?.has(subjectId) ? 1 : 0;
        if (aClash !== bClash) return aClash - bClash;
        return a.localeCompare(b);
      })[0];
    }
  }

  // Priority B: Grade/Oral-only subjects or Phase 2 HY Revision chapters prefer open weekend slots
  if (!rescheduledDate && (!isMajor || isRevision)) {
    const weekendCandidates = candidateDates.filter(isWeekendISO);
    rescheduledDate = pickBestDate(weekendCandidates, Math.max(3, dailyTarget));
  }

  // Priority C: Earliest open day under daily capacity
  if (!rescheduledDate) {
    rescheduledDate = pickBestDate(candidateDates, dailyTarget);
  }

  // Fallback: earliest day with minimum scheduled load
  if (!rescheduledDate) {
    rescheduledDate =
      [...candidateDates].sort((a, b) => {
        const diff = (countByDate.get(a) || 0) - (countByDate.get(b) || 0);
        if (diff !== 0) return diff;
        const aClash = subjectsByDate.get(a)?.has(subjectId) ? 1 : 0;
        const bClash = subjectsByDate.get(b)?.has(subjectId) ? 1 : 0;
        if (aClash !== bClash) return aClash - bClash;
        return a.localeCompare(b);
      })[0] || addDaysISO(fromDateISO, 1);
  }

  return {
    rescheduledDate,
    isWeekendSlot: isWeekendISO(rescheduledDate),
  };
}

/**
 * Removes a single chapter from `fromDateISO` WITHOUT pulling any replacement chapter into
 * `fromDateISO`, and automatically reschedules that chapter onto the next available future day.
 */
export function removeAndRescheduleChapter(
  subjects: Subject[],
  subjectId: string,
  chapterId: string,
  options: {
    fromDateISO?: string;
    examDateISO: string;
    pt3PriorityChapterIds?: Set<string>;
    pt3ExamDateISO?: string;
    pt3DailyTarget?: number;
  }
): RemoveRescheduleResult | null {
  const sourceSubject = subjects.find((s) => s.id === subjectId);
  const chapter = sourceSubject?.chapters.find((c) => c.id === chapterId);
  if (!sourceSubject || !chapter) return null;

  const fromDateISO = options.fromDateISO || chapter.scheduledDate || getTodayISO();
  const { rescheduledDate, isWeekendSlot } = findNextFreeFutureDate(
    subjects,
    sourceSubject,
    chapter,
    fromDateISO,
    options
  );

  const nextSubjects = subjects.map((s) =>
    s.id === subjectId
      ? {
          ...s,
          chapters: s.chapters.map((c) =>
            c.id === chapterId
              ? {
                  ...c,
                  scheduledDate: rescheduledDate,
                  status: c.status === 'Backlog' ? ('Pending' as const) : c.status,
                }
              : c
          ),
        }
      : s
  );

  return {
    subjects: nextSubjects,
    removedChapterTitle: chapter.title,
    removedSubjectName: sourceSubject.name,
    rescheduledDate,
    isWeekendSlot,
  };
}

/**
 * Clears all incomplete chapters from `dateISO` WITHOUT pulling replacements into `dateISO`,
 * distributing every removed chapter sequentially across upcoming free days in priority order
 * (PT-4 Major 6 first) so no single future day gets overloaded.
 */
export function clearAndRescheduleDay(
  subjects: Subject[],
  dateISO: string,
  options: {
    examDateISO: string;
    pt3PriorityChapterIds?: Set<string>;
    pt3ExamDateISO?: string;
    pt3DailyTarget?: number;
  }
): ClearDayRescheduleResult {
  const pt4Ids = options.pt3PriorityChapterIds || new Set<string>();
  const targets: Array<{ subject: Subject; chapter: Chapter }> = [];

  subjects.forEach((s) => {
    s.chapters.forEach((c) => {
      if (c.scheduledDate === dateISO && c.status !== 'Completed') {
        targets.push({ subject: s, chapter: c });
      }
    });
  });

  if (targets.length === 0) {
    return { subjects, moved: [] };
  }

  // Place highest-priority chapters first so they claim the best upcoming slots
  targets.sort((a, b) => {
    const aPt4 = pt4Ids.has(a.chapter.id) ? 0 : 1;
    const bPt4 = pt4Ids.has(b.chapter.id) ? 0 : 1;
    if (aPt4 !== bPt4) return aPt4 - bPt4;

    const aMajor = isMajorPercentageSubject(a.subject) ? 0 : 1;
    const bMajor = isMajorPercentageSubject(b.subject) ? 0 : 1;
    if (aMajor !== bMajor) return aMajor - bMajor;

    return a.subject.tier - b.subject.tier;
  });

  let workingSubjects = subjects;
  const moved: ClearDayRescheduleEntry[] = [];

  for (const { subject, chapter } of targets) {
    const res = removeAndRescheduleChapter(workingSubjects, subject.id, chapter.id, {
      ...options,
      fromDateISO: dateISO,
    });
    if (res) {
      workingSubjects = res.subjects;
      moved.push({
        subjectId: subject.id,
        subjectName: res.removedSubjectName,
        chapterId: chapter.id,
        chapterTitle: res.removedChapterTitle,
        rescheduledDate: res.rescheduledDate,
        isWeekendSlot: res.isWeekendSlot,
      });
    }
  }

  return { subjects: workingSubjects, moved };
}


