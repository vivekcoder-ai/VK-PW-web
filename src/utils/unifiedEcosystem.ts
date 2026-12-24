import type { AppState, Chapter, Subject, SubjectBookLink } from '../types';
import {
  findChapterPyqHotspot,
  findSubjectPyqPattern,
} from '../data/pyqHotspots';
import {
  addDaysISO,
  diffDaysISO,
  getAllPt3ChapterIds,
  getNextSundayISO,
  getPt4CompletionDeadlineISO,
  getTodayISO,
  isMajorPercentageSubject,
} from './scheduler';
import type { SubjectRepoCount } from './examPaperStorage';

export function isChapterWeakOrHard(ch: Chapter): boolean {
  if (ch.isHard) return true;
  if (ch.status === 'Backlog') return true;
  if (ch.dppSummary && ch.dppSummary.percentage < 70) return true;
  return false;
}

export function deriveChapterDifficulty(
  ch: Chapter,
  subjectTier: number
): 'Hard' | 'Medium' | 'Easy' {
  if (ch.isHard) return 'Hard';
  const priorityTier = ch.blueprintAnalysis?.priorityTier;
  if (priorityTier === 'Must-Master' || (subjectTier === 1 && ch.marksWeightage >= 8)) {
    return 'Hard';
  }
  if (subjectTier === 1 || ch.marksWeightage >= 6 || priorityTier === 'High-ROI') {
    return 'Medium';
  }
  return 'Easy';
}

/**
 * Returns a helpful default textbook label based on subject name and 0-based book slot.
 */
export function getDefaultBookLabel(subjectNameOrId: string, slotIndex: number): string {
  const key = (subjectNameOrId || '').toLowerCase();
  if (key.includes('eng')) {
    if (slotIndex === 0) return 'Literature / Reader';
    if (slotIndex === 1) return 'Practice / Grammar';
    return `English Book ${slotIndex + 1}`;
  }
  if (key.includes('hin')) {
    if (slotIndex === 0) return 'Gyan Sagar (Literature)';
    if (slotIndex === 1) return 'Abhyas Sagar (Grammar)';
    return `Hindi Book ${slotIndex + 1}`;
  }
  if (key.includes('san')) {
    if (slotIndex === 0) return 'Surbhi (Reader)';
    if (slotIndex === 1) return 'Vyakaran / Grammar';
    return `Sanskrit Book ${slotIndex + 1}`;
  }
  if (slotIndex === 0) return 'Main DAV Textbook';
  if (slotIndex === 1) return 'Practice / Workbook';
  return `Textbook ${slotIndex + 1}`;
}

/**
 * Safely normalizes `subjectBookLinks` from localStorage or Backup JSON.
 * Automatically migrates legacy single-string links (`Record<string, string>`)
 * into the first slot of the new multi-book array without losing any saved link.
 */
export function normalizeSubjectBookLinks(
  raw: unknown,
  subjects?: Subject[]
): Record<string, SubjectBookLink[]> {
  if (!raw || typeof raw !== 'object') return {};
  const subjectNameById = new Map<string, string>();
  (subjects || []).forEach((s) => subjectNameById.set(s.id, s.name));

  const result: Record<string, SubjectBookLink[]> = {};

  for (const [subjectId, value] of Object.entries(raw as Record<string, unknown>)) {
    const subHint = subjectNameById.get(subjectId) || subjectId;

    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed) {
        result[subjectId] = [
          {
            id: `book-migrated-${subjectId}-1`,
            label: getDefaultBookLabel(subHint, 0),
            url: trimmed,
          },
        ];
      }
      continue;
    }

    if (Array.isArray(value)) {
      const cleaned: SubjectBookLink[] = [];
      value.forEach((item, idx) => {
        if (typeof item === 'string') {
          const u = item.trim();
          if (u) {
            cleaned.push({
              id: `book-${subjectId}-${idx + 1}`,
              label: getDefaultBookLabel(subHint, cleaned.length),
              url: u,
            });
          }
          return;
        }
        if (item && typeof item === 'object') {
          const rec = item as Partial<SubjectBookLink>;
          const u = typeof rec.url === 'string' ? rec.url.trim() : '';
          if (!u) return;
          const lbl =
            typeof rec.label === 'string' && rec.label.trim()
              ? rec.label.trim()
              : getDefaultBookLabel(subHint, cleaned.length);
          const id =
            typeof rec.id === 'string' && rec.id.trim()
              ? rec.id.trim()
              : `book-${subjectId}-${idx + 1}`;
          cleaned.push({ id, label: lbl, url: u });
        }
      });
      if (cleaned.length > 0) {
        result[subjectId] = cleaned;
      }
    }
  }

  return result;
}

