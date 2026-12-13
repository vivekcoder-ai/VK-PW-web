import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  ListVideo,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Video,
  X,
} from 'lucide-react';
import type { ChapterVideoPart, Subject } from '../types';
import { apiImportYoutubePlaylist, type PlaylistImportResponse } from '../utils/api';
import {
  buildYouTubeSearchLink,
  extractYouTubePlaylistId,
  getChapterVideos,
  parseManualVideoInputs,
} from '../utils/media';

interface PlaylistImportModalProps {
  isOpen: boolean;
  initialSubjectId?: string;
  subjects: Subject[];
  onClose: () => void;
  onApplyPlaylistMapping: (
    subjectId: string,
    mappingByChapterId: Record<string, ChapterVideoPart[]>,
    mode: 'merge' | 'replace'
  ) => void;
  onAttachQuickVideos: (subjectId: string, chapterId: string, videos: ChapterVideoPart[]) => void;
  onToast: (type: 'success' | 'error' | 'info' | 'warning', title: string, detail?: string) => void;
}

export const PlaylistImportModal: React.FC<PlaylistImportModalProps> = ({
  isOpen,
  initialSubjectId,
  subjects,
  onClose,
  onApplyPlaylistMapping,
  onAttachQuickVideos,
  onToast,
}) => {
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    initialSubjectId || subjects[0]?.id || ''
  );
  const [playlistUrl, setPlaylistUrl] = useState('');
  const [showManualFallback, setShowManualFallback] = useState(false);
  const [manualVideoLines, setManualVideoLines] = useState('');
  const [mergeMode, setMergeMode] = useState<'merge' | 'replace'>('replace');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<PlaylistImportResponse | null>(null);
  const [showUnmatched, setShowUnmatched] = useState(false);
  const [quickFillInputs, setQuickFillInputs] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isOpen) return;
    if (initialSubjectId && subjects.some((s) => s.id === initialSubjectId)) {
      setSelectedSubjectId(initialSubjectId);
    } else if (subjects.length > 0) {
      setSelectedSubjectId((prev) =>
        subjects.some((s) => s.id === prev) ? prev : subjects[0].id
      );
    }
    setError(null);
    // Only reset subject selection when the modal opens or initialSubjectId changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialSubjectId]);

  if (!isOpen) return null;

  const activeSubject = subjects.find((s) => s.id === selectedSubjectId) || null;
  const detectedPlaylistId = extractYouTubePlaylistId(playlistUrl);

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSubject) {
      setError('Please select a subject first.');
      return;
    }
    if (!playlistUrl.trim() && !manualVideoLines.trim()) {
      setError('Paste a YouTube Playlist URL (or video links in Manual Fallback) to import.');
      return;
    }
    if (playlistUrl.trim() && !detectedPlaylistId) {
      setError(
        'Could not detect a valid YouTube playlist ID ("list=..."). Paste a full YouTube playlist link such as https://www.youtube.com/playlist?list=PL...'
      );
      return;
    }

    setLoading(true);
    setError(null);
    setReport(null);

    try {
      const result = await apiImportYoutubePlaylist({
        playlistUrl: playlistUrl.trim() || undefined,
        manualVideoLines: manualVideoLines.trim() || undefined,
        subjectName: activeSubject.name,
        chapters: activeSubject.chapters.map((c) => ({ id: c.id, title: c.title })),
      });

      const mappingByChapterId: Record<string, ChapterVideoPart[]> = {};
      result.matchedChapters.forEach((m) => {
        if (m.videos.length > 0) {
          mappingByChapterId[m.chapterId] = m.videos;
        }
      });

      if (Object.keys(mappingByChapterId).length > 0) {
        onApplyPlaylistMapping(activeSubject.id, mappingByChapterId, mergeMode);
      }

      setReport(result);
      setQuickFillInputs({});
      onToast(
        'success',
        'Playlist Auto-Mapped',
        `${result.matchedChapters.length}/${activeSubject.chapters.length} ${activeSubject.name} chapters mapped (${result.totalVideosMapped} videos). ${result.missingChapters.length} missing.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Playlist import failed.';
      setError(msg);
      if (/private|blocked|extract/i.test(msg)) {
        setShowManualFallback(true);
      }
      onToast('error', 'Playlist Import Failed', msg);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickAttachMissing = (chapterId: string, chapterTitle: string) => {
    if (!activeSubject) return;
    const raw = (quickFillInputs[chapterId] || '').trim();
    if (!raw) return;

    const existingCh = activeSubject.chapters.find((c) => c.id === chapterId);
    const existingVideos = existingCh ? getChapterVideos(existingCh) : [];
    const merged = parseManualVideoInputs(raw, chapterTitle, existingVideos);

    if (merged.length === existingVideos.length) {
      onToast('error', 'Invalid YouTube Link', 'Paste a valid youtube.com/watch?v=... or youtu.be/... link.');
      return;
    }

    onAttachQuickVideos(activeSubject.id, chapterId, merged);
    setQuickFillInputs((prev) => ({ ...prev, [chapterId]: '' }));
    // Move chapter from missing -> matched inside live report
    setReport((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        totalVideosMapped: prev.totalVideosMapped + (merged.length - existingVideos.length),
        missingChapters: prev.missingChapters.filter((m) => m.chapterId !== chapterId),
        matchedChapters: [
          ...prev.matchedChapters,
          { chapterId, chapterTitle, videos: merged },
        ],
      };
    });
    onToast('success', 'Video Attached', `${chapterTitle} is now Video Ready (${merged.length} ${merged.length === 1 ? 'Part' : 'Parts'}).`);
  };

  const resetForAnother = () => {
    setReport(null);
    setPlaylistUrl('');
    setManualVideoLines('');
    setError(null);
    setShowUnmatched(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="playlist-importer-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-2xl">
        {/* Header */}
        <header className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400">
              <ListVideo className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="playlist-importer-title"
                className="text-lg font-bold text-slate-900 dark:text-slate-50"
              >
                Import Subject YouTube Playlist
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Extracts all playlist videos, groups multi-part lectures per chapter, and reports missing chapters automatically.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close playlist importer"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {!report ? (
            <form onSubmit={(e) => void handleImport(e)} className="space-y-5">
              {/* Step 1: Select Subject */}
              <div>
                <label
                  htmlFor="playlist-subject-select"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  1. Target Subject
                </label>
                <select
                  id="playlist-subject-select"
                  value={selectedSubjectId}
                  onChange={(e) => {
                    setSelectedSubjectId(e.target.value);
                    setError(null);
                  }}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  {subjects.map((sub) => {
                    const mappedCount = sub.chapters.filter((c) => getChapterVideos(c).length > 0).length;
                    return (
                      <option key={sub.id} value={sub.id}>
                        {sub.name} — {sub.chapters.length} chapters ({mappedCount} with video)
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Step 2: Paste YouTube Playlist URL */}
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="playlist-url-input"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    2. YouTube Playlist URL
                  </label>
                  {playlistUrl.trim() && (
                    <span
                      className={`text-[11px] font-mono font-semibold ${
                        detectedPlaylistId
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {detectedPlaylistId
                        ? `Playlist ID: ${detectedPlaylistId}`
                        : 'Missing list= parameter'}
                    </span>
                  )}
                </div>
                <input
                  id="playlist-url-input"
                  type="text"
                  value={playlistUrl}
                  onChange={(e) => {
                    setPlaylistUrl(e.target.value);
                    setError(null);
                  }}
                  placeholder="https://www.youtube.com/playlist?list=PLxxxxxxxxxxxxxxxx"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Works with any public or unlisted DAV Guru / YouTube playlist link (watch URLs containing <span className="font-mono">list=...</span> also work).
                </p>
              </div>

              {/* Mapping Mode */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 px-4 py-3">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  If a chapter already has videos:
                </span>
                <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 p-1">
                  <button
                    type="button"
                    onClick={() => setMergeMode('replace')}
                    className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                      mergeMode === 'replace'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Replace Matched
                  </button>
                  <button
                    type="button"
                    onClick={() => setMergeMode('merge')}
                    className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                      mergeMode === 'merge'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Append New Parts
                  </button>
                </div>
              </div>

              {/* Optional Manual Video List Fallback */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowManualFallback((v) => !v)}
                  className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <span>Manual Video List Fallback (Optional — for private playlists)</span>
                  {showManualFallback ? (
                    <ChevronUp className="h-4 w-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-slate-400" />
                  )}
                </button>
                {showManualFallback && (
                  <div className="border-t border-slate-200 dark:border-slate-800 p-4 space-y-2">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Paste one video per line as <span className="font-mono">YouTube URL | Video Title</span> and Gemini will auto-group multi-part lectures into your chapters.
                    </p>
                    <textarea
                      rows={4}
                      value={manualVideoLines}
                      onChange={(e) => setManualVideoLines(e.target.value)}
                      placeholder={'https://youtu.be/dQw4w9WgXcQ | Ch 4 Acids Bases Part 1\nhttps://youtu.be/abcdefghijk | Ch 4 Acids Bases Part 2'}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {error && (
                <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3.5 text-xs text-rose-700 dark:text-rose-300">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading || !activeSubject}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60 transition-colors"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Extracting &amp; Auto-Mapping Playlist...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Extract &amp; Auto-Map to Chapters
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            /* Import Summary Report */
            <div className="space-y-5">
              {/* Top Summary Banner */}
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0" />
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        Import Summary Report — {activeSubject?.name}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        Playlist: <span className="font-semibold">{report.playlistTitle}</span>
                      </p>
                    </div>
                  </div>
                  <span className="font-mono tabular-nums text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    {report.totalVideosMapped} / {report.totalVideosExtracted} videos mapped
                  </span>
                </div>
              </div>

              {/* 3 KPI Counters */}
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/8 p-3.5">
                  <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    Chapters Mapped
                  </p>
                  <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                    {report.matchedChapters.length}
                  </p>
                </div>
                <div
                  className={`rounded-xl border p-3.5 ${
                    report.missingChapters.length > 0
                      ? 'border-amber-500/40 bg-amber-500/10'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50'
                  }`}
                >
                  <p
                    className={`text-[11px] font-semibold ${
                      report.missingChapters.length > 0
                        ? 'text-amber-700 dark:text-amber-300'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Missing Videos
                  </p>
                  <p
                    className={`mt-1 text-2xl font-bold font-mono tabular-nums ${
                      report.missingChapters.length > 0
                        ? 'text-amber-700 dark:text-amber-300'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {report.missingChapters.length}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3.5">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Total Parts Linked
                  </p>
                  <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {report.totalVideosMapped}
                  </p>
                </div>
              </div>

              {/* Highlighted Missing Videos List */}
              {report.missingChapters.length > 0 && activeSubject && (
                <section className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                        Missing Videos List ({report.missingChapters.length} chapters had no match)
                      </h3>
                      <p className="mt-0.5 text-xs text-amber-900/80 dark:text-amber-200/80">
                        Search YouTube directly or paste a video link below to fill any gap immediately.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {report.missingChapters.map((ch) => (
                      <div
                        key={ch.chapterId}
                        className="rounded-lg border border-amber-500/30 bg-white dark:bg-[#111827] p-3 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                            {ch.chapterTitle}
                          </span>
                          <a
                            href={buildYouTubeSearchLink(activeSubject.name, ch.chapterTitle)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-500/20 whitespace-nowrap"
                          >
                            <Search className="h-3 w-3" />
                            Search on YouTube
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={quickFillInputs[ch.chapterId] || ''}
                            onChange={(e) =>
                              setQuickFillInputs((prev) => ({
                                ...prev,
                                [ch.chapterId]: e.target.value,
                              }))
                            }
                            placeholder="Paste YouTube URL (or comma-separated URLs) to attach..."
                            className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleQuickAttachMissing(ch.chapterId, ch.chapterTitle)}
                            disabled={!(quickFillInputs[ch.chapterId] || '').trim()}
                            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-40 whitespace-nowrap"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Attach
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Successfully Matched Chapters (Multi-Part Breakdown) */}
              {report.matchedChapters.length > 0 && (
                <section className="space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Matched Chapters ({report.matchedChapters.length})
                  </h3>
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                    {report.matchedChapters.map((item) => (
                      <div key={item.chapterId} className="p-3.5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                            {item.chapterTitle}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                            <Video className="h-3 w-3" />
                            Video Ready ({item.videos.length}{' '}
                            {item.videos.length === 1 ? 'Part' : 'Parts'})
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {item.videos.map((v, idx) => (
                            <span
                              key={v.videoId}
                              title={v.title}
                              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 py-1 text-[11px] text-slate-700 dark:text-slate-300"
                            >
                              <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                                {v.label || `Part ${idx + 1}`}:
                              </span>
                              <span className="max-w-[200px] truncate">{v.title}</span>
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Optional Collapsible Unmatched Playlist Videos */}
              {report.unmatchedVideos.length > 0 && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setShowUnmatched((v) => !v)}
                    className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <span>
                      Skipped Playlist Videos Not in Active Final Syllabus ({report.unmatchedVideos.length})
                    </span>
                    {showUnmatched ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </button>
                  {showUnmatched && (
                    <ul className="max-h-40 overflow-y-auto border-t border-slate-200 dark:border-slate-800 divide-y divide-slate-200/70 dark:divide-slate-800/70 px-4 py-2 text-xs text-slate-500 dark:text-slate-400">
                      {report.unmatchedVideos.map((v) => (
                        <li key={v.videoId} className="py-1.5 flex items-center justify-between gap-2">
                          <span className="truncate">{v.title}</span>
                          <span className="font-mono text-[10px] shrink-0">{v.videoId}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Footer Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 pt-4">
                <button
                  type="button"
                  onClick={resetForAnother}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <ListVideo className="h-4 w-4" />
                  Import Another Subject Playlist
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                >
                  Done &amp; View Chapters
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
