import React, { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Database,
  Download,
  FileUp,
  ListVideo,
  Loader2,
  RotateCcw,
  Sparkles,
  Upload,
  X,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import type { AppState, ExamBlueprint, Subject, WeightageTier } from '../types';
import { SUBJECT_COLORS } from '../data/sampleSyllabus';
import { extractPdfForGemini } from '../utils/pdfParser';
import { apiParseSyllabus } from '../utils/api';
import { autoScheduleChapters } from '../utils/scheduler';

interface ExamConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  state: AppState;
  onUpdateExamMeta: (
    examTitle: string,
    examDate: string,
    pt3ExamTitle: string,
    pt3ExamDate: string
  ) => void;
  onImportParsedSyllabus: (subjects: Subject[], blueprint: ExamBlueprint, examTitle: string) => void;
  onOpenPlaylistImporter: () => void;
  onOpenBackupManager?: () => void;
  onLoadSample: () => void;
  onExportJson: () => void;
  onImportJson: (jsonText: string) => void;
  onResetAll: () => void;
  onToast: (type: 'success' | 'error' | 'info' | 'warning', title: string, detail?: string) => void;
}

export const ExamConfigModal: React.FC<ExamConfigModalProps> = ({
  isOpen,
  onClose,
  state,
  onUpdateExamMeta,
  onImportParsedSyllabus,
  onOpenPlaylistImporter,
  onOpenBackupManager,
  onLoadSample,
  onExportJson,
  onImportJson,
  onResetAll,
  onToast,
}) => {
  const [examTitle, setExamTitle] = useState(state.examTitle);
  const [examDate, setExamDate] = useState(state.examDate);
  const [pt3ExamTitle, setPt3ExamTitle] = useState(state.pt3ExamTitle || 'PT-4 Examination');
  const [pt3ExamDate, setPt3ExamDate] = useState(state.pt3ExamDate);
  const [isDragging, setIsDragging] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfStage, setPdfStage] = useState('');
  const [pdfProgress, setPdfProgress] = useState(0);
  const [pdfSummary, setPdfSummary] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const pdfInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setExamTitle(state.examTitle);
      setExamDate(state.examDate);
      setPt3ExamTitle(state.pt3ExamTitle || 'PT-4 Examination');
      setPt3ExamDate(state.pt3ExamDate);
    }
  }, [isOpen, state.examTitle, state.examDate, state.pt3ExamTitle, state.pt3ExamDate]);

  if (!isOpen) return null;

  const handleSaveMeta = (e: React.FormEvent) => {
    e.preventDefault();
    if (!examDate || !pt3ExamDate) {
      onToast('warning', 'Both PT-4 exam date and full-syllabus target date are required');
      return;
    }
    onUpdateExamMeta(
      examTitle.trim() || 'DAV Class VII — Full Syllabus Target',
      examDate,
      pt3ExamTitle.trim() || 'PT-4 Examination',
      pt3ExamDate
    );
    onToast(
      'success',
      'Exam Milestones Updated',
      'Pending chapters have been rebalanced to your full-syllabus deadline.'
    );
    onClose();
  };

  const processPdfFile = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      onToast('error', 'Please upload a valid PDF file');
      return;
    }

    setPdfLoading(true);
    setPdfSummary(null);
    setPdfProgress(5);
    setPdfStage('Initializing PDF reader...');

    try {
      const extracted = await extractPdfForGemini(file, (stage, pct) => {
        setPdfStage(stage);
        setPdfProgress(pct);
      });

      setPdfStage('Applying Smart Final-Exam Filter & extracting blueprint with Gemini AI...');
      setPdfProgress(92);

      const parsed = await apiParseSyllabus({
        extractedText: extracted.extractedText,
        pdfBase64: extracted.pdfBase64,
        fileName: file.name,
      });

      const nowId = Date.now();
      let freshTerm2Count = 0;
      let carryoverRevCount = 0;

      const newSubjects: Subject[] = (parsed.subjects || []).map((s, sIdx) => {
        const subId = `sub-pdf-${nowId}-${sIdx}`;
        const rawTier = Number(s.tier);
        const tier: WeightageTier = rawTier === 1 || rawTier === 2 || rawTier === 3 ? rawTier : 2;
        return {
          id: subId,
          name: s.name || `Subject ${sIdx + 1}`,
          color: SUBJECT_COLORS[sIdx % SUBJECT_COLORS.length],
          tier,
          totalMarks: Number(s.totalMarks) || 70,
          chapters: (s.chapters || []).map((ch, cIdx) => {
            const isCarryover =
              ch.recommendedStatus === 'Needs Revision' ||
              ch.termOrigin === 'Term-1 Carryover' ||
              /carryover|term[-\s]?1|half[-\s]?yearly/i.test(ch.termOrigin || '');
            if (isCarryover) {
              carryoverRevCount++;
            } else {
              freshTerm2Count++;
            }
            return {
              id: `ch-pdf-${nowId}-${sIdx}-${cIdx}`,
              subjectId: subId,
              title: ch.title || `Chapter ${cIdx + 1}`,
              marksWeightage: Number(ch.marksWeightage) || 5,
              status: isCarryover ? 'Needs Revision' : 'Pending',
              termOrigin: isCarryover ? 'Term-1 Carryover' : 'Term-2',
              youtubeUrl: '',
              driveAudioUrl: '',
              notes:
                ch.notes?.trim() ||
                (isCarryover
                  ? '[Term-I Carryover · Final Exam Included]'
                  : '[Term-II · Final Exam]'),
              scheduledDate: '',
            };
          }),
        };
      });

      if (newSubjects.length === 0) {
        throw new Error('No subjects or chapters could be detected in this PDF.');
      }

      const scheduledSubjects = autoScheduleChapters(newSubjects, examDate || state.examDate, {
        includeBacklog: true,
      });

      const newBlueprint: ExamBlueprint = {
        examName: parsed.examName || examTitle || 'DAV Annual Examination',
        totalMarks: Number(parsed.totalMarks) || 70,
        durationMinutes: Number(parsed.durationMinutes) || 180,
        sections: (parsed.blueprintSections || []).map((sec, idx) => ({
          id: `bp-${nowId}-${idx}`,
          name: sec.name || `Section ${idx + 1}`,
          questionType: sec.questionType || 'MCQ',
          count: Math.max(1, Number(sec.count) || 4),
          marksPerQuestion: Math.max(1, Number(sec.marksPerQuestion) || 1),
          description: sec.description || '',
        })),
      };

      const excludedCount = Math.max(0, Number(parsed.excludedTerm1Count) || 0);
      setPdfProgress(100);
      setPdfSummary(
        `Smart Final-Exam Filter applied across ${scheduledSubjects.length} subjects: ${freshTerm2Count} fresh Term-2 chapters (Phase 1), ${carryoverRevCount} Term-1 Carryover chapters auto-tagged for Final Revision Queue (Phase 2)${excludedCount > 0 ? `, and ${excludedCount} non-final Term-1 chapters excluded` : ''}${extracted.usedBinaryFallback ? ' (via Gemini Vision PDF stream)' : ''}.`
      );

      onImportParsedSyllabus(scheduledSubjects, newBlueprint, newBlueprint.examName);
      setExamTitle(newBlueprint.examName);
      onToast(
        'success',
        'Final-Exam Syllabus & Blueprint Imported',
        `${freshTerm2Count} Phase 1 Term-2 + ${carryoverRevCount} Phase 2 Final Revision chapters auto-scheduled${excludedCount > 0 ? ` · ${excludedCount} non-final Term-1 chapters excluded` : ''}.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'PDF import failed.';
      onToast('error', 'PDF Import Failed', msg);
    } finally {
      setPdfLoading(false);
    }
  };

  const handleJsonUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportJson(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="exam-config-title"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4">
          <div>
            <h2 id="exam-config-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Exam Configuration & PDF Importer
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Set target exam date, auto-import DAV syllabus PDFs, or back up your study data.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close configuration modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-6 p-6">
          {/* DAV Syllabus & Blueprint PDF Auto-Importer */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  DAV Syllabus & Blueprint PDF Auto-Importer
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Auto-excludes non-final Term-1 chapters, auto-tags Final-Exam Term-1 Carryover as Needs Revision, and extracts fresh Term-2 chapters &amp; blueprint rules.
                </p>
              </div>
              <span className="text-xs font-mono text-cyan-600 dark:text-cyan-400 whitespace-nowrap shrink-0">
                PDF.js + Gemini AI
              </span>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) void processPdfFile(dropped);
              }}
              className={`rounded-xl border border-dashed p-6 text-center transition-colors ${
                isDragging
                  ? 'border-indigo-500 bg-indigo-500/10'
                  : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60'
              }`}
            >
              <input
                ref={pdfInputRef}
                type="file"
                accept=".pdf,application/pdf"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void processPdfFile(file);
                  e.target.value = '';
                }}
              />

              {pdfLoading ? (
                <div className="space-y-3 py-2">
                  <Loader2 className="mx-auto h-7 w-7 animate-spin text-indigo-500" />
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{pdfStage}</p>
                  <div className="mx-auto h-2 w-full max-w-sm overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className="h-full bg-indigo-500 transition-all duration-300"
                      style={{ width: `${pdfProgress}%` }}
                    />
                  </div>
                  <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {pdfProgress}% complete
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <FileUp className="mx-auto h-8 w-8 text-indigo-500 dark:text-indigo-400" />
                  <div>
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                      Drop your DAV Syllabus or Exam Blueprint PDF here
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Supports text-based and scanned PDFs (auto-falls back to Gemini Vision if scanned)
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => pdfInputRef.current?.click()}
                      className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors whitespace-nowrap"
                    >
                      <Upload className="h-4 w-4" />
                      Choose PDF File
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onLoadSample();
                        onClose();
                      }}
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
                    >
                      <Sparkles className="h-4 w-4 text-cyan-500" />
                      Load Official DAV Class 7 Syllabus
                    </button>
                  </div>
                </div>
              )}

              {pdfSummary && (
                <div className="mt-4 flex items-center justify-center gap-2 rounded-lg bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{pdfSummary}</span>
                </div>
              )}
            </div>
          </section>

          <hr className="border-slate-200 dark:border-slate-800" />

          {/* Subject YouTube Playlist Auto-Mapper Shortcut */}
          <section className="flex flex-col gap-3 rounded-xl border border-rose-500/30 bg-rose-500/8 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Subject YouTube Playlist Auto-Mapper
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Paste any subject&apos;s YouTube playlist URL to auto-group multi-part chapter videos and get a Missing Videos report.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPlaylistImporter();
              }}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 transition-colors whitespace-nowrap shrink-0"
            >
              <ListVideo className="h-4 w-4" />
              Import Subject Playlist
            </button>
          </section>

          <hr className="border-slate-200 dark:border-slate-800" />

          {/* Dual Milestone Exam Settings (PT-4 + Full Syllabus Goal) */}
          <form onSubmit={handleSaveMeta} className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Exam Milestones &amp; Completion Deadlines
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Track both your upcoming PT-4 exam start date and your full-syllabus target date (drives auto-scheduling).
              </p>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  PT-4 Checkpoint Title
                </label>
                <input
                  type="text"
                  value={pt3ExamTitle}
                  onChange={(e) => setPt3ExamTitle(e.target.value)}
                  placeholder="PT-4 Examination"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  PT-4 Start Date
                </label>
                <div className="relative">
                  <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-cyan-500" />
                  <input
                    type="date"
                    value={pt3ExamDate}
                    onChange={(e) => setPt3ExamDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Full Syllabus Goal Title
                </label>
                <input
                  type="text"
                  value={examTitle}
                  onChange={(e) => setExamTitle(e.target.value)}
                  placeholder="DAV Class VII — Full Syllabus Target (Before 1 Feb)"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Full Syllabus Completion Date
                </label>
                <div className="relative">
                  <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-indigo-500" />
                  <input
                    type="date"
                    value={examDate}
                    onChange={(e) => setExamDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-500 transition-colors"
              >
                Save Milestones &amp; Rebalance
              </button>
            </div>
          </form>

          <hr className="border-slate-200 dark:border-slate-800" />

          {/* Portable Backup & Reset */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Data Backup & Portability (Local Storage)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Export your complete subjects, chapters, notes, blueprint, revision queue, and mock history as a portable JSON file.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              {onOpenBackupManager && (
                <button
                  type="button"
                  onClick={onOpenBackupManager}
                  className="inline-flex items-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/12 px-4 py-2 text-xs font-semibold text-cyan-800 dark:text-cyan-300 hover:bg-cyan-500/20 transition-colors"
                >
                  <Database className="h-4 w-4 text-cyan-500" />
                  Open Backup / Sync (Progress + Audios)
                </button>
              )}
              <button
                type="button"
                onClick={onExportJson}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <Download className="h-4 w-4 text-cyan-500" />
                Export JSON Backup
              </button>

              <input
                ref={jsonInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={handleJsonUpload}
              />
              <button
                type="button"
                onClick={() => jsonInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <Upload className="h-4 w-4 text-indigo-500" />
                Import JSON Backup
              </button>

              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="ml-auto inline-flex items-center gap-2 rounded-lg border border-rose-500/30 px-3.5 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors"
                >
                  <RotateCcw className="h-4 w-4" />
                  Clear All Data
                </button>
              ) : (
                <div className="ml-auto flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5">
                  <AlertTriangle className="h-4 w-4 text-rose-500" />
                  <span className="text-xs font-medium text-rose-600 dark:text-rose-300">Confirm reset?</span>
                  <button
                    type="button"
                    onClick={() => {
                      onResetAll();
                      setConfirmReset(false);
                      onClose();
                    }}
                    className="rounded bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-500"
                  >
                    Yes, Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="rounded px-2 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
