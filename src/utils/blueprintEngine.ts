import type {
  Chapter,
  ChapterBlueprintAnalysis,
  ChapterBlueprintPriority,
  ChapterBlueprintQuestionSplit,
  PyqHotspotsData,
  Subject,
} from '../types';
import { findChapterPyqHotspot } from '../data/pyqHotspots';
import { getTodayISO } from './scheduler';

export interface AnalyzedBlueprintChapterEntry {
  matchedChapterId?: string | null;
  chapterTitle: string;
  includedInUpcoming: boolean;
  blueprintMarks: number;
  questionSplit: ChapterBlueprintQuestionSplit[];
  priorityTier?: ChapterBlueprintPriority;
  studyFocusTip: string;
  termOrigin?: 'Term-2' | 'Term-1 Carryover';
}

export interface AnalyzedBlueprintSubjectGroup {
  subjectId: string;
  subjectName: string;
  examLabel: string;
  totalBlueprintMarks: number;
  chapters: AnalyzedBlueprintChapterEntry[];
}

export interface BlueprintDiffAddItem {
  key: string;
  subjectId: string;
  subjectName: string;
  chapterTitle: string;
  blueprintMarks: number;
  questionSplit: ChapterBlueprintQuestionSplit[];
  priorityTier: ChapterBlueprintPriority;
  studyFocusTip: string;
  termOrigin: 'Term-2' | 'Term-1 Carryover';
}

export interface BlueprintDiffUpdateItem {
  key: string;
  subjectId: string;
  subjectName: string;
  chapterId: string;
  currentTitle: string;
  newTitle: string;
  oldMarks: number;
  newMarks: number;
  oldSplitSummary: string;
  newSplit: ChapterBlueprintQuestionSplit[];
  priorityTier: ChapterBlueprintPriority;
  pyqAlignmentNote: string;
  studyFocusTip: string;
  hadBlueprintBefore: boolean;
}

export interface BlueprintDiffDropItem {
  key: string;
  subjectId: string;
  subjectName: string;
  chapterId: string;
  chapterTitle: string;
  oldMarks: number;
  status: Chapter['status'];
  reason: string;
}

export interface BlueprintDiffResult {
  blueprintId: string;
  examLabel: string;
  sourceKind: 'uploaded-blueprint' | 'ai-audit';
  coveredSubjectIds: string[];
  added: BlueprintDiffAddItem[];
  updated: BlueprintDiffUpdateItem[];
  dropped: BlueprintDiffDropItem[];
}

function normalizeChapterKey(title: string): string {
  return (title || '')
    .toLowerCase()
    .replace(/^(ch|chapter|unit|lesson|geo ch|hist ch|civ ch|पाठ)\s*0*\d+\s*[:.\-–—]?\s*/i, '')
    .replace(/[^a-z0-9\u0900-\u097f]+/g, ' ')
    .trim();
}

function extractChapterNumber(title: string): number | null {
  const m = (title || '').match(/(?:ch|chapter|unit|lesson|पाठ)\s*0*(\d+)/i);
  if (m?.[1]) return Number(m[1]);
  const leading = (title || '').match(/^0*(\d+)[\s.:-]/);
  return leading?.[1] ? Number(leading[1]) : null;
}

export function formatQuestionSplitShort(split: ChapterBlueprintQuestionSplit[]): string {
  if (!Array.isArray(split) || split.length === 0) return 'Mixed DAV Pattern';
  return split
    .filter((s) => s.count > 0 && s.marksPerQuestion > 0)
    .map((s) => {
      const shortType = s.questionType
        .replace(/Assertion-Reason/i, 'A-R')
        .replace(/Case-Study/i, 'Case')
        .replace(/Short Answer/i, 'SA')
        .replace(/Long Answer/i, 'LA')
        .replace(/Fill-in-the-Blank/i, 'FIB')
        .replace(/Very Short/i, 'VSA');
      return `${s.count}×${s.marksPerQuestion}M ${shortType}`;
    })
    .join(', ');
}

