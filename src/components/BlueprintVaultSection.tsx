import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Eye,
  FileCheck2,
  FileText,
  FileUp,
  Flame,
  Image as ImageIcon,
  Loader2,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AppState,
  BlueprintUploadRecord,
  Chapter,
  ChapterBlueprintPriority,
  Subject,
} from '../types';
import { apiAnalyzeBlueprint } from '../utils/api';
import {
  computeBlueprintDiff,
  formatQuestionSplitShort,
  type BlueprintDiffResult,
} from '../utils/blueprintEngine';
import { findChapterPyqHotspot, findSubjectPyqPattern } from '../data/pyqHotspots';
import { blobToBase64, getVaultPdf, saveVaultPdf } from '../utils/paperVaultStorage';

interface BlueprintVaultSectionProps {
  state: AppState;
  initialSubjectId?: string;
  onApplyBlueprintDiff: (
    diff: BlueprintDiffResult,
    selectedKeys: {
      addKeys: Set<string>;
      updateKeys: Set<string>;
      dropKeys: Set<string>;
      dropMode: 'remove' | 'mark-excluded';
    },
    uploadRecord: BlueprintUploadRecord
  ) => void;
  onOpenLecture: (subject: Subject, chapter: Chapter) => void;
  onOpenDpp: (subject: Subject, chapter: Chapter) => void;
  onToast: (
    type: 'success' | 'error' | 'info' | 'warning',
    title: string,
    detail?: string
  ) => void;
}

const PRIORITY_STYLES: Record<
  ChapterBlueprintPriority,
  { text: string; bg: string; label: string }
> = {
  'Must-Master': {
    text: 'text-amber-700 dark:text-amber-300',
    bg: 'bg-amber-500/12 border-amber-500/30',
    label: 'Must-Master',
  },
  'High-ROI': {
    text: 'text-indigo-700 dark:text-indigo-300',
    bg: 'bg-indigo-500/12 border-indigo-500/30',
    label: 'High-ROI',
  },
  Standard: {
    text: 'text-slate-700 dark:text-slate-300',
    bg: 'bg-slate-500/10 border-slate-500/25',
    label: 'Standard',
  },
  Excluded: {
    text: 'text-rose-700 dark:text-rose-300',
    bg: 'bg-rose-500/12 border-rose-500/30',
    label: 'Excluded',
  },
};