/**
 * Safely returns all non-empty labeled Google Drive textbook links for a subject,
 * supporting both the current array format and any legacy string value.
 */
export function getSubjectBookLinks(
  state: AppState,
  subjectId: string,
  subjectName?: string
): SubjectBookLink[] {
  const raw = (state.subjectBookLinks as Record<string, unknown> | undefined)?.[subjectId];
  if (!raw) return [];
  const subHint = subjectName || subjectId;
  if (typeof raw === 'string') {
    const u = raw.trim();
    return u
      ? [{ id: `book-migrated-${subjectId}-1`, label: getDefaultBookLabel(subHint, 0), url: u }]
      : [];
  }
  if (Array.isArray(raw)) {
    return raw
      .filter((item): item is SubjectBookLink => Boolean(item && typeof item.url === 'string' && item.url.trim()))
      .map((item, idx) => ({
        id: item.id || `book-${subjectId}-${idx + 1}`,
        label: item.label?.trim() || getDefaultBookLabel(subHint, idx),
        url: item.url.trim(),
      }));
  }
  return [];
}

export function countTotalBookLinks(state: AppState): number {
  const map = state.subjectBookLinks as Record<string, unknown> | undefined;
  if (!map) return 0;
  let total = 0;
  for (const val of Object.values(map)) {
    if (typeof val === 'string' && val.trim()) {
      total += 1;
    } else if (Array.isArray(val)) {
      total += val.filter((b) => Boolean((b as Partial<SubjectBookLink>)?.url?.trim())).length;
    }
  }
  return total;
}

export interface SubjectUnifiedContext {
  vaultHotspotCount: number;
  blueprintSyncedCount: number;
  weakTargetCount: number;
  vaultFullMarks: number;
  vaultPatternLabel: string;
  pyqPatternSummary: string;
  vaultHotspotsSummary: string;
  vaultBlueprintsSummary: string;
  weakTargetSummary: string;
}

/**
 * Builds compact, cross-module unified intelligence for a single subject
 * (used by Exam Paper Generator so Vault blueprints/hotspots + live weak/hard/backlog chapters
 * automatically merge with IndexedDB books/papers & Drive links).
 */