export function computePriorityTier(
  included: boolean,
  blueprintMarks: number,
  pyqMarksSeen: number
): ChapterBlueprintPriority {
  if (!included || blueprintMarks <= 0) return 'Excluded';
  const combined = Math.max(blueprintMarks, pyqMarksSeen);
  if (blueprintMarks >= 7 || (blueprintMarks >= 5 && pyqMarksSeen >= 5)) {
    return 'Must-Master';
  }
  if (combined >= 4 || pyqMarksSeen >= 4) {
    return 'High-ROI';
  }
  return 'Standard';
}

export function buildPyqAlignmentNote(
  blueprintMarks: number,
  pyqMarksSeen: number,
  appearancesCount: number
): string {
  if (blueprintMarks <= 0) {
    return pyqMarksSeen > 0
      ? `Not in upcoming blueprint (appeared for ${pyqMarksSeen}M in earlier PYQ paper)`
      : 'Not included in upcoming blueprint';
  }
  if (pyqMarksSeen <= 0) {
    return `Blueprint: ${blueprintMarks}M · Fresh/untested in current Vault PYQs — prepare full syllabus concepts`;
  }
  const diff = blueprintMarks - pyqMarksSeen;
  if (Math.abs(diff) <= 1) {
    return `Blueprint ${blueprintMarks}M matches Vault PYQ (${pyqMarksSeen}M across ${appearancesCount} ${appearancesCount === 1 ? 'paper' : 'papers'})`;
  }
  if (diff > 1) {
    return `Weightage UP: Blueprint ${blueprintMarks}M vs ${pyqMarksSeen}M in Vault PYQs (+${diff}M priority boost)`;
  }
  return `Blueprint ${blueprintMarks}M vs ${pyqMarksSeen}M seen in Vault PYQs (high-frequency PYQ chapter)`;
}

/**
 * Parses a format tag like "MCQ (1M)" or "Long Answer (5M)" into type + marksPerQuestion.
 */
function parseFormatTag(tag: string): { questionType: string; marksPerQuestion: number } {
  const m = tag.match(/^(.+?)\s*\((\d+(?:\.\d+)?)M\)/i);
  if (m) {
    return { questionType: m[1].trim(), marksPerQuestion: Number(m[2]) || 1 };
  }
  return { questionType: tag.trim() || 'Short Answer', marksPerQuestion: 2 };
}

/**
 * Generates an accurate initial blueprint breakdown for any chapter that doesn't yet have
 * an uploaded blueprint analysis, synthesizing chapter marks + Vault PYQ question formats.
 */
