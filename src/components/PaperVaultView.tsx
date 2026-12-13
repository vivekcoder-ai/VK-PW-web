import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FileUp,
  Flame,
  Link2,
  Loader2,
  PlayCircle,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Video,
  X,
  AlertCircle,
} from 'lucide-react';
import type {
  AppState,
  BlueprintUploadRecord,
  Chapter,
  PyqChapterHotspot,
  PyqHotspotsData,
  PyqPaperSource,
  Subject,
} from '../types';
import { apiAnalyzePyqPaper } from '../utils/api';
import { extractYouTubeVideoId } from '../utils/media';
import {
  blobToBase64,
  deleteVaultPdf,
  getVaultPdf,
  listStoredVaultPdfIds,
  saveVaultPdf,
} from '../utils/paperVaultStorage';
import { BUILT_IN_PYQ_SOURCE_IDS, findSubjectPyqPattern } from '../data/pyqHotspots';
import type { BlueprintDiffResult } from '../utils/blueprintEngine';
import { BlueprintVaultSection } from './BlueprintVaultSection';

interface PaperVaultViewProps {
  state: AppState;
  initialSubjectId?: string;
  initialVaultMode?: 'papers' | 'blueprints';
  onMergePyqData: (incoming: Partial<PyqHotspotsData>) => void;
  onRemovePyqSource: (sourceId: string) => void;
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

interface QueueItem {
  id: string;
  kind: 'pdf' | 'youtube';
  label: string;
  file?: File;
  youtubeUrl?: string;
  status: 'queued' | 'analyzing' | 'done' | 'error';
  detail?: string;
  detectedSubject?: string;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function parseMultipleYouTubeLinks(rawText: string): Array<{ url: string; videoId: string }> {
  const matches = rawText.match(/https?:\/\/[^\s,;]+/gi) || [];
  const results: Array<{ url: string; videoId: string }> = [];
  const seen = new Set<string>();

  for (const raw of matches) {
    const cleaned = raw.replace(/[),.;]+$/g, '').trim();
    const vid = extractYouTubeVideoId(cleaned);
    if (vid && !seen.has(vid)) {
      seen.add(vid);
      results.push({ url: `https://youtu.be/${vid}`, videoId: vid });
    }
  }

  // Fallback: check if user pasted a single bare 11-char ID or URL without protocol
  if (results.length === 0 && rawText.trim()) {
    const tokens = rawText.split(/[\n,\s]+/).map((t) => t.trim()).filter(Boolean);
    for (const tok of tokens) {
      const vid = extractYouTubeVideoId(tok);
      if (vid && !seen.has(vid)) {
        seen.add(vid);
        results.push({ url: `https://youtu.be/${vid}`, videoId: vid });
      }
    }
  }

  return results;
}

export const PaperVaultView: React.FC<PaperVaultViewProps> = ({
  state,
  initialSubjectId,
  initialVaultMode,
  onMergePyqData,
  onRemovePyqSource,
  onApplyBlueprintDiff,
  onOpenLecture,
  onOpenDpp,
  onToast,
}) => {
  const pyqData = state.pyqHotspotsData;

  // Top-level Vault workspace switcher: Question Papers vs Exam Blueprints (Mandatory Chapter Analysis)
  const [vaultSection, setVaultSection] = useState<'papers' | 'blueprints'>(
    initialVaultMode || 'papers'
  );

  // Uploader state
  const [uploadMode, setUploadMode] = useState<'pdf' | 'youtube'>('pdf');
  const [selectedUploadSubject, setSelectedUploadSubject] = useState<string>('auto');
  const [examYearHint, setExamYearHint] = useState('');
  const [stagedFiles, setStagedFiles] = useState<File[]>([]);
  const [youtubeBatchText, setYoutubeBatchText] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [isProcessingQueue, setIsProcessingQueue] = useState(false);

  // Vault explorer state
  const [vaultViewTab, setVaultViewTab] = useState<'papers' | 'patterns'>('papers');
  const [filterSubjectId, setFilterSubjectId] = useState<string>(initialSubjectId || 'all');
  const [filterType, setFilterType] = useState<'all' | 'pdf' | 'youtube'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedSourceId, setExpandedSourceId] = useState<string | null>(null);
  const [reanalyzingId, setReanalyzingId] = useState<string | null>(null);

  // Stored PDF IDs from IndexedDB
  const [storedPdfIds, setStoredPdfIds] = useState<Set<string>>(new Set());