export function buildSubjectUnifiedContext(
  state: AppState,
  subject: Subject
): SubjectUnifiedContext {
  const pyqPattern = findSubjectPyqPattern(state.pyqHotspotsData, subject);
  const vaultFullMarks =
    pyqPattern?.fullMarks ||
    (subject.totalMarks > 0 && subject.totalMarks <= 100 ? subject.totalMarks : 70);
  const vaultPatternLabel = pyqPattern
    ? `${pyqPattern.fullMarks}M Bihar Zone Vault Blueprint`
    : `${vaultFullMarks}M DAV Annual Theory`;
  const pyqPatternSummary = pyqPattern
    ? `DAV Paper Vault Pattern (${pyqPattern.subjectName} · ${pyqPattern.fullMarks}M · ${pyqPattern.difficultyLevel}): ${pyqPattern.sections
        .map((s) => `${s.section}: ${s.questionTypes} (${s.countAndMarks})`)
        .join('; ')}. Style rules: ${pyqPattern.dppStyleRules.join(' | ')}`
    : '';

  // (a) Vault recurring hotspots for chapters in this subject
  const hotspotLines: string[] = [];
  let vaultHotspotCount = 0;

  for (const ch of subject.chapters) {
    const hotspot = findChapterPyqHotspot(state.pyqHotspotsData, ch, subject);
    if (!hotspot) continue;
    vaultHotspotCount++;
    const concepts = hotspot.frequentlyAskedConcepts.slice(0, 4).join('; ');
    const formats = hotspot.questionFormatsSeen.slice(0, 4).join(', ');
    const sample = hotspot.sampleQuestions[0]
      ? ` | Sample PYQ (${hotspot.sampleQuestions[0].marks}M): "${hotspot.sampleQuestions[0].questionText.slice(0, 140)}"`
      : '';
    hotspotLines.push(
      `- ${ch.title} [${hotspot.hotspotLevel} Hotspot · ${hotspot.totalPyqMarksSeen}M seen across ${hotspot.appearancesCount} paper(s) · Formats: ${formats}] Concepts: ${concepts}${sample}`
    );
  }

  // (b) Vault Bihar Zone / Uploaded Blueprints + per-chapter blueprint splits
  const matchingUploads = (state.blueprintUploads || []).filter(
    (b) =>
      b.subjectIdsCovered.includes(subject.id) ||
      b.title.toLowerCase().includes(subject.name.toLowerCase())
  );

  const blueprintLines: string[] = [];
  let blueprintSyncedCount = 0;

  if (matchingUploads.length > 0) {
    blueprintLines.push(
      `Uploaded Vault Blueprints: ${matchingUploads
        .slice(0, 4)
        .map((u) => `${u.title} (${u.examLabel}: ${u.changesAppliedSummary})`)
        .join(' | ')}`
    );
  }

  for (const ch of subject.chapters) {
    const bp = ch.blueprintAnalysis;
    if (!bp) continue;
    if (bp.sourceKind === 'uploaded-blueprint') blueprintSyncedCount++;
    if (!bp.includedInUpcoming) {
      blueprintLines.push(`- ${ch.title}: EXCLUDED in ${bp.examLabel}`);
      continue;
    }
    const splitStr = bp.questionSplit
      .map((q) => `${q.count}x${q.marksPerQuestion}M ${q.questionType}`)
      .join(', ');
    blueprintLines.push(
      `- ${ch.title} (${bp.blueprintMarks}M · ${bp.priorityTier}): ${splitStr || 'Mixed DAV split'}`
    );
  }

  // (c) Live Weak / Hard / Backlog Chapters + Revision Queue weak concepts
  const weakLines: string[] = [];
  let weakTargetCount = 0;

  for (const ch of subject.chapters) {
    const reasons: string[] = [];
    if (ch.isHard) reasons.push('Flagged Hard by student');
    if (ch.status === 'Backlog') reasons.push('Overdue Backlog');
    if (ch.status === 'Needs Revision') reasons.push('Needs Revision (HY Carryover)');
    if (ch.dppSummary && ch.dppSummary.percentage < 70) {
      reasons.push(`Low DPP score (${ch.dppSummary.percentage}%)`);
    }
    if (reasons.length > 0) {
      weakTargetCount++;
      weakLines.push(`- ${ch.title} (${ch.marksWeightage}M): ${reasons.join(', ')}`);
    }
  }

  const subjectWeakConcepts = state.revisionQueue
    .filter(
      (r) =>
        !r.resolved &&
        r.subjectName.toLowerCase() === subject.name.toLowerCase()
    )
    .slice(0, 10);

  if (subjectWeakConcepts.length > 0) {
    weakTargetCount += subjectWeakConcepts.length;
    weakLines.push(
      `Unresolved Weak Concepts from DPP/Mock Auto-Grader:\n${subjectWeakConcepts
        .map((r) => `  * [${r.chapterTitle}] ${r.concept} — ${r.reason}`)
        .join('\n')}`
    );
  }

  return {
    vaultHotspotCount,
    blueprintSyncedCount,
    weakTargetCount,
    vaultFullMarks,
    vaultPatternLabel,
    pyqPatternSummary,
    vaultHotspotsSummary: hotspotLines.join('\n').slice(0, 5500),
    vaultBlueprintsSummary: blueprintLines.join('\n').slice(0, 5000),
    weakTargetSummary: weakLines.join('\n').slice(0, 3500),
  };
}