export const BlueprintVaultSection: React.FC<BlueprintVaultSectionProps> = ({
  state,
  initialSubjectId,
  onApplyBlueprintDiff,
  onOpenLecture,
  onOpenDpp,
  onToast,
}) => {
  // Upload form state
  const [inputMode, setInputMode] = useState<'file' | 'text'>('file');
  const [examLabel, setExamLabel] = useState('');
  const [targetSubjectId, setTargetSubjectId] = useState<string>('auto');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pastedText, setPastedText] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [auditingAll, setAuditingAll] = useState(false);

  // Pending Blueprint Diff Preview state
  const [pendingDiff, setPendingDiff] = useState<{
    diff: BlueprintDiffResult;
    title: string;
    summary: string;
    sourceType: BlueprintUploadRecord['sourceType'];
    file?: File | null;
  } | null>(null);
  const [selectedAddKeys, setSelectedAddKeys] = useState<Set<string>>(new Set());
  const [selectedUpdateKeys, setSelectedUpdateKeys] = useState<Set<string>>(new Set());
  const [selectedDropKeys, setSelectedDropKeys] = useState<Set<string>>(new Set());
  const [dropMode, setDropMode] = useState<'remove' | 'mark-excluded'>('mark-excluded');

  // Coverage matrix filters
  const [matrixSubjectId, setMatrixSubjectId] = useState<string>(initialSubjectId || 'all');
  const [matrixPriority, setMatrixPriority] = useState<'All' | ChapterBlueprintPriority>('All');

  // Inline uploaded file preview (PDF or Image)
  const [filePreview, setFilePreview] = useState<{
    title: string;
    mimeType: string;
    blobUrl: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Coverage stats across EVERY chapter
  const coverage = useMemo(() => {
    let total = 0;
    let analyzed = 0;
    let fromOfficialUpload = 0;
    let mustMaster = 0;
    let excluded = 0;
    for (const sub of state.subjects) {
      for (const ch of sub.chapters) {
        total++;
        if (ch.blueprintAnalysis) {
          analyzed++;
          if (ch.blueprintAnalysis.sourceKind === 'uploaded-blueprint') fromOfficialUpload++;
          if (ch.blueprintAnalysis.priorityTier === 'Must-Master') mustMaster++;
          if (ch.blueprintAnalysis.priorityTier === 'Excluded' || !ch.blueprintAnalysis.includedInUpcoming) {
            excluded++;
          }
        }
      }
    }
    return {
      total,
      analyzed,
      fromOfficialUpload,
      mustMaster,
      excluded,
      pct: total > 0 ? Math.round((analyzed / total) * 100) : 0,
    };
  }, [state.subjects]);

  // Build compact PYQ pattern summary per subject for Gemini blueprint analysis
  const buildPyqSummaryMap = (): Record<string, string> => {
    const map: Record<string, string> = {};
    for (const sub of state.subjects) {
      const pat = findSubjectPyqPattern(state.pyqHotspotsData, sub);
      if (pat) {
        map[sub.id] = `${pat.fullMarks}M (${pat.sections
          .map((s) => `${s.section}: ${s.questionTypes} ${s.countAndMarks}`)
          .join('; ')})`;
      }
    }
    return map;
  };

  const handleSelectFile = (file: File) => {
    const validExt = /\.(pdf|png|jpe?g|webp)$/i.test(file.name);
    const validMime =
      file.type === 'application/pdf' ||
      file.type === 'image/png' ||
      file.type === 'image/jpeg' ||
      file.type === 'image/webp';
    if (!validExt && !validMime) {
      onToast(
        'error',
        'Unsupported Blueprint File',
        'Upload a DAV Blueprint PDF or screenshot image (.pdf, .png, .jpg, .webp).'
      );
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      onToast('error', 'File Too Large', 'Please choose a blueprint file under 15 MB.');
      return;
    }
    setSelectedFile(file);
  };

  const openDiffPreview = (
    diff: BlueprintDiffResult,
    title: string,
    summary: string,
    sourceType: BlueprintUploadRecord['sourceType'],
    file?: File | null
  ) => {
    setPendingDiff({ diff, title, summary, sourceType, file });
    setSelectedAddKeys(new Set(diff.added.map((a) => a.key)));
    setSelectedUpdateKeys(new Set(diff.updated.map((u) => u.key)));
    // Pre-select dropped chapters only when explicitly excluded or user uploaded a fresh blueprint
    setSelectedDropKeys(new Set(diff.dropped.map((d) => d.key)));
    setDropMode('mark-excluded');
  };

  const handleAnalyzeUploadedBlueprint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (state.subjects.length === 0) {
      onToast('warning', 'No Syllabus Loaded', 'Load your DAV subjects first before analyzing a blueprint.');
      return;
    }
    if (inputMode === 'file' && !selectedFile) {
      onToast('warning', 'Select a Blueprint File', 'Upload a PDF or screenshot image of the DAV blueprint.');
      return;
    }
    if (inputMode === 'text' && !pastedText.trim()) {
      onToast('warning', 'Paste Blueprint Text', 'Paste your DAV chapter-wise blueprint table or list.');
      return;
    }

    setAnalyzing(true);
    try {
      let fileBase64: string | undefined;
      let mimeType: string | undefined;

      if (inputMode === 'file' && selectedFile) {
        fileBase64 = await blobToBase64(selectedFile);
        mimeType =
          selectedFile.type ||
          (selectedFile.name.toLowerCase().endsWith('.pdf')
            ? 'application/pdf'
            : selectedFile.name.toLowerCase().endsWith('.png')
              ? 'image/png'
              : 'image/jpeg');
      }

      const res = await apiAnalyzeBlueprint({
        examLabel: examLabel.trim() || undefined,
        targetSubjectId: targetSubjectId === 'auto' ? undefined : targetSubjectId,
        allSubjects: state.subjects.map((s) => ({
          id: s.id,
          name: s.name,
          totalMarks: s.totalMarks,
          chapters: s.chapters.map((c) => ({
            id: c.id,
            title: c.title,
            marksWeightage: c.marksWeightage,
          })),
        })),
        fileBase64,
        mimeType,
        fileName: selectedFile?.name,
        blueprintText: inputMode === 'text' ? pastedText.trim() : undefined,
        pyqSummaryBySubject: buildPyqSummaryMap(),
      });

      const diff = computeBlueprintDiff(
        state.subjects,
        res.subjects,
        state.pyqHotspotsData,
        res.blueprintId,
        res.examLabel,
        'uploaded-blueprint'
      );

      const sourceType: BlueprintUploadRecord['sourceType'] =
        inputMode === 'text'
          ? 'text'
          : (mimeType || '').startsWith('image/')
            ? 'image'
            : 'pdf';

      openDiffPreview(diff, res.title, res.summary, sourceType, selectedFile);
      onToast(
        'info',
        'Blueprint Analyzed — Review Changes Below',
        `Detected ${diff.added.length} new, ${diff.updated.length} updated, and ${diff.dropped.length} dropped chapters. Confirm to sync.`
      );
    } catch (err) {
      onToast(
        'error',
        'Blueprint Analysis Failed',
        err instanceof Error ? err.message : 'Unable to analyze this DAV blueprint.'
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleRunMandatoryAudit = async () => {
    if (state.subjects.length === 0) return;
    setAuditingAll(true);
    try {
      const targetSub = matrixSubjectId !== 'all' ? matrixSubjectId : undefined;
      const res = await apiAnalyzeBlueprint({
        examLabel: examLabel.trim() || `${state.examTitle} — Mandatory Blueprint Audit`,
        targetSubjectId: targetSub,
        allSubjects: state.subjects.map((s) => ({
          id: s.id,
          name: s.name,
          totalMarks: s.totalMarks,
          chapters: s.chapters.map((c) => ({
            id: c.id,
            title: c.title,
            marksWeightage: c.marksWeightage,
          })),
        })),
        auditMissingMode: true,
        pyqSummaryBySubject: buildPyqSummaryMap(),
      });

      const diff = computeBlueprintDiff(
        state.subjects,
        res.subjects,
        state.pyqHotspotsData,
        res.blueprintId,
        res.examLabel,
        'ai-audit'
      );

      openDiffPreview(diff, res.title, res.summary, 'audit', null);
      onToast(
        'success',
        'Mandatory Audit Ready for Review',
        `Analyzed ${diff.updated.length} chapters with exact DAV question-type splits.`
      );
    } catch (err) {
      onToast(
        'error',
        'Blueprint Audit Failed',
        err instanceof Error ? err.message : 'Could not run Gemini blueprint audit.'
      );
    } finally {
      setAuditingAll(false);
    }
  };

  const handleConfirmApplyDiff = async () => {
    if (!pendingDiff) return;
    const { diff, title, sourceType, file } = pendingDiff;

    // Persist uploaded blueprint PDF/image privately in IndexedDB for inline viewing later
    if (file) {
      try {
        await saveVaultPdf(diff.blueprintId, file);
      } catch (err) {
        console.warn('Could not persist blueprint file in IndexedDB:', err);
      }
    }

    const totalAnalyzed = selectedAddKeys.size + selectedUpdateKeys.size + selectedDropKeys.size;
    const changesSummary = [
      selectedAddKeys.size > 0 ? `+${selectedAddKeys.size} added` : null,
      selectedUpdateKeys.size > 0 ? `${selectedUpdateKeys.size} updated` : null,
      selectedDropKeys.size > 0
        ? `${selectedDropKeys.size} ${dropMode === 'remove' ? 'removed' : 'excluded'}`
        : null,
    ]
      .filter(Boolean)
      .join(' · ');

    const uploadRecord: BlueprintUploadRecord = {
      id: diff.blueprintId,
      title,
      examLabel: diff.examLabel,
      sourceType,
      fileName: file?.name,
      fileSizeBytes: file?.size,
      mimeType: file?.type,
      subjectIdsCovered: diff.coveredSubjectIds,
      chaptersAnalyzedCount: totalAnalyzed,
      changesAppliedSummary: changesSummary || 'Blueprint verified',
      uploadedAt: new Date().toISOString(),
    };

    onApplyBlueprintDiff(
      diff,
      {
        addKeys: selectedAddKeys,
        updateKeys: selectedUpdateKeys,
        dropKeys: selectedDropKeys,
        dropMode,
      },
      uploadRecord
    );

    setPendingDiff(null);
    setSelectedFile(null);
    setPastedText('');
  };

  const handlePreviewUploadedRecord = async (record: BlueprintUploadRecord) => {
    const stored = await getVaultPdf(record.id);
    if (!stored) {
      onToast(
        'warning',
        'Original Blueprint File Not Stored Locally',
        'Analysis data is preserved, but the uploaded file blob is not in this browser.'
      );
      return;
    }
    if (filePreview?.blobUrl) URL.revokeObjectURL(filePreview.blobUrl);
    const blobUrl = URL.createObjectURL(stored.blob);
    setFilePreview({
      title: record.title,
      mimeType: stored.mimeType || record.mimeType || 'application/pdf',
      blobUrl,
    });
  };

  // Flattened mandatory chapter matrix rows
  const matrixRows = useMemo(() => {
    const rows: Array<{
      subject: Subject;
      chapter: Chapter;
      pyqMarks: number;
      pyqAppearances: number;
    }> = [];
    for (const sub of state.subjects) {
      if (matrixSubjectId !== 'all' && sub.id !== matrixSubjectId) continue;
      for (const ch of sub.chapters) {
        const tier = ch.blueprintAnalysis?.priorityTier || 'Standard';
        if (matrixPriority !== 'All' && tier !== matrixPriority) continue;
        const hs = findChapterPyqHotspot(state.pyqHotspotsData, ch, sub);
        rows.push({
          subject: sub,
          chapter: ch,
          pyqMarks: hs?.totalPyqMarksSeen || 0,
          pyqAppearances: hs?.appearancesCount || 0,
        });
      }
    }
    // Sort: Must-Master -> High-ROI -> Standard -> Excluded, then highest blueprint marks first
    const rank: Record<ChapterBlueprintPriority, number> = {
      'Must-Master': 0,
      'High-ROI': 1,
      Standard: 2,
      Excluded: 3,
    };
    rows.sort((a, b) => {
      const ra = rank[a.chapter.blueprintAnalysis?.priorityTier || 'Standard'];
      const rb = rank[b.chapter.blueprintAnalysis?.priorityTier || 'Standard'];
      if (ra !== rb) return ra - rb;
      return (
        (b.chapter.blueprintAnalysis?.blueprintMarks ?? b.chapter.marksWeightage) -
        (a.chapter.blueprintAnalysis?.blueprintMarks ?? a.chapter.marksWeightage)
      );
    });
    return rows;
  }, [state.subjects, state.pyqHotspotsData, matrixSubjectId, matrixPriority]);

  const blueprintHistory = state.blueprintUploads || [];

  return (
    <div className="space-y-6">
      {/* Mandatory Blueprint Coverage Status Strip */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
              <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                Mandatory Chapter-Wise Blueprint Coverage
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                {coverage.analyzed} / {coverage.total} Chapters ({coverage.pct}%)
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {coverage.mustMaster} Must-Master chapters · {coverage.fromOfficialUpload} synced from uploaded official blueprints · {coverage.excluded} excluded
            </p>
          </div>

          <button
            type="button"
            disabled={auditingAll || analyzing || state.subjects.length === 0}
            onClick={() => void handleRunMandatoryAudit()}
            className="inline-flex items-center gap-2 rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-4 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/15 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            {auditingAll ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Auditing All Chapters...
              </>
            ) : (
              <>
                <RefreshCw className="h-3.5 w-3.5" />
                Run Gemini Blueprint Audit ({matrixSubjectId === 'all' ? 'All Subjects' : 'Selected Subject'})
              </>
            )}
          </button>
        </div>

        {/* Coverage progress bar */}
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${coverage.pct}%` }}
          />
        </div>
      </section>

      {/* Interactive Blueprint Change Preview (appears right before applying changes) */}
      {pendingDiff && (
        <section
          aria-label="Blueprint Change Preview"
          className="rounded-2xl border-2 border-indigo-500/50 bg-white dark:bg-[#111827] p-5 sm:p-6 space-y-5 shadow-lg"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                <Sparkles className="h-4 w-4" />
                <span>Blueprint Change Preview — Review Before Auto-Sync</span>
              </div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {pendingDiff.diff.examLabel}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
                {pendingDiff.summary}
              </p>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
                Safe sync: Your existing YouTube lectures, NotebookLM podcasts, notes, and Completed checkmarks are preserved automatically.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPendingDiff(null)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Dismiss blueprint preview"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* 3-bucket diff summary counts */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-4 py-3">
              <p className="text-slate-600 dark:text-slate-400">New Chapters to Add</p>
              <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                +{selectedAddKeys.size} / {pendingDiff.diff.added.length}
              </p>
            </div>
            <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/8 px-4 py-3">
              <p className="text-slate-600 dark:text-slate-400">Chapters to Update Marks &amp; Split</p>
              <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-indigo-700 dark:text-indigo-300">
                {selectedUpdateKeys.size} / {pendingDiff.diff.updated.length}
              </p>
            </div>
            <div className="rounded-xl border border-rose-500/25 bg-rose-500/8 px-4 py-3">
              <p className="text-slate-600 dark:text-slate-400">Dropped / Not in Blueprint</p>
              <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-rose-700 dark:text-rose-300">
                {selectedDropKeys.size} / {pendingDiff.diff.dropped.length}
              </p>
            </div>
          </div>

          {/* Bucket 1: Added Chapters */}
          {pendingDiff.diff.added.length > 0 && (
            <div className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                <PlusCircle className="h-3.5 w-3.5" />
                New Upcoming Chapters Detected ({pendingDiff.diff.added.length})
              </h3>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                {pendingDiff.diff.added.map((item) => {
                  const checked = selectedAddKeys.has(item.key);
                  return (
                    <label
                      key={item.key}
                      className="flex cursor-pointer items-start gap-3 px-4 py-2.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-900/40"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedAddKeys((prev) => {
                            const next = new Set(prev);
                            if (next.has(item.key)) next.delete(item.key);
                            else next.add(item.key);
                            return next;
                          })
                        }
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-slate-900 dark:text-slate-100">
                          {item.subjectName} · {item.chapterTitle}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                            {item.blueprintMarks}M
                          </span>{' '}
                          · {formatQuestionSplitShort(item.questionSplit)} · {item.priorityTier}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Bucket 2: Updated Chapters */}
          {pendingDiff.diff.updated.length > 0 && (
            <div className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                <FileCheck2 className="h-3.5 w-3.5" />
                Chapter Blueprint &amp; Weightage Updates ({pendingDiff.diff.updated.length})
              </h3>
              <div className="max-h-64 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                {pendingDiff.diff.updated.map((item) => {
                  const checked = selectedUpdateKeys.has(item.key);
                  const delta = item.newMarks - item.oldMarks;
                  return (
                    <label
                      key={item.key}
                      className="flex cursor-pointer items-start gap-3 px-4 py-2.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-900/40"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedUpdateKeys((prev) => {
                            const next = new Set(prev);
                            if (next.has(item.key)) next.delete(item.key);
                            else next.add(item.key);
                            return next;
                          })
                        }
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-slate-900 dark:text-slate-100">
                            {item.subjectName} · {item.currentTitle}
                          </span>
                          <span className="font-mono tabular-nums text-[11px] font-bold">
                            {item.oldMarks}M →{' '}
                            <span className="text-indigo-600 dark:text-indigo-400">
                              {item.newMarks}M
                            </span>
                            {delta !== 0 && (
                              <span
                                className={`ml-1 ${
                                  delta > 0
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                ({delta > 0 ? `+${delta}M` : `${delta}M`})
                              </span>
                            )}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          Split: {formatQuestionSplitShort(item.newSplit)} · Priority:{' '}
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            {item.priorityTier}
                          </span>
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Bucket 3: Dropped / Excluded Chapters */}
          {pendingDiff.diff.dropped.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-xs font-bold text-rose-700 dark:text-rose-300">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Chapters Not in Upcoming Blueprint ({pendingDiff.diff.dropped.length})
                </h3>
                <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-1 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setDropMode('mark-excluded')}
                    className={`rounded-md px-2.5 py-1 font-semibold transition-colors whitespace-nowrap ${
                      dropMode === 'mark-excluded'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Mark Excluded (Keep Media)
                  </button>
                  <button
                    type="button"
                    onClick={() => setDropMode('remove')}
                    className={`rounded-md px-2.5 py-1 font-semibold transition-colors whitespace-nowrap ${
                      dropMode === 'remove'
                        ? 'bg-rose-600 text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Remove From Syllabus
                  </button>
                </div>
              </div>
              <div className="max-h-48 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                {pendingDiff.diff.dropped.map((item) => {
                  const checked = selectedDropKeys.has(item.key);
                  return (
                    <label
                      key={item.key}
                      className="flex cursor-pointer items-start gap-3 px-4 py-2.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-900/40"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedDropKeys((prev) => {
                            const next = new Set(prev);
                            if (next.has(item.key)) next.delete(item.key);
                            else next.add(item.key);
                            return next;
                          })
                        }
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-slate-900 dark:text-slate-100">
                          {item.subjectName} · {item.chapterTitle}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {item.reason} · Previously {item.oldMarks}M ({item.status})
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Confirm / Cancel Actions */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 dark:border-slate-800 pt-4">
            <button
              type="button"
              onClick={() => setPendingDiff(null)}
              className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmApplyDiff()}
              disabled={
                selectedAddKeys.size + selectedUpdateKeys.size + selectedDropKeys.size === 0
              }
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 transition-colors"
            >
              <CheckCircle2 className="h-4 w-4" />
              Apply Changes &amp; Rebalance Schedule
            </button>
          </div>
        </section>
      )}

      {/* 2-Zone Blueprint Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* LEFT ZONE (5 cols): Upload DAV Exam Blueprint */}
        <section className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Upload Upcoming DAV Blueprint
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Detects changed chapters, extracts per-chapter marks &amp; question-type split, and previews changes before updating.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 dark:bg-slate-900 p-1">
              <button
                type="button"
                onClick={() => setInputMode('file')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  inputMode === 'file'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <FileUp className="h-3.5 w-3.5" />
                PDF / Image
              </button>
              <button
                type="button"
                onClick={() => setInputMode('text')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  inputMode === 'text'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <ClipboardList className="h-3.5 w-3.5" />
                Paste Text
              </button>
            </div>

            <form onSubmit={handleAnalyzeUploadedBlueprint} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="bp-subject-scope"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Blueprint Scope
                  </label>
                  <select
                    id="bp-subject-scope"
                    value={targetSubjectId}
                    onChange={(e) => setTargetSubjectId(e.target.value)}
                    disabled={analyzing}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="auto">Auto-Detect All Subjects</option>
                    {state.subjects.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name} Only
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="bp-exam-label"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Exam Name / Term
                  </label>
                  <input
                    id="bp-exam-label"
                    type="text"
                    value={examLabel}
                    onChange={(e) => setExamLabel(e.target.value)}
                    disabled={analyzing}
                    placeholder="e.g., PT-4 2026 or Annual Blueprint"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              {inputMode === 'file' ? (
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf,.pdf,image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleSelectFile(f);
                      e.target.value = '';
                    }}
                  />
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragActive(true);
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragActive(false);
                      const f = e.dataTransfer.files?.[0];
                      if (f) handleSelectFile(f);
                    }}
                    onClick={() => !analyzing && fileInputRef.current?.click()}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if ((e.key === 'Enter' || e.key === ' ') && !analyzing) {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }}
                    className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors ${
                      dragActive
                        ? 'border-indigo-500 bg-indigo-500/10'
                        : 'border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 hover:border-indigo-500/70'
                    }`}
                  >
                    <FileUp className="h-6 w-6 text-indigo-500" />
                    <p className="mt-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                      {selectedFile
                        ? selectedFile.name
                        : 'Drop DAV Blueprint PDF or Screenshot (PNG / JPG)'}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      Gemini Vision reads tables, chapter marks &amp; question splits automatically
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label
                    htmlFor="bp-paste-text"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Paste Chapter-Wise Blueprint Table or List
                  </label>
                  <textarea
                    id="bp-paste-text"
                    rows={5}
                    value={pastedText}
                    onChange={(e) => setPastedText(e.target.value)}
                    disabled={analyzing}
                    placeholder={`Example:\nMaths Annual Blueprint (70M):\nCh 5 Application of Percentage - 8M (1 MCQ, 1x3M SA, 1x4M Case)\nCh 11 Perimeter and Area - 7M (2 MCQ, 1x5M LA)...`}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none leading-relaxed"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={
                  analyzing ||
                  (inputMode === 'file' ? !selectedFile : !pastedText.trim())
                }
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 transition-colors"
              >
                {analyzing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Analyzing Blueprint &amp; Detecting Changes...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Analyze Blueprint &amp; Preview Changes
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Uploaded Blueprint History */}
          {blueprintHistory.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-3">
              <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Blueprint Sync History ({blueprintHistory.length})
              </h3>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                {blueprintHistory.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex items-start justify-between gap-2 px-3.5 py-3 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        {rec.sourceType === 'image' ? (
                          <ImageIcon className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                        ) : (
                          <FileText className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                        )}
                        <p className="truncate font-bold text-slate-900 dark:text-slate-100">
                          {rec.examLabel}
                        </p>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {rec.changesAppliedSummary} · {rec.chaptersAnalyzedCount} chapters
                      </p>
                    </div>
                    {(rec.sourceType === 'pdf' || rec.sourceType === 'image') && (
                      <button
                        type="button"
                        onClick={() => void handlePreviewUploadedRecord(rec)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 whitespace-nowrap"
                      >
                        <Eye className="h-3 w-3 text-indigo-500" />
                        View
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* RIGHT ZONE (7 cols): Mandatory Chapter-by-Chapter Blueprint Matrix */}
        <section className="lg:col-span-7 space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Every-Chapter Blueprint Matrix ({matrixRows.length})
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Marks, question-type split, Vault PYQ alignment, and priority for every chapter
                </p>
              </div>

              <select
                aria-label="Filter blueprint matrix by subject"
                value={matrixSubjectId}
                onChange={(e) => setMatrixSubjectId(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:border-indigo-500 focus:outline-none"
              >
                <option value="all">All Subjects</option>
                {state.subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(['All', 'Must-Master', 'High-ROI', 'Standard', 'Excluded'] as const).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setMatrixPriority(tier)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    matrixPriority === tier
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {tier}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            {matrixRows.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No chapters match this subject &amp; priority filter.
              </div>
            ) : (
              matrixRows.map(({ subject, chapter, pyqMarks }) => {
                const bp = chapter.blueprintAnalysis;
                const tier: ChapterBlueprintPriority = bp?.priorityTier || 'Standard';
                const style = PRIORITY_STYLES[tier];
                const splitText = bp ? formatQuestionSplitShort(bp.questionSplit) : 'Pending audit';
                const bpMarks = bp?.blueprintMarks ?? chapter.marksWeightage;

                return (
                  <article
                    key={chapter.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {subject.name}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className={`font-semibold ${style.text}`}>{style.label}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {bp?.sourceKind === 'uploaded-blueprint'
                              ? `Synced: ${bp.examLabel}`
                              : bp?.sourceKind === 'ai-audit'
                                ? 'Gemini Audited'
                                : 'PYQ Baseline'}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {chapter.title}
                        </h3>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="font-mono text-sm font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                          {bpMarks}M Blueprint
                        </p>
                        <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                          {pyqMarks > 0 ? `${pyqMarks}M in PYQs` : 'No PYQ yet'}
                        </p>
                      </div>
                    </div>

                    <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                      Question Split:{' '}
                      <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                        {splitText}
                      </span>
                    </p>

                    {bp?.pyqAlignmentNote && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                        {bp.pyqAlignmentNote}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800/80 pt-2.5">
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate max-w-md">
                        {bp?.studyFocusTip || 'Focus on blueprint question formats.'}
                      </p>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onOpenLecture(subject, chapter)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          <BookOpen className="h-3 w-3 text-indigo-500" />
                          Lecture Room
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenDpp(subject, chapter)}
                          className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500 whitespace-nowrap"
                        >
                          <Flame className="h-3 w-3" />
                          Blueprint DPP
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Inline Uploaded Blueprint File Preview Modal (PDF or Image) */}
      {filePreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`Blueprint Preview: ${filePreview.title}`}
        >
          <div className="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-2xl">
            <header className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
              <h3 className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                {filePreview.title}
              </h3>
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(filePreview.blobUrl);
                  setFilePreview(null);
                }}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close blueprint preview"
              >
                <X className="h-4 w-4" />
              </button>
            </header>
            <div className="flex-1 overflow-auto bg-slate-100 dark:bg-slate-950 flex items-center justify-center">
              {filePreview.mimeType.startsWith('image/') ? (
                <img
                  src={filePreview.blobUrl}
                  alt={filePreview.title}
                  className="max-h-full max-w-full object-contain p-4"
                />
              ) : (
                <iframe
                  src={filePreview.blobUrl}
                  title={filePreview.title}
                  className="h-full w-full border-0"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