export function buildBaselineChapterBlueprint(
  chapter: Chapter,
  subject: Subject,
  pyqData: PyqHotspotsData | null | undefined,
  examLabel = 'DAV Annual Blueprint (2025–26 Baseline)'
): ChapterBlueprintAnalysis {
  const hotspot = findChapterPyqHotspot(pyqData, chapter, subject);
  const targetMarks = Math.max(1, Number(chapter.marksWeightage) || hotspot?.totalPyqMarksSeen || 4);
  const pyqMarks = hotspot?.totalPyqMarksSeen || 0;
  const appearances = hotspot?.appearancesCount || 0;

  // Build questionSplit from actual PYQ sample questions if available, else synthesize realistic DAV split summing to targetMarks
  const splitMap = new Map<string, ChapterBlueprintQuestionSplit>();

  if (hotspot && hotspot.sampleQuestions.length > 0) {
    for (const q of hotspot.sampleQuestions) {
      const m = Math.max(1, Number(q.marks) || 1);
      const qType = q.questionType || 'Short Answer';
      const key = `${qType}::${m}`;
      const existing = splitMap.get(key);
      if (existing) {
        existing.count += 1;
        existing.totalMarks += m;
      } else {
        splitMap.set(key, {
          questionType: qType,
          count: 1,
          marksPerQuestion: m,
          totalMarks: m,
        });
      }
    }
  } else if (hotspot && hotspot.questionFormatsSeen.length > 0) {
    let remaining = targetMarks;
    for (const tag of hotspot.questionFormatsSeen) {
      const parsed = parseFormatTag(tag);
      if (remaining >= parsed.marksPerQuestion) {
        const key = `${parsed.questionType}::${parsed.marksPerQuestion}`;
        splitMap.set(key, {
          questionType: parsed.questionType,
          count: 1,
          marksPerQuestion: parsed.marksPerQuestion,
          totalMarks: parsed.marksPerQuestion,
        });
        remaining -= parsed.marksPerQuestion;
      }
    }
    if (remaining > 0) {
      const key = `Short Answer::${remaining}`;
      splitMap.set(key, {
        questionType: remaining === 1 ? 'MCQ' : remaining >= 5 ? 'Long Answer' : 'Short Answer',
        count: 1,
        marksPerQuestion: remaining,
        totalMarks: remaining,
      });
    }
  } else {
    // Deterministic DAV-style split summing exactly to targetMarks
    let remaining = targetMarks;
    if (remaining >= 5) {
      splitMap.set('Long Answer::5', {
        questionType: 'Long Answer',
        count: 1,
        marksPerQuestion: 5,
        totalMarks: 5,
      });
      remaining -= 5;
    }
    if (remaining >= 3) {
      const saCount = Math.floor(remaining / 3);
      splitMap.set('Short Answer::3', {
        questionType: 'Short Answer',
        count: saCount,
        marksPerQuestion: 3,
        totalMarks: saCount * 3,
      });
      remaining -= saCount * 3;
    }
    if (remaining >= 2) {
      splitMap.set('Short Answer::2', {
        questionType: 'Short Answer',
        count: 1,
        marksPerQuestion: 2,
        totalMarks: 2,
      });
      remaining -= 2;
    }
    if (remaining > 0) {
      splitMap.set('MCQ::1', {
        questionType: 'MCQ',
        count: remaining,
        marksPerQuestion: 1,
        totalMarks: remaining,
      });
    }
  }

  const questionSplit = Array.from(splitMap.values()).sort(
    (a, b) => a.marksPerQuestion - b.marksPerQuestion
  );

  const priorityTier = computePriorityTier(true, targetMarks, pyqMarks);
  const pyqAlignmentNote = buildPyqAlignmentNote(targetMarks, pyqMarks, appearances);
  const studyFocusTip =
    hotspot?.dppFocusTips?.[0] ||
    (priorityTier === 'Must-Master'
      ? `High-weightage (${targetMarks}M) chapter — practice full long answers & step-by-step DAV format.`
      : `Cover ${formatQuestionSplitShort(questionSplit)} thoroughly before testing.`);

  return {
    includedInUpcoming: true,
    examLabel,
    blueprintMarks: targetMarks,
    questionSplit,
    priorityTier,
    pyqAlignmentNote,
    studyFocusTip,
    sourceBlueprintId: hotspot ? 'bp-pyq-baseline-2026' : 'bp-syllabus-baseline-2026',
    sourceKind: 'pyq-derived',
    analyzedAt: new Date().toISOString(),
  };
}

/**
 * Ensures every chapter across all subjects carries a mandatory baseline `blueprintAnalysis`
 * without overwriting any user-uploaded blueprint analysis.
 */
export function ensureAllChaptersHaveBlueprint(
  subjects: Subject[],
  pyqData: PyqHotspotsData | null | undefined
): Subject[] {
  return subjects.map((subject) => ({
    ...subject,
    chapters: subject.chapters.map((ch) => {
      if (ch.blueprintAnalysis && Array.isArray(ch.blueprintAnalysis.questionSplit)) {
        return ch;
      }
      return {
        ...ch,
        blueprintAnalysis: buildBaselineChapterBlueprint(ch, subject, pyqData),
      };
    }),
  }));
}

/**
 * Matches an extracted blueprint chapter entry to an existing chapter in a subject
 * using explicit ID match first, then chapter number / normalized title similarity.
 */
