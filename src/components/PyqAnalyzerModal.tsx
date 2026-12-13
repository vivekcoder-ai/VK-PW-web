import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileUp,
  Flame,
  Loader2,
  Plus,
  Sparkles,
  Video,
  X,
} from 'lucide-react';
import type { PyqHotspotsData, Subject } from '../types';
import { apiAnalyzePyqPaper } from '../utils/api';
import { findSubjectPyqPattern } from '../data/pyqHotspots';

interface PyqAnalyzerModalProps {
  isOpen: boolean;
  initialSubjectId?: string;
  subjects: Subject[];
  pyqHotspotsData: PyqHotspotsData;
  onClose: () => void;
  onMergePyqData: (incoming: Partial<PyqHotspotsData>) => void;
  onToast: (type: 'success' | 'error' | 'info' | 'warning', title: string, detail?: string) => void;
}

export const PyqAnalyzerModal: React.FC<PyqAnalyzerModalProps> = ({
  isOpen,
  initialSubjectId,
  subjects,
  pyqHotspotsData,
  onClose,
  onMergePyqData,
  onToast,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'append'>('overview');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    initialSubjectId || subjects[0]?.id || ''
  );

  // Append form state
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [examYearHint, setExamYearHint] = useState('Annual Exam 2024–25');
  const [pdfFile, setPdfFile] = useState<{ name: string; base64: string } | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [lastResult, setLastResult] = useState<{
    summary: string;
    matchedChaptersCount: number;
    extractedQuestionsCount: number;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Only reset selected subject when modal opens or initialSubjectId prop changes
  useEffect(() => {
    if (!isOpen) return;
    if (initialSubjectId && subjects.some((s) => s.id === initialSubjectId)) {
      setSelectedSubjectId(initialSubjectId);
    } else if (subjects.length > 0 && !subjects.some((s) => s.id === selectedSubjectId)) {
      setSelectedSubjectId(subjects[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialSubjectId]);

  if (!isOpen) return null;

  const targetSubject = subjects.find((s) => s.id === selectedSubjectId) || subjects[0] || null;
  const activePattern = targetSubject
    ? findSubjectPyqPattern(pyqHotspotsData, targetSubject)
    : null;

  const totalSources = pyqHotspotsData.analyzedSources.length;
  const totalHotspotChapters = Object.keys(pyqHotspotsData.byChapter).length;
  const subjectHotspots = targetSubject
    ? Object.values(pyqHotspotsData.byChapter)
        .filter((h) => h.subjectId === targetSubject.id)
        .sort((a, b) => b.totalPyqMarksSeen - a.totalPyqMarksSeen)
    : [];

  const handleSelectPdf = (file: File) => {
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      onToast('error', 'Invalid File', 'Please select a PDF question paper.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      onToast('error', 'File Too Large', 'Please choose a PDF file under 15 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      setPdfFile({ name: file.name, base64 });
      setYoutubeUrl('');
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyzeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetSubject) return;
    if (!youtubeUrl.trim() && !pdfFile) {
      onToast(
        'warning',
        'Provide a Paper Source',
        'Paste a YouTube question paper link or select a PDF paper first.'
      );
      return;
    }

    setAnalyzing(true);
    setLastResult(null);
    try {
      const res = await apiAnalyzePyqPaper({
        subjectId: targetSubject.id,
        subjectName: targetSubject.name,
        chapters: targetSubject.chapters.map((c) => ({ id: c.id, title: c.title })),
        youtubeUrl: youtubeUrl.trim() || undefined,
        pdfBase64: pdfFile?.base64 || undefined,
        fileName: pdfFile?.name || undefined,
        examYearHint: examYearHint.trim() || undefined,
      });

      onMergePyqData(res.incomingPyqData);
      setLastResult({
        summary: res.summary,
        matchedChaptersCount: res.matchedChaptersCount,
        extractedQuestionsCount: res.extractedQuestionsCount,
      });
      setYoutubeUrl('');
      setPdfFile(null);
      onToast(
        'success',
        `Merged ${res.matchedChaptersCount} PYQ Hotspots`,
        `Appended ${res.extractedQuestionsCount} questions into ${targetSubject.name} without overwriting existing papers.`
      );
    } catch (err) {
      onToast(
        'error',
        'Paper Analysis Failed',
        err instanceof Error ? err.message : 'Unable to analyze question paper.'
      );
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="DAV PYQ Papers & Exam Hotspots"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-2xl">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-6 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Flame className="h-3.5 w-3.5 text-amber-500" />
              <span className="font-semibold text-amber-700 dark:text-amber-300">
                DAV PYQ Intelligence Base
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {totalSources} Papers Analyzed · {totalHotspotChapters} Hotspot Chapters
              </span>
            </div>
            <h2 className="mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-50">
              Question Paper Patterns &amp; Incremental PYQ Merger
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            aria-label="Close PYQ analyzer modal"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        {/* Sub-nav Tabs + Target Subject Selector */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 px-6 py-3">
          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'overview'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Exam Patterns &amp; Hotspots ({totalSources})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('append')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'append'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
              Append More Papers (YouTube / PDF)
            </button>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="pyq-subject-select"
              className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap"
            >
              Subject:
            </label>
            <select
              id="pyq-subject-select"
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {activeTab === 'overview' ? (
            <>
              {/* Active Subject DAV Pattern Breakdown */}
              {activePattern ? (
                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {activePattern.subjectName} — DAV Annual Exam Pattern
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        Full Marks: <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">{activePattern.fullMarks}M</span> · Time: <span className="font-mono">{activePattern.durationMinutes} min</span> · Difficulty: <span className="font-semibold text-slate-800 dark:text-slate-200">{activePattern.difficultyLevel}</span>
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      AI DPP Auto-Calibrated ✓
                    </span>
                  </div>

                  {/* Section-by-Section Marking Table */}
                  <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 text-slate-500 dark:text-slate-400">
                        <tr>
                          <th className="px-3.5 py-2.5 font-semibold">Section</th>
                          <th className="px-3.5 py-2.5 font-semibold">Question Formats</th>
                          <th className="px-3.5 py-2.5 font-semibold">Structure</th>
                          <th className="px-3.5 py-2.5 text-right font-semibold">Marks</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                        {activePattern.sections.map((sec, idx) => (
                          <tr key={idx}>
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

                  {/* Top PYQ Hotspots for this Subject */}
                  {subjectHotspots.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        Highest-Weightage PYQ Chapters ({subjectHotspots.length} mapped)
                      </p>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {subjectHotspots.slice(0, 8).map((hs) => (
                          <div
                            key={hs.chapterId}
                            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-3 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
                                {hs.chapterTitle}
                              </span>
                              <span className="font-mono tabular-nums font-bold text-amber-600 dark:text-amber-400 shrink-0">
                                {hs.totalPyqMarksSeen}M
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {hs.questionFormatsSeen.join(' · ')}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center space-y-2">
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    No PYQ papers analyzed yet for {targetSubject?.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Switch to &ldquo;Append More Papers&rdquo; to analyze a YouTube question paper video or PDF for this subject.
                  </p>
                </div>
              )}

              {/* All Analyzed Paper Sources List */}
              <section className="space-y-3">
                <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  All Analyzed Paper Sources Stored in pyqHotspotsData ({totalSources})
                </h3>
                <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
                  {pyqHotspotsData.analyzedSources.map((src) => (
                    <div
                      key={src.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 dark:text-slate-100">
                            {src.subjectName}
                          </span>
                          <span aria-hidden="true" className="text-slate-400">·</span>
                          <span className="text-slate-600 dark:text-slate-300">{src.examYear}</span>
                          <span aria-hidden="true" className="text-slate-400">·</span>
                          <span className="font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                            {src.fullMarks}M
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {src.examBoard} · {src.difficultyLevel}
                        </p>
                      </div>
                      {src.sourceUrl && (
                        <a
                          href={src.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
                        >
                          <Video className="h-3.5 w-3.5" />
                          Open Paper Video
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            </>
          ) : (
            /* Incremental Append Form (YouTube Video OR PDF) */
            <form onSubmit={handleAnalyzeSubmit} className="space-y-5">
              <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/8 p-4 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                <p className="font-semibold text-indigo-700 dark:text-indigo-300">
                  Non-Destructive Incremental Merge
                </p>
                <p className="mt-1">
                  Adding a new YouTube question paper video or PDF merges new recurring concepts, PYQ marks, and sample questions directly into <span className="font-mono">pyqHotspotsData</span> while preserving all 6 initial 2025–26 papers and any earlier batches.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="pyq-yt-url"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    YouTube Question Paper Video URL
                  </label>
                  <input
                    id="pyq-yt-url"
                    type="text"
                    value={youtubeUrl}
                    onChange={(e) => {
                      setYoutubeUrl(e.target.value);
                      if (e.target.value.trim()) setPdfFile(null);
                    }}
                    placeholder="https://youtu.be/... or https://www.youtube.com/watch?v=..."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="pyq-year-hint"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Exam Year / Term Label
                  </label>
                  <input
                    id="pyq-year-hint"
                    type="text"
                    value={examYearHint}
                    onChange={(e) => setExamYearHint(e.target.value)}
                    placeholder="e.g., Annual Exam 2024–25 or PT-4 2025"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                <span className="text-[11px] font-semibold text-slate-400">OR UPLOAD PAPER PDF</span>
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              </div>

              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleSelectPdf(f);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 px-4 py-4 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:border-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                >
                  <FileUp className="h-4 w-4" />
                  {pdfFile ? `Selected PDF: ${pdfFile.name}` : 'Choose DAV Question Paper PDF (up to 15 MB)'}
                </button>
              </div>

              {lastResult && (
                <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 text-xs text-emerald-900 dark:text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500 mt-0.5" />
                  <div>
                    <p className="font-bold">
                      Merged {lastResult.matchedChaptersCount} chapters &amp; {lastResult.extractedQuestionsCount} sample questions!
                    </p>
                    <p className="mt-0.5 leading-relaxed">{lastResult.summary}</p>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('overview')}
                  className="rounded-lg px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Back to Overview
                </button>
                <button
                  type="submit"
                  disabled={analyzing || (!youtubeUrl.trim() && !pdfFile)}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60 transition-colors"
                >
                  {analyzing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Analyzing Paper with Gemini...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Analyze &amp; Merge into {targetSubject?.name}
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