export interface MockUnifiedContext {
  vaultHotspotCount: number;
  weakTargetCount: number;
  linkedBookCount: number;
  vaultContextSummary: string;
  weakTargetsSummary: string;
  linkedBookSummary: string;
  driveBookLinks: Array<{ subjectName: string; label: string; url: string }>;
}

/**
 * Builds compact unified cross-module context for Sunday Mock Test generation:
 * combines Vault blueprints & hotspots + live weak/hard/backlog chapters & revision concepts + Drive book links.
 */
export function buildMockUnifiedContext(
  state: AppState,
  chosenEntries: Array<{ subject: Subject; chapter: Chapter }>
): MockUnifiedContext {
  const uniqueSubjects = new Map<string, Subject>();
  chosenEntries.forEach(({ subject }) => uniqueSubjects.set(subject.id, subject));

  const vaultLines: string[] = [];
  let vaultHotspotCount = 0;

  // Subject-level Vault patterns & uploaded blueprints
  for (const sub of uniqueSubjects.values()) {
    const pattern = findSubjectPyqPattern(state.pyqHotspotsData, sub);
    if (pattern) {
      vaultLines.push(
        `[${sub.name} Vault DAV Pattern · ${pattern.fullMarks}M]: ${pattern.sections
          .map((s) => `${s.section} (${s.questionTypes}, ${s.countAndMarks})`)
          .join('; ')}. Rules: ${pattern.dppStyleRules.slice(0, 3).join(' | ')}`
      );
    }
  }

  const relevantBlueprints = (state.blueprintUploads || [])
    .filter((b) =>
      b.subjectIdsCovered.some((sid) => uniqueSubjects.has(sid))
    )
    .slice(0, 4);
  if (relevantBlueprints.length > 0) {
    vaultLines.push(
      `Uploaded DAV / Bihar Zone Blueprints: ${relevantBlueprints
        .map((b) => `${b.title} (${b.examLabel})`)
        .join(' · ')}`
    );
  }

  // Chapter-level Vault hotspots & blueprint splits
  for (const { subject, chapter } of chosenEntries) {
    const hotspot = findChapterPyqHotspot(state.pyqHotspotsData, chapter, subject);
    if (hotspot) {
      vaultHotspotCount++;
      vaultLines.push(
        `- HOTSPOT [${subject.name} · ${chapter.title}] (${hotspot.hotspotLevel}, ${hotspot.totalPyqMarksSeen}M): ${hotspot.frequentlyAskedConcepts
          .slice(0, 3)
          .join('; ')}`
      );
    }
    if (chapter.blueprintAnalysis?.questionSplit?.length) {
      const split = chapter.blueprintAnalysis.questionSplit
        .map((q) => `${q.count}x${q.marksPerQuestion}M ${q.questionType}`)
        .join(', ');
      vaultLines.push(
        `- BLUEPRINT [${subject.name} · ${chapter.title}] (${chapter.blueprintAnalysis.priorityTier}, ${chapter.blueprintAnalysis.blueprintMarks}M): ${split}`
      );
    }
  }

  // Live weak / hard / backlog targets
  const weakLines: string[] = [];
  let weakTargetCount = 0;
  const chosenSubjectNames = new Set(
    Array.from(uniqueSubjects.values()).map((s) => s.name.toLowerCase())
  );

  for (const { subject, chapter } of chosenEntries) {
    const flags: string[] = [];
    if (chapter.isHard) flags.push('Hard');
    if (chapter.status === 'Backlog') flags.push('Backlog');
    if (chapter.status === 'Needs Revision') flags.push('Needs Revision');
    if (chapter.dppSummary && chapter.dppSummary.percentage < 70) {
      flags.push(`DPP ${chapter.dppSummary.percentage}%`);
    }
    if (flags.length > 0) {
      weakTargetCount++;
      weakLines.push(`- [${subject.name}] ${chapter.title} (${flags.join(', ')})`);
    }
  }

  const weakConcepts = state.revisionQueue
    .filter(
      (r) => !r.resolved && chosenSubjectNames.has(r.subjectName.toLowerCase())
    )
    .slice(0, 12);

  if (weakConcepts.length > 0) {
    weakTargetCount += weakConcepts.length;
    weakLines.push(
      `Active Weak Concepts to Target:\n${weakConcepts
        .map((r) => `  * [${r.subjectName} · ${r.chapterTitle}] ${r.concept}`)
        .join('\n')}`
    );
  }

  const linkedBooks: string[] = [];
  const driveBookLinks: Array<{ subjectName: string; label: string; url: string }> = [];
  for (const sub of uniqueSubjects.values()) {
    const links = getSubjectBookLinks(state, sub.id, sub.name);
    if (links.length > 0) {
      linkedBooks.push(
        `${sub.name} (${links.length} ${links.length === 1 ? 'book' : 'books'}): ${links
          .map((l) => l.label)
          .join(' + ')}`
      );
      links.forEach((l) => {
        driveBookLinks.push({
          subjectName: sub.name,
          label: l.label,
          url: l.url,
        });
      });
    }
  }

  return {
    vaultHotspotCount,
    weakTargetCount,
    linkedBookCount: driveBookLinks.length,
    vaultContextSummary: vaultLines.join('\n').slice(0, 6000),
    weakTargetsSummary: weakLines.join('\n').slice(0, 3200),
    linkedBookSummary: linkedBooks.join('; '),
    driveBookLinks,
  };
}