function findMatchingChapter(
  subject: Subject,
  entry: AnalyzedBlueprintChapterEntry,
  alreadyMatchedIds: Set<string>
): Chapter | null {
  if (entry.matchedChapterId) {
    const direct = subject.chapters.find(
      (c) => c.id === entry.matchedChapterId && !alreadyMatchedIds.has(c.id)
    );
    if (direct) return direct;
  }

  const entryNorm = normalizeChapterKey(entry.chapterTitle);
  const entryNum = extractChapterNumber(entry.chapterTitle);

  for (const ch of subject.chapters) {
    if (alreadyMatchedIds.has(ch.id)) continue;
    const chNorm = normalizeChapterKey(ch.title);
    if (entryNorm && chNorm && (entryNorm === chNorm || (entryNorm.length > 6 && (chNorm.includes(entryNorm) || entryNorm.includes(chNorm))))) {
      return ch;
    }
  }

  if (entryNum !== null) {
    for (const ch of subject.chapters) {
      if (alreadyMatchedIds.has(ch.id)) continue;
      const chNum = extractChapterNumber(ch.title);
      if (chNum !== null && chNum === entryNum) {
        return ch;
      }
    }
  }

  return null;
}

/**
 * Computes a complete preview diff (Added, Updated, Dropped chapters) comparing
 * a freshly analyzed DAV Blueprint against the student's active syllabus.
 */
