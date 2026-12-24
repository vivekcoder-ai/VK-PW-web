import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Download,
  FileJson,
  HardDrive,
  Headphones,
  Loader2,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import type { AppState } from '../types';
import {
  exportAudioLibraryChunked,
  getAudioLibraryStats,
  importAudioLibraryChunked,
  type AudioBackupProgress,
  type AudioLibraryStats,
  type RestoredAudioMeta,
} from '../utils/audioStorage';
import { getTodayISO } from '../utils/scheduler';

interface BackupRestoreModalProps {
  isOpen: boolean;
  onClose: () => void;
  state: AppState;
  onImportProgressJson: (jsonText: string) => boolean;
  onAudiosRestored: (restored: RestoredAudioMeta[]) => void;
  onToast: (
    type: 'success' | 'error' | 'info' | 'warning',
    title: string,
    detail?: string
  ) => void;
}

function formatSizeMb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0.00 MB';
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatSizeKb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export const BackupRestoreModal: React.FC<BackupRestoreModalProps> = ({
  isOpen,
  onClose,
  state,
  onImportProgressJson,
  onAudiosRestored,
  onToast,
}) => {
  const progressInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);

  const [audioStats, setAudioStats] = useState<AudioLibraryStats>({
    count: 0,
    totalSizeBytes: 0,
    items: [],
  });
  const [loadingStats, setLoadingStats] = useState(false);

  const [section1Status, setSection1Status] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [section2Status, setSection2Status] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [audioBusyMode, setAudioBusyMode] = useState<'export' | 'import' | null>(null);
  const [audioProgress, setAudioProgress] = useState<AudioBackupProgress | null>(null);

  const refreshAudioStats = useCallback(async () => {
    setLoadingStats(true);
    try {
      const stats = await getAudioLibraryStats();
      setAudioStats(stats);
    } finally {
      setLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      setSection1Status(null);
      setSection2Status(null);
      void refreshAudioStats();
    }
  }, [isOpen, refreshAudioStats]);

  // Compute lightweight stats for Section 1 display
  const progressMeta = useMemo(() => {
    const totalChapters = state.subjects.reduce((sum, s) => sum + s.chapters.length, 0);
    const completedChapters = state.subjects.reduce(
      (sum, s) => sum + s.chapters.filter((c) => c.status === 'Completed').length,
      0
    );
    const mappedVideos = state.subjects.reduce(
      (sum, s) =>
        sum +
        s.chapters.reduce(
          (cSum, c) => cSum + (c.videos?.length || (c.youtubeUrl ? 1 : 0)),
          0
        ),
      0
    );
    const vaultPapersCount = state.pyqHotspotsData?.analyzedSources?.length || 0;
    const bookLinksCount = Object.values(state.subjectBookLinks || {}).reduce(
      (sum, entry) => {
        if (Array.isArray(entry)) {
          return sum + entry.filter((b) => Boolean(b?.url?.trim())).length;
        }
        return sum + (typeof entry === 'string' && String(entry).trim() ? 1 : 0);
      },
      0
    );
    const generatedPapersCount = Object.keys(state.generatedFinalPapers || {}).length;
    const mockHistoryCount = state.mockHistory?.length || 0;
    let approxBytes = 0;
    try {
      approxBytes = new Blob([JSON.stringify(state)]).size;
    } catch {
      approxBytes = 0;
    }
    return {
      totalChapters,
      completedChapters,
      mappedVideos,
      vaultPapersCount,
      bookLinksCount,
      generatedPapersCount,
      mockHistoryCount,
      approxBytes,
    };
  }, [state]);

  // Map chapterId -> "Subject · Chapter" for neat display of stored IndexedDB audio files
  const chapterTitleById = useMemo(() => {
    const map = new Map<string, string>();
    state.subjects.forEach((s) => {
      s.chapters.forEach((c) => {
        map.set(c.id, `${s.name} · ${c.title}`);
      });
    });
    return map;
  }, [state.subjects]);

  if (!isOpen) return null;

  // ---- Section 1: Lightweight Progress & Links Export / Import ----
  const handleExportProgress = () => {
    setSection1Status(null);
    try {
      const dateStamp = getTodayISO();
      const filename = `VK_Topper_Progress_${dateStamp}.json`;
      const payload = {
        backupType: 'vk-pw-topper-progress',
        exportedAt: new Date().toISOString(),
        ...state,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      });
      triggerBlobDownload(blob, filename);

      const detail = `Downloaded ${filename} (${formatSizeKb(blob.size)}) — excludes heavy audio files.`;
      setSection1Status({ type: 'success', message: detail });
      onToast('success', 'Progress & Links Exported', detail);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to export progress JSON.';
      setSection1Status({ type: 'error', message: msg });
      onToast('error', 'Progress Export Failed', msg);
    }
  };

  const handleImportProgressFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setSection1Status(null);
    try {
      const text = await file.text();
      // Guard against uploading an Audio Library backup into Section 1
      try {
        const preview = JSON.parse(text) as { backupType?: string; audios?: unknown };
        if (
          preview?.backupType === 'vk-pw-topper-audio-library' ||
          (Array.isArray(preview?.audios) && !('subjects' in preview))
        ) {
          const msg =
            'This is an Audio Library backup file. Please upload it in Section 2 (Audio Files Backup) below.';
          setSection1Status({ type: 'error', message: msg });
          onToast('warning', 'Wrong Backup Section', msg);
          return;
        }
      } catch {
        // Let onImportProgressJson show the standard JSON error
      }

      const ok = onImportProgressJson(text);
      if (ok) {
        const msg = `Restored progress, links, ticks, notes, and settings from ${file.name}.`;
        setSection1Status({ type: 'success', message: msg });
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not read the selected JSON file.';
      setSection1Status({ type: 'error', message: msg });
      onToast('error', 'Import Failed', msg);
    }
  };

  // ---- Section 2: Separate IndexedDB Audio Library Export / Import ----
  const handleExportAudios = async () => {
    if (audioBusyMode) return;
    setSection2Status(null);
    setAudioBusyMode('export');
    setAudioProgress({ current: 0, total: audioStats.count || 1, fileName: 'Preparing...', percent: 5 });

    try {
      const { blob, count, totalSizeBytes } = await exportAudioLibraryChunked((prog) => {
        setAudioProgress(prog);
      });
      const dateStamp = getTodayISO();
      const filename = `VK_Topper_Audios_${dateStamp}.json`;
      triggerBlobDownload(blob, filename);

      const detail = `Exported ${count} ${count === 1 ? 'audio file' : 'audio files'} (${formatSizeMb(totalSizeBytes)}) to ${filename}.`;
      setSection2Status({ type: 'success', message: detail });
      onToast('success', 'Audio Library Exported', detail);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to export audio files from IndexedDB.';
      setSection2Status({ type: 'error', message: msg });
      onToast('error', 'Audio Export Failed', msg);
    } finally {
      setAudioBusyMode(null);
      setAudioProgress(null);
    }
  };

  const handleImportAudiosFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || audioBusyMode) return;

    setSection2Status(null);
    setAudioBusyMode('import');
    setAudioProgress({
      current: 0,
      total: 1,
      fileName: `Reading ${file.name}...`,
      percent: 5,
    });

    try {
      const { restored, totalSizeBytes } = await importAudioLibraryChunked(file, (prog) => {
        setAudioProgress(prog);
      });

      onAudiosRestored(restored);
      await refreshAudioStats();

      const detail = `Restored ${restored.length} ${restored.length === 1 ? 'audio file' : 'audio files'} (${formatSizeMb(totalSizeBytes)}) into local IndexedDB storage.`;
      setSection2Status({ type: 'success', message: detail });
      onToast('success', 'Audio Library Restored', detail);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to restore audio files into IndexedDB.';
      setSection2Status({ type: 'error', message: msg });
      onToast('error', 'Audio Restore Failed', msg);
    } finally {
      setAudioBusyMode(null);
      setAudioProgress(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="backup-restore-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-cyan-500/25 bg-white dark:bg-[#080c14] shadow-2xl">
        {/* Header */}
        <header className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800/90 px-6 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-400">
              <Database className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="backup-restore-title"
                className="text-base font-bold text-slate-900 dark:text-white truncate"
              >
                Backup &amp; Restore Manager
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Two-part portable backup built to stay fast and safe on 4GB RAM devices.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={Boolean(audioBusyMode)}
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 disabled:opacity-40"
            aria-label="Close Backup and Restore Manager"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        {/* Scrollable Two-Section Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-7">
          {/* SECTION 1: Lightweight Progress & Links Backup (.json) */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <FileJson className="h-4 w-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                    1. Lightweight Progress &amp; Links Backup (.json)
                  </h3>
                </div>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  Saves the complete unified lightweight state from <code className="font-mono text-[11px]">localStorage</code> — subjects, ticks, Hard/Backlog flags, YouTube &amp; Drive book links, Vault PYQs &amp; blueprints, PT-4 portion, generated DAV exam papers, DPP/mock history, notes, and settings. Excludes heavy audio files so it stays tiny.
                </p>
              </div>
            </div>

            {/* Quiet unboxed metadata strip */}
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
              <span>{state.subjects.length} Subjects</span>
              <span aria-hidden="true">·</span>
              <span>
                {progressMeta.completedChapters}/{progressMeta.totalChapters} Done
              </span>
              <span aria-hidden="true">·</span>
              <span>{progressMeta.mappedVideos} Video Links</span>
              <span aria-hidden="true">·</span>
              <span>{progressMeta.vaultPapersCount} Vault Papers</span>
              <span aria-hidden="true">·</span>
              <span>{progressMeta.bookLinksCount} Book Links</span>
              <span aria-hidden="true">·</span>
              <span>{progressMeta.mockHistoryCount} Mocks</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-cyan-700 dark:text-cyan-400">
                ~{formatSizeKb(progressMeta.approxBytes)} JSON
              </span>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={Boolean(audioBusyMode)}
                onClick={handleExportProgress}
                className="inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-cyan-500 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <Download className="h-4 w-4" />
                Export Progress &amp; Links (.json)
              </button>

              <input
                ref={progressInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => void handleImportProgressFile(e)}
              />
              <button
                type="button"
                disabled={Boolean(audioBusyMode)}
                onClick={() => progressInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#111827] px-4 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <Upload className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                Import Progress &amp; Links (.json)
              </button>
            </div>

            {section1Status && (
              <div
                className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs ${
                  section1Status.type === 'success'
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                    : 'border-rose-500/35 bg-rose-500/10 text-rose-800 dark:text-rose-300'
                }`}
              >
                {section1Status.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                )}
                <span>{section1Status.message}</span>
              </div>
            )}
          </section>

          <hr className="border-slate-200 dark:border-slate-800" />

          {/* SECTION 2: Separate Audio Library Backup & Restore */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <Headphones className="h-4 w-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                    2. Audio Files Backup (IndexedDB Audio Library)
                  </h3>
                </div>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  Separately backs up ONLY your locally uploaded NotebookLM podcast audio files stored in <code className="font-mono text-[11px]">IndexedDB</code> (with chapter mapping, filename, and MIME type) using asynchronous chunked reading so your browser never freezes.
                </p>
              </div>
              <button
                type="button"
                disabled={loadingStats || Boolean(audioBusyMode)}
                onClick={() => void refreshAudioStats()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                title="Refresh IndexedDB audio storage stats"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingStats ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>

            {/* Live IndexedDB Storage Counter */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0f1624] px-4 py-3.5">
              <div className="flex items-center gap-3">
                <HardDrive className="h-4 w-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Locally Stored Audio Files (IndexedDB)
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {audioStats.count === 0
                      ? 'No local audio files stored yet — upload podcasts in any chapter Lecture Room.'
                      : 'Ready for chunked export or cross-device restore.'}
                  </p>
                </div>
              </div>
              <div className="text-right font-mono tabular-nums">
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  {audioStats.count} {audioStats.count === 1 ? 'Audio' : 'Audios'}
                </p>
                <p className="text-xs font-semibold text-cyan-700 dark:text-cyan-400">
                  {formatSizeMb(audioStats.totalSizeBytes)}
                </p>
              </div>
            </div>

            {/* Compact list of stored audio mappings when present */}
            {audioStats.items.length > 0 && (
              <div className="max-h-36 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                {audioStats.items.map((item) => (
                  <div
                    key={item.chapterId}
                    className="flex items-center justify-between gap-3 px-3.5 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {item.fileName}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {chapterTitleById.get(item.chapterId) || `Chapter ID: ${item.chapterId}`}
                      </p>
                    </div>
                    <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                      {formatSizeMb(item.sizeBytes)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Live Progress Bar during Chunked Export / Import */}
            {audioBusyMode && audioProgress && (
              <div className="rounded-xl border border-cyan-500/35 bg-cyan-500/10 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="inline-flex items-center gap-2 font-semibold text-cyan-800 dark:text-cyan-300">
                    <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                    {audioBusyMode === 'export'
                      ? `Exporting ${audioProgress.current} of ${audioProgress.total} ${
                          audioProgress.total === 1 ? 'audio' : 'audios'
                        }...`
                      : `Restoring ${audioProgress.current} of ${audioProgress.total} ${
                          audioProgress.total === 1 ? 'audio' : 'audios'
                        }...`}
                  </span>
                  <span className="font-mono tabular-nums font-bold text-cyan-700 dark:text-cyan-300">
                    {audioProgress.percent}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-cyan-500 transition-[width] duration-150"
                    style={{ width: `${Math.max(4, Math.min(100, audioProgress.percent))}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                  Processing: {audioProgress.fileName}
                </p>
              </div>
            )}

            {/* Audio Export / Import Buttons */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={Boolean(audioBusyMode) || audioStats.count === 0}
                onClick={() => void handleExportAudios()}
                className="inline-flex items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/12 px-4 py-2.5 text-xs font-semibold text-cyan-800 dark:text-cyan-300 hover:bg-cyan-500/20 disabled:opacity-45 transition-colors whitespace-nowrap"
              >
                <Download className="h-4 w-4" />
                Export Audio Backup (.json)
              </button>

              <input
                ref={audioInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => void handleImportAudiosFile(e)}
              />
              <button
                type="button"
                disabled={Boolean(audioBusyMode)}
                onClick={() => audioInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#111827] px-4 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45 transition-colors whitespace-nowrap"
              >
                <Upload className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                Import Audio Backup (.json)
              </button>
            </div>

            {section2Status && (
              <div
                className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs ${
                  section2Status.type === 'success'
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                    : 'border-rose-500/35 bg-rose-500/10 text-rose-800 dark:text-rose-300'
                }`}
              >
                {section2Status.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                )}
                <span>{section2Status.message}</span>
              </div>
            )}
          </section>
        </div>

        {/* Footer */}
        <footer className="flex items-center justify-between gap-4 border-t border-slate-200 dark:border-slate-800/90 px-6 py-3.5 text-xs text-slate-500 dark:text-slate-400">
          <span>Tip: Restore Section 1 (Progress) first, then Section 2 (Audios) on a new device.</span>
          <button
            type="button"
            disabled={Boolean(audioBusyMode)}
            onClick={onClose}
            className="rounded-lg px-4 py-1.5 font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
          >
            Done
          </button>
        </footer>
      </div>
    </div>
  );
};