/**
 * Builds the complete, lightweight unified JSON summary across ALL 9 modules
 * for the AI Study Assistant (strictly compact metadata — never app code or binary blobs).
 */
export function buildUnifiedAssistantSummary(
  state: AppState,
  repoCounts: Record<string, SubjectRepoCount>
): { summary: Record<string, unknown>; payloadKb: number } {
  const todayISO = getTodayISO();
  const pt4Ids = getAllPt3ChapterIds(state.pt3Portion);

  let totalChapters = 0;
  let completed = 0;
  let pending = 0;
  let needsRevision = 0;
  let backlog = 0;
  let hardCount = 0;
  let pt4Total = 0;
  let pt4Completed = 0;

  const todayClasses: Array<{
    subjectId: string;
    chapterId: string;
    subject: string;
    chapter: string;
    status: string;
    marks: number;
    isHard: boolean;
  }> = [];

  const backlogChapters: Array<{
    subject: string;
    chapter: string;
    marks: number;
    daysOverdue: number;
    isHard: boolean;
  }> = [];

  const hardChapters: Array<{
    subject: string;
    chapter: string;
    status: string;
    marks: number;
  }> = [];

  const vaultHotspots: Array<{
    subject: string;
    chapter: string;
    level: string;
    pyqMarks: number;
    status: string;
    topConcepts: string[];
  }> = [];

  const subjects = state.subjects.map((sub) => {
    let subCompleted = 0;
    const chapters = sub.chapters.map((ch) => {
      totalChapters++;
      if (ch.status === 'Completed') {
        completed++;
        subCompleted++;
      } else if (ch.status === 'Pending') {
        pending++;
      } else if (ch.status === 'Needs Revision') {
        needsRevision++;
      } else if (ch.status === 'Backlog') {
        backlog++;
        backlogChapters.push({
          subject: sub.name,
          chapter: ch.title,
          marks: ch.marksWeightage,
          daysOverdue: ch.scheduledDate
            ? Math.max(1, diffDaysISO(ch.scheduledDate, todayISO))
            : 1,
          isHard: Boolean(ch.isHard),
        });
      }

      if (ch.isHard) {
        hardCount++;
        hardChapters.push({
          subject: sub.name,
          chapter: ch.title,
          status: ch.status,
          marks: ch.marksWeightage,
        });
      }

      if (ch.scheduledDate === todayISO) {
        todayClasses.push({
          subjectId: sub.id,
          chapterId: ch.id,
          subject: sub.name,
          chapter: ch.title,
          status: ch.status,
          marks: ch.marksWeightage,
          isHard: Boolean(ch.isHard),
        });
      }

      const inPt4 = pt4Ids.has(ch.id);
      if (inPt4) {
        pt4Total++;
        if (ch.status === 'Completed') pt4Completed++;
      }

      const hotspot = findChapterPyqHotspot(state.pyqHotspotsData, ch, sub);
      if (hotspot) {
        vaultHotspots.push({
          subject: sub.name,
          chapter: ch.title,
          level: hotspot.hotspotLevel,
          pyqMarks: hotspot.totalPyqMarksSeen,
          status: ch.status,
          topConcepts: hotspot.frequentlyAskedConcepts.slice(0, 2),
        });
      }

      return {
        id: ch.id,
        title: ch.title,
        status: ch.status,
        marks: ch.marksWeightage,
        difficulty: deriveChapterDifficulty(ch, sub.tier),
        isHard: Boolean(ch.isHard),
        priority: ch.blueprintAnalysis?.priorityTier || 'Standard',
        term: ch.termOrigin || 'Term-2',
        date: ch.scheduledDate || '',
        pt4: inPt4,
        pyqHotspot: Boolean(hotspot),
        dppPct: ch.dppSummary ? ch.dppSummary.percentage : undefined,
      };
    });

    const repoInfo = repoCounts[sub.id];
    const hasGeneratedPaper = Boolean(state.generatedFinalPapers?.[sub.id]);
    const subBookLinks = getSubjectBookLinks(state, sub.id, sub.name);
    const isMajor = isMajorPercentageSubject(sub);

    return {
      id: sub.id,
      name: sub.name,
      category: isMajor ? 'Major (% Score)' : 'Grade / Oral Only (Non-%)',
      isMajorPercentageSubject: isMajor,
      tier: sub.tier,
      totalMarks: sub.totalMarks,
      completed: subCompleted,
      total: sub.chapters.length,
      repoFilesCount: repoInfo?.count || 0,
      driveBookLinksCount: subBookLinks.length,
      driveBookLabels: subBookLinks.map((b) => b.label),
      hasGeneratedExamPaper: hasGeneratedPaper,
      chapters,
    };
  });

  // PT-4 Portion breakdown across subjects
  const pt4BySubject = state.pt3Portion?.bySubject
    ? Object.values(state.pt3Portion.bySubject).map((entry) => {
        const sub = state.subjects.find((s) => s.id === entry.subjectId);
        return {
          subject: sub?.name || entry.subjectId,
          status: entry.status,
          examDate: entry.examDate || state.pt3ExamDate,
          chaptersCount: entry.chapterIds.length,
          customTopics: entry.customTopics.slice(0, 4),
        };
      })
    : [];

  // DAV Paper Vault summary
  const vaultSummary = {
    analyzedPapersCount: state.pyqHotspotsData?.analyzedSources?.length || 0,
    analyzedPapers: (state.pyqHotspotsData?.analyzedSources || [])
      .slice(0, 12)
      .map((src) => `${src.subjectName}: ${src.title} (${src.examYear}, ${src.fullMarks}M)`),
    uploadedBlueprintsCount: state.blueprintUploads?.length || 0,
    uploadedBlueprints: (state.blueprintUploads || [])
      .slice(0, 6)
      .map((bp) => `${bp.title} (${bp.examLabel} · ${bp.changesAppliedSummary})`),
    hotspotChaptersCount: vaultHotspots.length,
    topHotspots: vaultHotspots.slice(0, 18),
  };

  // Sunday Mock Test History summary
  const mockRecords = state.mockHistory || [];
  const avgMockPct =
    mockRecords.length > 0
      ? Math.round(
          mockRecords.reduce((sum, m) => sum + (m.percentage || 0), 0) /
            mockRecords.length
        )
      : null;

  const mockSummary = {
    totalAttempts: mockRecords.length,
    averagePercentage: avgMockPct,
    recentMocks: mockRecords.slice(0, 6).map((m) => ({
      date: m.date,
      title: m.title,
      score: `${m.scoredMarks}/${m.totalMarks}`,
      percentage: m.percentage,
      weakConcepts: m.weakConcepts.slice(0, 4),
    })),
  };

  // Exam Paper Generator & Book Repo summary
  const examRepoSummary = {
    totalLocalDocs: Object.values(repoCounts).reduce((s, r) => s + r.count, 0),
    savedBookLinksCount: countTotalBookLinks(state),
    generatedFinalPapers: Object.values(state.generatedFinalPapers || {}).map((p) => ({
      subject: p.subjectName,
      totalMarks: p.totalMarks,
      generatedAt: p.generatedAt.slice(0, 10),
    })),
  };

  const summary = {
    todayISO,
    tomorrowISO: addDaysISO(todayISO, 1),
    dayAfterTomorrowISO: addDaysISO(todayISO, 2),
    nextSundayISO: getNextSundayISO(todayISO),
    milestones: {
      pt4ExamTitle: state.pt3ExamTitle || 'PT-4 Examination',
      pt4ExamDate: state.pt3ExamDate,
      pt4RevisionCutoffDate: getPt4CompletionDeadlineISO(state.pt3ExamDate, todayISO),
      daysUntilPt4: Math.max(0, diffDaysISO(todayISO, state.pt3ExamDate)),
      finalTargetTitle: state.examTitle,
      finalTargetDate: state.examDate,
      daysUntilFinalTarget: Math.max(0, diffDaysISO(todayISO, state.examDate)),
    },
    totals: {
      major6Note:
        'Only Mathematics, Science, Social Science (SST/SSC), English, Hindi & Sanskrit count toward final percentage. Computer, GK & Naitik Shiksha are Grade / Oral-only and do not affect percentage.',
      major6TotalChapters: subjects
        .filter((s) => s.isMajorPercentageSubject)
        .reduce((sum, s) => sum + s.total, 0),
      major6CompletedChapters: subjects
        .filter((s) => s.isMajorPercentageSubject)
        .reduce((sum, s) => sum + s.completed, 0),
      major6CompletionPct: (() => {
        const mTotal = subjects
          .filter((s) => s.isMajorPercentageSubject)
          .reduce((sum, s) => sum + s.total, 0);
        const mDone = subjects
          .filter((s) => s.isMajorPercentageSubject)
          .reduce((sum, s) => sum + s.completed, 0);
        return mTotal > 0 ? Math.round((mDone / mTotal) * 100) : 0;
      })(),
      totalChapters,
      completed,
      pending,
      needsRevision,
      backlog,
      hardFlagged: hardCount,
      completionPct:
        totalChapters > 0 ? Math.round((completed / totalChapters) * 100) : 0,
      pt4TotalChapters: pt4Total,
      pt4CompletedChapters: pt4Completed,
      pt4ReadinessPct:
        pt4Total > 0 ? Math.round((pt4Completed / pt4Total) * 100) : 0,
    },
    todayClasses,
    subjects,
    backlogChapters,
    hardChapters,
    pt4BySubject,
    vaultSummary,
    examRepoSummary,
    mockSummary,
    weakConcepts: state.revisionQueue
      .filter((r) => !r.resolved)
      .slice(0, 15)
      .map((r) => `${r.subjectName} (${r.chapterTitle}): ${r.concept}`),
  };

  const bytes = new Blob([JSON.stringify(summary)]).size;
  return {
    summary,
    payloadKb: Math.max(0.5, Number((bytes / 1024).toFixed(1))),
  };
}