export function computeBlueprintDiff(
  subjects: Subject[],
  groups: AnalyzedBlueprintSubjectGroup[],
  pyqData: PyqHotspotsData | null | undefined,
  blueprintId: string,
  examLabel: string,
  sourceKind: 'uploaded-blueprint' | 'ai-audit'
): BlueprintDiffResult {
  const added: BlueprintDiffAddItem[] = [];
  const updated: BlueprintDiffUpdateItem[] = [];
  const dropped: BlueprintDiffDropItem[] = [];
  const coveredSubjectIds: string[] = [];

  for (const group of groups) {
    const subject = subjects.find((s) => s.id === group.subjectId);
    if (!subject) continue;
    coveredSubjectIds.push(subject.id);

    const matchedIds = new Set<string>();

    for (let idx = 0; idx < (group.chapters || []).length; idx++) {
      const entry = group.chapters[idx];
      if (!entry || !entry.chapterTitle?.trim()) continue;

      const cleanSplit: ChapterBlueprintQuestionSplit[] = (entry.questionSplit || [])
        .filter((s) => s && Number(s.count) > 0 && Number(s.marksPerQuestion) > 0)
        .map((s) => ({
          questionType: s.questionType || 'Short Answer',
          count: Math.max(1, Math.round(Number(s.count))),
          marksPerQuestion: Math.max(0.5, Number(s.marksPerQuestion)),
          totalMarks:
            Number(s.totalMarks) ||
            Math.max(1, Math.round(Number(s.count))) * Math.max(0.5, Number(s.marksPerQuestion)),
        }));

      const splitSum = cleanSplit.reduce((sum, s) => sum + s.totalMarks, 0);
      const bpMarks = entry.includedInUpcoming
        ? Math.max(1, Number(entry.blueprintMarks) || splitSum || 4)
        : 0;

      const existing = findMatchingChapter(subject, entry, matchedIds);
      if (existing) {
        matchedIds.add(existing.id);

        if (!entry.includedInUpcoming) {
          dropped.push({
            key: `drop-${subject.id}-${existing.id}`,
            subjectId: subject.id,
            subjectName: subject.name,
            chapterId: existing.id,
            chapterTitle: existing.title,
            oldMarks: existing.marksWeightage,
            status: existing.status,
            reason: `Explicitly excluded in ${examLabel}`,
          });
          continue;
        }

        const hotspot = findChapterPyqHotspot(pyqData, existing, subject);
        const pyqMarks = hotspot?.totalPyqMarksSeen || 0;
        const priority =
          entry.priorityTier || computePriorityTier(true, bpMarks, pyqMarks);
        const pyqAlignmentNote = buildPyqAlignmentNote(
          bpMarks,
          pyqMarks,
          hotspot?.appearancesCount || 0
        );

        updated.push({
          key: `upd-${subject.id}-${existing.id}`,
          subjectId: subject.id,
          subjectName: subject.name,
          chapterId: existing.id,
          currentTitle: existing.title,
          newTitle: entry.chapterTitle.trim(),
          oldMarks: existing.marksWeightage,
          newMarks: bpMarks,
          oldSplitSummary: existing.blueprintAnalysis
            ? formatQuestionSplitShort(existing.blueprintAnalysis.questionSplit)
            : 'Not analyzed yet',
          newSplit: cleanSplit,
          priorityTier: priority,
          pyqAlignmentNote,
          studyFocusTip:
            entry.studyFocusTip?.trim() ||
            `Focus on ${formatQuestionSplitShort(cleanSplit)} (${bpMarks}M in ${examLabel}).`,
          hadBlueprintBefore: existing.blueprintAnalysis?.sourceKind === 'uploaded-blueprint',
        });
      } else if (entry.includedInUpcoming) {
        const priority = entry.priorityTier || computePriorityTier(true, bpMarks, 0);
        added.push({
          key: `add-${subject.id}-${idx}-${normalizeChapterKey(entry.chapterTitle).slice(0, 18)}`,
          subjectId: subject.id,
          subjectName: subject.name,
          chapterTitle: entry.chapterTitle.trim(),
          blueprintMarks: bpMarks,
          questionSplit: cleanSplit,
          priorityTier: priority,
          studyFocusTip:
            entry.studyFocusTip?.trim() ||
            `New chapter added from ${examLabel} (${bpMarks}M · ${formatQuestionSplitShort(cleanSplit)}).`,
          termOrigin: entry.termOrigin === 'Term-1 Carryover' ? 'Term-1 Carryover' : 'Term-2',
        });
      }
    }

    // Any existing chapter in a covered subject NOT present in an uploaded blueprint is flagged as Dropped
    if (sourceKind === 'uploaded-blueprint' && group.chapters.length > 0) {
      for (const ch of subject.chapters) {
        if (!matchedIds.has(ch.id)) {
          dropped.push({
            key: `drop-missing-${subject.id}-${ch.id}`,
            subjectId: subject.id,
            subjectName: subject.name,
            chapterId: ch.id,
            chapterTitle: ch.title,
            oldMarks: ch.marksWeightage,
            status: ch.status,
            reason: `Not listed in ${examLabel}`,
          });
        }
      }
    }
  }

  return {
    blueprintId,
    examLabel,
    sourceKind,
    coveredSubjectIds,
    added,
    updated,
    dropped,
  };
}

/**
 * Applies selected diff changes non-destructively to the syllabus:
 * - Preserves existing videos, NotebookLM audio, notes, dppSummary, and Completed status
 * - Adds newly included chapters from the upcoming blueprint
 * - Removes or marks Excluded any dropped chapters selected by the user
 */