  // Inline viewer modals (iframe-safe — never uses window.open)
  const [pdfPreview, setPdfPreview] = useState<{
    title: string;
    fileName: string;
    blobUrl: string;
  } | null>(null);
  const [videoPreview, setVideoPreview] = useState<{
    title: string;
    videoId: string;
    sourceUrl: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (initialSubjectId && state.subjects.some((s) => s.id === initialSubjectId)) {
      setFilterSubjectId(initialSubjectId);
    }
  }, [initialSubjectId, state.subjects]);

  useEffect(() => {
    if (initialVaultMode) {
      setVaultSection(initialVaultMode);
    }
  }, [initialVaultMode]);

  const refreshStoredPdfIds = async () => {
    const ids = await listStoredVaultPdfIds();
    setStoredPdfIds(new Set(ids));
  };

  useEffect(() => {
    void refreshStoredPdfIds();
  }, [pyqData.analyzedSources.length]);

  // Clean up object URLs on preview close or unmount
  useEffect(() => {
    return () => {
      if (pdfPreview?.blobUrl) {
        URL.revokeObjectURL(pdfPreview.blobUrl);
      }
    };
  }, [pdfPreview]);

  const parsedYouTubeLinks = useMemo(
    () => parseMultipleYouTubeLinks(youtubeBatchText),
    [youtubeBatchText]
  );

  // Vault summary metrics
  const vaultStats = useMemo(() => {
    const sources = pyqData.analyzedSources || [];
    const pdfCount = sources.filter((s) => s.sourceType === 'pdf').length;
    const ytCount = sources.filter((s) => s.sourceType === 'youtube').length;
    const hotspots = Object.values(pyqData.byChapter || {});
    const totalSamples = hotspots.reduce((sum, h) => sum + (h.sampleQuestions?.length || 0), 0);
    return {
      totalPapers: sources.length,
      pdfCount,
      ytCount,
      hotspotChapters: hotspots.length,
      totalSamples,
    };
  }, [pyqData]);

  // Map sourceId -> matched chapters & questions extracted from that paper
  const chaptersBySourceId = useMemo(() => {
    const map = new Map<
      string,
      Array<{
        hotspot: PyqChapterHotspot;
        sourceQuestions: PyqChapterHotspot['sampleQuestions'];
      }>
    >();

    for (const hs of Object.values(pyqData.byChapter || {})) {
      for (const sid of hs.sourceIds || []) {
        const list = map.get(sid) || [];
        const sourceQuestions = (hs.sampleQuestions || []).filter((q) => q.sourceId === sid);
        list.push({ hotspot: hs, sourceQuestions });
        map.set(sid, list);
      }
    }

    for (const [, list] of map) {
      list.sort((a, b) => {
        const aM = a.sourceQuestions.reduce((s, q) => s + q.marks, 0) || a.hotspot.totalPyqMarksSeen;
        const bM = b.sourceQuestions.reduce((s, q) => s + q.marks, 0) || b.hotspot.totalPyqMarksSeen;
        return bM - aM;
      });
    }

    return map;
  }, [pyqData.byChapter]);

  // Filtered vault papers
  const filteredSources = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...(pyqData.analyzedSources || [])]
      .sort((a, b) => (b.analyzedAt || '').localeCompare(a.analyzedAt || ''))
      .filter((src) => {
        if (filterSubjectId !== 'all' && src.subjectId !== filterSubjectId) return false;
        if (filterType !== 'all' && src.sourceType !== filterType) return false;
        if (!q) return true;

        const basicMatch =
          src.title.toLowerCase().includes(q) ||
          src.subjectName.toLowerCase().includes(q) ||
          src.examYear.toLowerCase().includes(q) ||
          src.examBoard.toLowerCase().includes(q) ||
          (src.fileName || '').toLowerCase().includes(q) ||
          (src.analysisSummary || '').toLowerCase().includes(q);
        if (basicMatch) return true;

        const linked = chaptersBySourceId.get(src.id) || [];
        return linked.some(
          ({ hotspot, sourceQuestions }) =>
            hotspot.chapterTitle.toLowerCase().includes(q) ||
            hotspot.frequentlyAskedConcepts.some((c) => c.toLowerCase().includes(q)) ||
            sourceQuestions.some((sq) => sq.questionText.toLowerCase().includes(q))
        );
      });
  }, [pyqData.analyzedSources, filterSubjectId, filterType, searchQuery, chaptersBySourceId]);

  const handleAddPdfFiles = (files: FileList | File[]) => {
    const incoming = Array.from(files);
    const valid: File[] = [];
    for (const file of incoming) {
      if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
        onToast('warning', 'Skipped non-PDF file', `"${file.name}" is not a PDF question paper.`);
        continue;
      }
      if (file.size > 15 * 1024 * 1024) {
        onToast('warning', 'PDF Too Large', `"${file.name}" exceeds the 15 MB limit.`);
        continue;
      }
      valid.push(file);
    }
    if (valid.length === 0) return;

    setStagedFiles((prev) => {
      const existingKeys = new Set(prev.map((f) => `${f.name}::${f.size}`));
      const uniqueNew = valid.filter((f) => !existingKeys.has(`${f.name}::${f.size}`));
      return [...prev, ...uniqueNew];
    });
  };

  const buildSubjectPayload = (subjectSelector: string) => {
    if (subjectSelector === 'auto') {
      return {
        autoDetectSubject: true,
        allSubjects: state.subjects.map((s) => ({
          id: s.id,
          name: s.name,
          chapters: s.chapters.map((c) => ({ id: c.id, title: c.title })),
        })),
      };
    }
    const target = state.subjects.find((s) => s.id === subjectSelector);
    if (!target) {
      return {
        autoDetectSubject: true,
        allSubjects: state.subjects.map((s) => ({
          id: s.id,
          name: s.name,
          chapters: s.chapters.map((c) => ({ id: c.id, title: c.title })),
        })),
      };
    }
    return {
      subjectId: target.id,
      subjectName: target.name,
      chapters: target.chapters.map((c) => ({ id: c.id, title: c.title })),
    };
  };

  const handleRunVaultBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (state.subjects.length === 0) {
      onToast(
        'warning',
        'No Syllabus Loaded',
        'Load your DAV Class VII syllabus first so the Vault can map paper questions to chapters.'
      );
      return;
    }

    const items: QueueItem[] = [];
    if (uploadMode === 'pdf') {
      if (stagedFiles.length === 0) {
        onToast('warning', 'Select PDF Papers', 'Drop or choose at least one DAV question paper PDF.');
        return;
      }
      stagedFiles.forEach((file, idx) => {
        items.push({
          id: `q-pdf-${Date.now()}-${idx}`,
          kind: 'pdf',
          label: file.name,
          file,
          status: 'queued',
        });
      });
    } else {
      if (parsedYouTubeLinks.length === 0) {
        onToast(
          'warning',
          'Paste YouTube Paper Link(s)',
          'Paste one or more valid YouTube question paper links (youtu.be/... or youtube.com/watch?v=...).'
        );
        return;
      }
      parsedYouTubeLinks.forEach((entry, idx) => {
        items.push({
          id: `q-yt-${Date.now()}-${idx}`,
          kind: 'youtube',
          label: entry.url,
          youtubeUrl: entry.url,
          status: 'queued',
        });
      });
    }

    setQueue(items);
    setIsProcessingQueue(true);

    let successCount = 0;
    let totalChaptersMerged = 0;
    let totalQuestionsMerged = 0;
    let lastMergedSourceId: string | null = null;
    const subjectPayload = buildSubjectPayload(selectedUploadSubject);

    for (const item of items) {
      setQueue((prev) =>
        prev.map((q) => (q.id === item.id ? { ...q, status: 'analyzing', detail: 'Analyzing with Gemini...' } : q))
      );

      try {
        let pdfBase64: string | undefined;
        if (item.kind === 'pdf' && item.file) {
          pdfBase64 = await blobToBase64(item.file);
        }

        const res = await apiAnalyzePyqPaper({
          ...subjectPayload,
          youtubeUrl: item.kind === 'youtube' ? item.youtubeUrl : undefined,
          pdfBase64,
          fileName: item.file?.name,
          fileSizeBytes: item.file?.size,
          examYearHint: examYearHint.trim() || undefined,
        });

        // Save binary PDF persistently in IndexedDB keyed by sourceId
        if (item.kind === 'pdf' && item.file && res.sourceId) {
          try {
            await saveVaultPdf(res.sourceId, item.file);
          } catch (idbErr) {
            console.warn('Could not store PDF blob in IndexedDB:', idbErr);
          }
        }

        onMergePyqData(res.incomingPyqData);
        successCount++;
        totalChaptersMerged += res.matchedChaptersCount;
        totalQuestionsMerged += res.extractedQuestionsCount;
        lastMergedSourceId = res.sourceId;

        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id
              ? {
                  ...q,
                  status: 'done',
                  detectedSubject: res.detectedSubjectName,
                  detail: `${res.detectedSubjectName} · ${res.matchedChaptersCount} chapters · ${res.extractedQuestionsCount} questions merged`,
                }
              : q
          )
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Analysis failed.';
        setQueue((prev) =>
          prev.map((q) => (q.id === item.id ? { ...q, status: 'error', detail: msg } : q))
        );
      }
    }

    setIsProcessingQueue(false);
    await refreshStoredPdfIds();

    if (successCount > 0) {
      if (uploadMode === 'pdf') setStagedFiles([]);
      else setYoutubeBatchText('');
      if (lastMergedSourceId) {
        setExpandedSourceId(lastMergedSourceId);
        setVaultViewTab('papers');
      }
      onToast(
        'success',
        `Vault Analyzed ${successCount} ${successCount === 1 ? 'Paper' : 'Papers'}`,
        `Merged ${totalChaptersMerged} chapter hotspots & ${totalQuestionsMerged} PYQ questions without overwriting existing data.`
      );
    } else {
      onToast(
        'error',
        'Paper Analysis Failed',
        'Check the queue item error details and verify your link or PDF.'
      );
    }
  };

  const handlePreviewPdf = async (src: PyqPaperSource) => {
    const stored = await getVaultPdf(src.id);
    if (!stored) {
      onToast(
        'warning',
        'PDF File Not Found Locally',
        'This paper’s analysis is saved, but the original PDF file was cleared from browser storage. Re-upload it anytime to preview.'
      );
      return;
    }
    if (pdfPreview?.blobUrl) {
      URL.revokeObjectURL(pdfPreview.blobUrl);
    }
    const blobUrl = URL.createObjectURL(stored.blob);
    setPdfPreview({
      title: src.title,
      fileName: stored.fileName,
      blobUrl,
    });
  };

  const handleDownloadPdf = async (src: PyqPaperSource) => {
    const stored = await getVaultPdf(src.id);
    if (!stored) {
      onToast('warning', 'PDF Not Available', 'Original PDF blob is not stored in this browser.');
      return;
    }
    const url = URL.createObjectURL(stored.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = stored.fileName || `${src.title}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleReanalyzeSource = async (src: PyqPaperSource) => {
    setReanalyzingId(src.id);
    try {
      const targetSubject = state.subjects.find((s) => s.id === src.subjectId);
      const subjectPayload = targetSubject
        ? {
            subjectId: targetSubject.id,
            subjectName: targetSubject.name,
            chapters: targetSubject.chapters.map((c) => ({ id: c.id, title: c.title })),
          }
        : buildSubjectPayload('auto');

      if (src.sourceType === 'pdf') {
        const stored = await getVaultPdf(src.id);
        if (!stored) {
          throw new Error('Original PDF file is not stored in this browser. Upload the PDF again to re-analyze.');
        }
        const pdfBase64 = await blobToBase64(stored.blob);
        const res = await apiAnalyzePyqPaper({
          ...subjectPayload,
          pdfBase64,
          fileName: stored.fileName,
          fileSizeBytes: stored.sizeBytes,
          sourceIdOverride: src.id,
          examYearHint: src.examYear,
        });
        onMergePyqData(res.incomingPyqData);
        onToast(
          'success',
          'Re-Analyzed Vault PDF',
          `Refreshed ${res.matchedChaptersCount} chapters & ${res.extractedQuestionsCount} questions for ${res.detectedSubjectName}.`
        );
      } else {
        const url = src.sourceUrl || (src.videoId ? `https://youtu.be/${src.videoId}` : '');
        if (!url) throw new Error('No YouTube URL stored for this paper.');
        const res = await apiAnalyzePyqPaper({
          ...subjectPayload,
          youtubeUrl: url,
          sourceIdOverride: src.id,
          examYearHint: src.examYear,
        });
        onMergePyqData(res.incomingPyqData);
        onToast(
          'success',
          'Re-Analyzed Paper Video',
          `Refreshed ${res.matchedChaptersCount} chapters & ${res.extractedQuestionsCount} questions for ${res.detectedSubjectName}.`
        );
      }
    } catch (err) {
      onToast(
        'error',
        'Re-Analysis Failed',
        err instanceof Error ? err.message : 'Unable to re-analyze this paper.'
      );
    } finally {
      setReanalyzingId(null);
    }
  };

  const handleDeleteSource = async (src: PyqPaperSource) => {
    if (src.sourceType === 'pdf') {
      await deleteVaultPdf(src.id);
      await refreshStoredPdfIds();
    }
    onRemovePyqSource(src.id);
    if (expandedSourceId === src.id) setExpandedSourceId(null);
    onToast('info', 'Removed from Vault', `"${src.title}" removed from your Paper Vault.`);
  };

  const resolveChapterTarget = (
    subjectId: string,
    chapterId: string
  ): { subject: Subject; chapter: Chapter } | null => {
    const sub = state.subjects.find((s) => s.id === subjectId);
    if (!sub) return null;
    const ch = sub.chapters.find((c) => c.id === chapterId);
    if (!ch) return null;
    return { subject: sub, chapter: ch };
  };

  const selectedPatternSubject =
    filterSubjectId !== 'all'
      ? state.subjects.find((s) => s.id === filterSubjectId) || state.subjects[0] || null
      : state.subjects[0] || null;
  const activeSubjectPattern = selectedPatternSubject
    ? findSubjectPyqPattern(pyqData, selectedPatternSubject)
    : null;
  const activeSubjectHotspots = selectedPatternSubject
    ? Object.values(pyqData.byChapter || {})
        .filter((h) => h.subjectId === selectedPatternSubject.id)
        .sort((a, b) => b.totalPyqMarksSeen - a.totalPyqMarksSeen)
    : [];

  return (
    <div className="space-y-6">
      {/* Top Hero Header & Quantitative Vault Metrics */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Archive className="h-3.5 w-3.5 text-indigo-500" />
              <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                DAV Paper Vault &amp; PYQ Engine
              </span>
              <span aria-hidden="true">·</span>
              <span>Non-destructive Gemini analysis</span>
            </div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white text-balance">
              Upload DAV Question Paper PDFs or YouTube Links
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Every paper you add to your Vault is analyzed by Gemini to extract marking patterns, map recurring exam hotspots to your chapters, and auto-calibrate your chapter AI DPPs.
            </p>
          </div>
        </div>

        {/* Clean Tabular Metrics Strip (no pill enclosures) */}
        <div className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-200 dark:border-slate-800 pt-5 sm:grid-cols-5">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Papers in Vault</p>
            <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
              {vaultStats.totalPapers}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Uploaded PDFs</p>
            <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
              {vaultStats.pdfCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">YouTube Papers</p>
            <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-cyan-600 dark:text-cyan-400">
              {vaultStats.ytCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Hotspot Chapters</p>
            <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
              {vaultStats.hotspotChapters}
            </p>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <p className="text-xs text-slate-500 dark:text-slate-400">PYQ Questions</p>
            <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              {vaultStats.totalSamples}
            </p>
          </div>
        </div>

        {/* Vault Mode Switcher: Question Papers vs Exam Blueprints */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 pt-4">
          <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => setVaultSection('papers')}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                vaultSection === 'papers'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Question Papers Vault ({vaultStats.totalPapers})
            </button>
            <button
              type="button"
              onClick={() => setVaultSection('blueprints')}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                vaultSection === 'blueprints'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Exam Blueprints &amp; Chapter Analysis (Mandatory)
            </button>
          </div>
        </div>
      </section>

      {vaultSection === 'blueprints' ? (
        <BlueprintVaultSection
          state={state}
          initialSubjectId={initialSubjectId}
          onApplyBlueprintDiff={onApplyBlueprintDiff}
          onOpenLecture={onOpenLecture}
          onOpenDpp={onOpenDpp}
          onToast={onToast}
        />
      ) : (
      /* Main 2-Zone Vault Workspace */
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* LEFT ZONE (5 cols): Upload & Analyze Dropzone */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Add Papers to Vault
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Upload 1 or multiple PDFs, or paste YouTube paper links
              </p>
            </div>
          </div>

          {/* Source Type Segmented Selector */}
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 dark:bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => setUploadMode('pdf')}
              className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                uploadMode === 'pdf'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <FileUp className="h-3.5 w-3.5" />
              Upload PDF(s)
            </button>
            <button
              type="button"
              onClick={() => setUploadMode('youtube')}
              className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                uploadMode === 'youtube'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Link2 className="h-3.5 w-3.5" />
              YouTube Link(s)
            </button>
          </div>

          <form onSubmit={handleRunVaultBatch} className="space-y-4">
            {/* Subject Selection (Auto-Detect default!) */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="vault-subject-select"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Target Subject
                </label>
                <select
                  id="vault-subject-select"
                  value={selectedUploadSubject}
                  onChange={(e) => setSelectedUploadSubject(e.target.value)}
                  disabled={isProcessingQueue}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="auto">Auto-Detect Subject (Recommended)</option>
                  {state.subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="vault-year-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Exam Term / Year (Optional)
                </label>
                <input
                  id="vault-year-input"
                  type="text"
                  value={examYearHint}
                  onChange={(e) => setExamYearHint(e.target.value)}
                  disabled={isProcessingQueue}
                  placeholder="Auto-detect (or e.g. PT-4 2025)"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            {uploadMode === 'pdf' ? (
              <div className="space-y-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) handleAddPdfFiles(e.target.files);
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
                    if (e.dataTransfer.files) handleAddPdfFiles(e.dataTransfer.files);
                  }}
                  onClick={() => !isProcessingQueue && fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if ((e.key === 'Enter' || e.key === ' ') && !isProcessingQueue) {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-7 text-center transition-colors ${
                    dragActive
                      ? 'border-indigo-500 bg-indigo-500/10'
                      : 'border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 hover:border-indigo-500/70'
                  }`}
                >
                  <FileUp className="h-7 w-7 text-indigo-500" />
                  <p className="mt-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                    Drop DAV Question Paper PDFs here or click to browse
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    Supports multiple PDFs at once (up to 15 MB each) · Stored privately in browser Vault
                  </p>
                </div>

                {stagedFiles.length > 0 && (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40">
                    {stagedFiles.map((file, idx) => (
                      <div
                        key={`${file.name}-${idx}`}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                          <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                            {file.name}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400 shrink-0">
                            {formatBytes(file.size)}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={isProcessingQueue}
                          onClick={() =>
                            setStagedFiles((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="rounded p-1 text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-rose-500"
                          aria-label={`Remove ${file.name}`}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <label
                  htmlFor="vault-yt-textarea"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Paste 1 or Multiple YouTube Paper Links
                </label>
                <textarea
                  id="vault-yt-textarea"
                  rows={5}
                  value={youtubeBatchText}
                  onChange={(e) => setYoutubeBatchText(e.target.value)}
                  disabled={isProcessingQueue}
                  placeholder={`Paste single or multiple links (one per line or comma-separated):\nhttps://youtu.be/...\nSCI: https://www.youtube.com/watch?v=...`}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none leading-relaxed"
                />
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>
                    {parsedYouTubeLinks.length > 0 ? (
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                        {parsedYouTubeLinks.length} valid YouTube{' '}
                        {parsedYouTubeLinks.length === 1 ? 'link' : 'links'} detected
                      </span>
                    ) : (
                      'Supports youtube.com/watch?v=... and youtu.be/... links'
                    )}
                  </span>
                  {youtubeBatchText.trim() && !isProcessingQueue && (
                    <button
                      type="button"
                      onClick={() => setYoutubeBatchText('')}
                      className="font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={
                isProcessingQueue ||
                (uploadMode === 'pdf'
                  ? stagedFiles.length === 0
                  : parsedYouTubeLinks.length === 0)
              }
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 transition-colors"
            >
              {isProcessingQueue ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Analyzing Papers with Gemini...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  {uploadMode === 'pdf'
                    ? `Store & Analyze ${stagedFiles.length > 1 ? `${stagedFiles.length} PDFs` : 'PDF'} in Vault`
                    : `Analyze & Save ${parsedYouTubeLinks.length > 1 ? `${parsedYouTubeLinks.length} Videos` : 'Video'} in Vault`}
                </>
              )}
            </button>
          </form>

          {/* Live Batch Queue Log */}
          {queue.length > 0 && (
            <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Analysis Queue ({queue.filter((q) => q.status === 'done').length}/{queue.length})
                </p>
                {!isProcessingQueue && (
                  <button
                    type="button"
                    onClick={() => setQueue([])}
                    className="text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    Clear log
                  </button>
                )}
              </div>
              <div className="space-y-2">
                {queue.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3 text-xs"
                  >
                    {item.status === 'analyzing' && (
                      <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-indigo-500" />
                    )}
                    {item.status === 'done' && (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    )}
                    {item.status === 'error' && (
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                    )}
                    {item.status === 'queued' && (
                      <Archive className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-slate-800 dark:text-slate-200">
                        {item.label}
                      </p>
                      {item.detail && (
                        <p
                          className={`mt-0.5 text-[11px] leading-snug ${
                            item.status === 'error'
                              ? 'text-rose-600 dark:text-rose-400'
                              : item.status === 'done'
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {item.detail}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* RIGHT ZONE (7 cols): Stored Papers Vault & Subject Patterns */}
        <section className="lg:col-span-7 space-y-4">
          {/* Toolbar: View Switch + Filters + Search */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-1">
                <button
                  type="button"
                  onClick={() => setVaultViewTab('papers')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    vaultViewTab === 'papers'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  Stored Papers ({filteredSources.length})
                </button>
                <button
                  type="button"
                  onClick={() => setVaultViewTab('patterns')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    vaultViewTab === 'patterns'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  Subject Blueprints &amp; Hotspots
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter vault by subject"
                  value={filterSubjectId}
                  onChange={(e) => setFilterSubjectId(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="all">All Subjects</option>
                  {state.subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name}
                    </option>
                  ))}
                </select>

                {vaultViewTab === 'papers' && (
                  <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-1">
                    {(['all', 'pdf', 'youtube'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setFilterType(t)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          filterType === t
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        {t === 'all' ? 'All' : t === 'pdf' ? 'PDFs' : 'YouTube'}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {vaultViewTab === 'papers' && (
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search papers, exam years, chapters, or extracted PYQ questions..."
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 py-2 pl-9 pr-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
                />
              </div>
            )}
          </div>

          {vaultViewTab === 'papers' ? (
            /* Stored Papers List */
            filteredSources.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] p-8 text-center space-y-2">
                <Archive className="mx-auto h-7 w-7 text-slate-400" />
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  No matching papers in your Vault
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Try clearing your filters or upload a new DAV PDF / YouTube link on the left.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredSources.map((src) => {
                  const linkedChapters = chaptersBySourceId.get(src.id) || [];
                  const questionCount =
                    src.extractedQuestionsCount ??
                    linkedChapters.reduce((sum, item) => sum + item.sourceQuestions.length, 0);
                  const chapterCount = src.matchedChaptersCount ?? linkedChapters.length;
                  const isExpanded = expandedSourceId === src.id;
                  const isBuiltIn = BUILT_IN_PYQ_SOURCE_IDS.has(src.id);
                  const hasLocalPdf = src.sourceType === 'pdf' && storedPdfIds.has(src.id);
                  const isReanalyzing = reanalyzingId === src.id;

                  return (
                    <article
                      key={src.id}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden"
                    >
                      <div className="p-4 sm:p-5 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0">
                            <div
                              className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                                src.sourceType === 'pdf'
                                  ? 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-400'
                                  : 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {src.sourceType === 'pdf' ? (
                                <FileText className="h-4 w-4" />
                              ) : (
                                <Video className="h-4 w-4" />
                              )}
                            </div>

                            <div className="min-w-0 space-y-1">
                              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                                {src.title}
                              </h3>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                                <span className="font-semibold text-slate-800 dark:text-slate-200">
                                  {src.subjectName}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{src.examYear}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums font-semibold text-indigo-600 dark:text-indigo-400">
                                  {src.fullMarks}M
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">
                                  {chapterCount} ch · {questionCount} Qs
                                </span>
                                {src.fileSizeBytes ? (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono tabular-nums">
                                      {formatBytes(src.fileSizeBytes)}
                                    </span>
                                  </>
                                ) : null}
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {src.examBoard} · {src.difficultyLevel}
                                {isBuiltIn ? ' · Pre-loaded DAV 2025–26 Batch' : ''}
                              </p>
                            </div>
                          </div>
                        </div>

                        {src.analysisSummary && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            {src.analysisSummary}
                          </p>
                        )}

                        {/* Action Bar */}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800/80 pt-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedSourceId(isExpanded ? null : src.id)
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
                            >
                              {isExpanded ? (
                                <ChevronUp className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" />
                              )}
                              {isExpanded ? 'Hide Analysis' : `Inspect Analysis (${chapterCount} Ch)`}
                            </button>

                            {src.sourceType === 'pdf' && hasLocalPdf && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void handlePreviewPdf(src)}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                                >
                                  <Eye className="h-3.5 w-3.5 text-indigo-500" />
                                  View PDF
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDownloadPdf(src)}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                                  aria-label={`Download ${src.title}`}
                                >
                                  <Download className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}

                            {src.sourceType === 'youtube' && src.videoId && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setVideoPreview({
                                      title: src.title,
                                      videoId: src.videoId!,
                                      sourceUrl: src.sourceUrl || `https://youtu.be/${src.videoId}`,
                                    })
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                                >
                                  <PlayCircle className="h-3.5 w-3.5 text-rose-500" />
                                  Watch Paper
                                </button>
                                {src.sourceUrl && (
                                  <a
                                    href={src.sourceUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
                                  >
                                    YouTube
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                )}
                              </>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isReanalyzing}
                              onClick={() => void handleReanalyzeSource(src)}
                              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
                              title="Re-run Gemini analysis on this paper"
                            >
                              <RefreshCw
                                className={`h-3.5 w-3.5 ${isReanalyzing ? 'animate-spin text-indigo-500' : ''}`}
                              />
                              {isReanalyzing ? 'Analyzing...' : 'Re-Analyze'}
                            </button>

                            {!isBuiltIn && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteSource(src)}
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors whitespace-nowrap"
                                aria-label={`Remove ${src.title} from Vault`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Remove
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Expanded Extracted Analysis Accordion */}
                      {isExpanded && (
                        <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-4 sm:p-5 space-y-4">
                          {linkedChapters.length === 0 ? (
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              No chapter-level hotspots mapped for this paper yet. Click &ldquo;Re-Analyze&rdquo; to map questions to your chapters.
                            </p>
                          ) : (
                            <div className="space-y-3">
                              <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                                Extracted Chapter Hotspots &amp; Questions ({linkedChapters.length} chapters)
                              </p>

                              {linkedChapters.map(({ hotspot, sourceQuestions }) => {
                                const target = resolveChapterTarget(
                                  hotspot.subjectId,
                                  hotspot.chapterId
                                );
                                const paperMarks =
                                  sourceQuestions.reduce((s, q) => s + q.marks, 0) ||
                                  hotspot.totalPyqMarksSeen;

                                return (
                                  <div
                                    key={hotspot.chapterId}
                                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-3.5 space-y-2.5"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="min-w-0">
                                        <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                                          {hotspot.chapterTitle}
                                        </p>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                          <span className="font-mono tabular-nums font-semibold text-amber-600 dark:text-amber-400">
                                            {paperMarks}M in paper
                                          </span>
                                          <span aria-hidden="true"> · </span>
                                          <span>{hotspot.questionFormatsSeen.join(', ')}</span>
                                        </p>
                                      </div>

                                      {target && (
                                        <div className="flex items-center gap-1.5 shrink-0">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              onOpenLecture(target.subject, target.chapter)
                                            }
                                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                                          >
                                            <BookOpen className="h-3 w-3 text-indigo-500" />
                                            Lecture Room
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              onOpenDpp(target.subject, target.chapter)
                                            }
                                            className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500 whitespace-nowrap"
                                          >
                                            <Flame className="h-3 w-3" />
                                            PYQ DPP
                                          </button>
                                        </div>
                                      )}
                                    </div>

                                    {hotspot.frequentlyAskedConcepts.length > 0 && (
                                      <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                                        {hotspot.frequentlyAskedConcepts.slice(0, 3).map((c, i) => (
                                          <li key={i}>{c}</li>
                                        ))}
                                      </ul>
                                    )}

                                    {sourceQuestions.length > 0 && (
                                      <div className="space-y-1.5 border-t border-slate-100 dark:border-slate-800 pt-2">
                                        {sourceQuestions.map((sq) => (
                                          <div
                                            key={sq.id}
                                            className="text-[11px] leading-relaxed text-slate-700 dark:text-slate-300"
                                          >
                                            <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                                              {sq.questionNumber ? `${sq.questionNumber} ` : ''}
                                              [{sq.questionType} · {sq.marks}M]
                                            </span>{' '}
                                            {sq.questionText}
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )
          ) : (
            /* Subject Blueprints & Combined Hotspots Explorer */
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-5">
              {selectedPatternSubject && activeSubjectPattern ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                        {activeSubjectPattern.subjectName} — Combined DAV Paper Pattern
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        Full Marks:{' '}
                        <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                          {activeSubjectPattern.fullMarks}M
                        </span>{' '}
                        · Duration:{' '}
                        <span className="font-mono">{activeSubjectPattern.durationMinutes} min</span>{' '}
                        · Difficulty: {activeSubjectPattern.difficultyLevel}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      {activeSubjectPattern.sourceIds.length}{' '}
                      {activeSubjectPattern.sourceIds.length === 1 ? 'paper' : 'papers'} merged
                    </span>
                  </div>

                  {/* Marking Scheme Table */}
                  <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 text-slate-500 dark:text-slate-400">
                        <tr>
                          <th className="px-3.5 py-2.5 font-semibold">Section</th>
                          <th className="px-3.5 py-2.5 font-semibold">Formats</th>
                          <th className="px-3.5 py-2.5 font-semibold">Structure</th>
                          <th className="px-3.5 py-2.5 text-right font-semibold">Marks</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                        {activeSubjectPattern.sections.map((sec, i) => (
                          <tr key={i}>
                            <td className="px-3.5 py-2.5 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                              {sec.section}
                            </td>
                            <td className="px-3.5 py-2.5">{sec.questionTypes}</td>
                            <td className="px-3.5 py-2.5 font-mono tabular-nums whitespace-nowrap">
                              {sec.countAndMarks}
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-mono tabular-nums font-bold text-indigo-600 dark:text-indigo-400">
                              {sec.totalMarks}M
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Top Combined Hotspot Chapters */}
                  {activeSubjectHotspots.length > 0 && (
                    <div className="space-y-2.5">
                      <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        Ranked PYQ Hotspot Chapters ({activeSubjectHotspots.length})
                      </h4>
                      <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                        {activeSubjectHotspots.map((hs) => {
                          const target = resolveChapterTarget(hs.subjectId, hs.chapterId);
                          return (
                            <div
                              key={hs.chapterId}
                              className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <p className="font-bold text-slate-900 dark:text-slate-100">
                                  {hs.chapterTitle}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  <span className="font-mono tabular-nums font-semibold text-amber-600 dark:text-amber-400">
                                    {hs.totalPyqMarksSeen}M total
                                  </span>
                                  <span aria-hidden="true"> · </span>
                                  <span>
                                    Seen in {hs.appearancesCount}{' '}
                                    {hs.appearancesCount === 1 ? 'paper' : 'papers'}
                                  </span>
                                  <span aria-hidden="true"> · </span>
                                  <span>{hs.questionFormatsSeen.join(', ')}</span>
                                </p>
                              </div>
                              {target && (
                                <button
                                  type="button"
                                  onClick={() => onOpenDpp(target.subject, target.chapter)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-500 whitespace-nowrap"
                                >
                                  Practice PYQ DPP
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="py-6 text-center space-y-1">
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    Select a subject above to inspect its DAV paper blueprint
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Upload a paper PDF or YouTube link to automatically build its exam pattern.
                  </p>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
      )}

      {/* Inline PDF Viewer Modal (iframe-safe, never calls window.open) */}
      {pdfPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`PDF Preview: ${pdfPreview.title}`}
        >
          <div className="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-2xl">
            <header className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                  {pdfPreview.title}
                </h3>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {pdfPreview.fileName}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={pdfPreview.blobUrl}
                  download={pdfPreview.fileName}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download PDF
                </a>
                <button
                  type="button"
                  onClick={() => setPdfPreview(null)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Close PDF preview"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </header>
            <div className="flex-1 bg-slate-100 dark:bg-slate-950">
              <iframe
                src={pdfPreview.blobUrl}
                title={pdfPreview.title}
                className="h-full w-full border-0"
              />
            </div>
          </div>
        </div>
      )}

      {/* Inline YouTube Paper Player Modal */}
      {videoPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`Paper Video: ${videoPreview.title}`}
        >
          <div className="flex w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-2xl">
            <header className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
              <h3 className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                {videoPreview.title}
              </h3>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={videoPreview.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  Open on YouTube
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setVideoPreview(null)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Close video player"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </header>
            <div className="aspect-video w-full bg-black">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${videoPreview.videoId}?rel=0`}
                title={videoPreview.title}
                className="h-full w-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