export function applyBlueprintDiffToSubjects(
  subjects: Subject[],
  diff: BlueprintDiffResult,
  selectedKeys: {
    addKeys: Set<string>;
    updateKeys: Set<string>;
    dropKeys: Set<string>;
    dropMode: 'remove' | 'mark-excluded';
  }
): {
  nextSubjects: Subject[];
  addedCount: number;
  updatedCount: number;
  droppedCount: number;
} {
  const nowIso = new Date().toISOString();
  const today = getTodayISO();

  const updatesByChapterId = new Map<string, BlueprintDiffUpdateItem>();
  for (const u of diff.updated) {
    if (selectedKeys.updateKeys.has(u.key)) {
      updatesByChapterId.set(u.chapterId, u);
    }
  }

  const dropsByChapterId = new Map<string, BlueprintDiffDropItem>();
  for (const d of diff.dropped) {
    if (selectedKeys.dropKeys.has(d.key)) {
      dropsByChapterId.set(d.chapterId, d);
    }
  }

  const addsBySubjectId = new Map<string, BlueprintDiffAddItem[]>();
  for (const a of diff.added) {
    if (!selectedKeys.addKeys.has(a.key)) continue;
    const list = addsBySubjectId.get(a.subjectId) || [];
    list.push(a);
    addsBySubjectId.set(a.subjectId, list);
  }

  let addedCount = 0;
  let updatedCount = 0;
  let droppedCount = 0;

  const nextSubjects = subjects.map((subject) => {
    const nextChapters: Chapter[] = [];

    for (const ch of subject.chapters) {
      const dropItem = dropsByChapterId.get(ch.id);
      if (dropItem) {
        droppedCount++;
        if (selectedKeys.dropMode === 'remove') {
          continue; // remove chapter from active exam syllabus
        }
        nextChapters.push({
          ...ch,
          marksWeightage: 0,
          blueprintAnalysis: {
            includedInUpcoming: false,
            examLabel: diff.examLabel,
            blueprintMarks: 0,
            questionSplit: [],
            priorityTier: 'Excluded',
            pyqAlignmentNote: dropItem.reason,
            studyFocusTip: 'Excluded from the upcoming exam blueprint — focus on active chapters first.',
            sourceBlueprintId: diff.blueprintId,
            sourceKind: diff.sourceKind,
            analyzedAt: nowIso,
          },
        });
        continue;
      }

      const updItem = updatesByChapterId.get(ch.id);
      if (updItem) {
        updatedCount++;
        nextChapters.push({
          ...ch,
          marksWeightage: updItem.newMarks,
          blueprintAnalysis: {
            includedInUpcoming: true,
            examLabel: diff.examLabel,
            blueprintMarks: updItem.newMarks,
            questionSplit: updItem.newSplit,
            priorityTier: updItem.priorityTier,
            pyqAlignmentNote: updItem.pyqAlignmentNote,
            studyFocusTip: updItem.studyFocusTip,
            sourceBlueprintId: diff.blueprintId,
            sourceKind: diff.sourceKind,
            analyzedAt: nowIso,
          },
        });
        continue;
      }

      nextChapters.push(ch);
    }

    const toAdd = addsBySubjectId.get(subject.id) || [];
    toAdd.forEach((addItem, idx) => {
      addedCount++;
      nextChapters.push({
        id: `ch-bp-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        subjectId: subject.id,
        title: addItem.chapterTitle,
        marksWeightage: addItem.blueprintMarks,
        status: addItem.termOrigin === 'Term-1 Carryover' ? 'Needs Revision' : 'Pending',
        termOrigin: addItem.termOrigin,
        youtubeUrl: '',
        videos: [],
        driveAudioUrl: '',
        notes: `[Added from ${diff.examLabel}]`,
        scheduledDate: today,
        blueprintAnalysis: {
          includedInUpcoming: true,
          examLabel: diff.examLabel,
          blueprintMarks: addItem.blueprintMarks,
          questionSplit: addItem.questionSplit,
          priorityTier: addItem.priorityTier,
          pyqAlignmentNote: `Blueprint: ${addItem.blueprintMarks}M · Newly added chapter for ${diff.examLabel}`,
          studyFocusTip: addItem.studyFocusTip,
          sourceBlueprintId: diff.blueprintId,
          sourceKind: diff.sourceKind,
          analyzedAt: nowIso,
        },
      });
    });

    // Update subject totalMarks if blueprint covered this subject
    const covered = diff.coveredSubjectIds.includes(subject.id);
    const activeMarksSum = nextChapters.reduce((sum, c) => sum + (Number(c.marksWeightage) || 0), 0);

    return {
      ...subject,
      totalMarks: covered && activeMarksSum > 0 ? activeMarksSum : subject.totalMarks,
      chapters: nextChapters,
    };
  });

  return { nextSubjects, addedCount, updatedCount, droppedCount };
}
