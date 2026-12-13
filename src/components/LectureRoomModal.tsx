import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardList,
  Edit3,
  ExternalLink,
  FileCheck2,
  Flame,
  Headphones,
  Link2,
  Loader2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Video,
  VideoOff,
  Zap,
} from 'lucide-react';
import type {
  Chapter,
  ChapterVideoPart,
  PyqChapterHotspot,
  PyqSubjectPattern,
  Subject,
} from '../types';
import {
  buildYouTubeEmbedUrlForId,
  buildYouTubeSearchLink,
  formatFileSizeBytes,
  getChapterVideos,
  parseManualVideoInputs,
  resolveAudioStreamUrl,
} from '../utils/media';
import {
  deleteChapterAudio,
  getChapterAudio,
  saveChapterAudio,
} from '../utils/audioStorage';
import { apiGenerateShortNotes } from '../utils/api';
import { formatQuestionSplitShort } from '../utils/blueprintEngine';

interface LectureRoomModalProps {
  subject: Subject;
  chapter: Chapter;
  examTitle: string;
  pyqHotspot?: PyqChapterHotspot | null;
  subjectPyqPattern?: PyqSubjectPattern | null;
  onClose: () => void;
  onUpdateChapter: (subjectId: string, chapterId: string, patch: Partial<Chapter>) => void;
  onCompleteAndUnlockDpp: (subject: Subject, chapter: Chapter) => void;
  onOpenDpp: (subject: Subject, chapter: Chapter) => void;
  onToast: (type: 'success' | 'error' | 'info' | 'warning', title: string, detail?: string) => void;
}

function formatAudioTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const SPEED_OPTIONS = [1, 1.25, 1.5, 2];
const MAX_AUDIO_BYTES = 150 * 1024 * 1024; // 150 MB guard for IndexedDB

export const LectureRoomModal: React.FC<LectureRoomModalProps> = ({
  subject,
  chapter,
  examTitle,
  pyqHotspot,
  subjectPyqPattern,
  onClose,
  onUpdateChapter,
  onCompleteAndUnlockDpp,
  onOpenDpp,
  onToast,
}) => {
  // Fast Revision Mode: collapse full-length video by default for Final Revision 'Needs Revision' chapters
  const isFastRevision = chapter.status === 'Needs Revision';
  const [showFullVideo, setShowFullVideo] = useState(!isFastRevision);
  // Collapsible Mandatory Chapter Blueprint & Question Split box
  const [blueprintBoxExpanded, setBlueprintBoxExpanded] = useState(
    Boolean(
      chapter.blueprintAnalysis &&
        (!pyqHotspot || chapter.blueprintAnalysis.priorityTier === 'Must-Master')
    )
  );
  // Collapsible Frequently Asked Concepts (PYQ Hotspot) box — expanded by default for High hotspots
  const [pyqBoxExpanded, setPyqBoxExpanded] = useState(
    Boolean(pyqHotspot && pyqHotspot.hotspotLevel === 'High')
  );

  // Ordered multi-part video array
  const videos = getChapterVideos(chapter);
  const [activePartIndex, setActivePartIndex] = useState(0);

  // Quick-attach video input (works in Missing Video Fallback card & Manage Parts drawer)
  const [showManageVideos, setShowManageVideos] = useState(false);
  const [quickVideoInput, setQuickVideoInput] = useState('');

  // Notes editing + AI Short Notes
  const [editingNotes, setEditingNotes] = useState(false);
  const [notesDraft, setNotesDraft] = useState(chapter.notes || '');
  const [notesLoading, setNotesLoading] = useState(false);

  // NotebookLM Audio Hub state (IndexedDB local file OR Google Drive / direct link)
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioFileInputRef = useRef<HTMLInputElement | null>(null);
  const audioHubRef = useRef<HTMLElement | null>(null);

  const [audioDriveDraft, setAudioDriveDraft] = useState(chapter.driveAudioUrl || '');
  const [showAudioLinkForm, setShowAudioLinkForm] = useState(false);
  const [localAudioUrl, setLocalAudioUrl] = useState<string | null>(null);
  const [localAudioMeta, setLocalAudioMeta] = useState<{
    fileName: string;
    sizeBytes: number;
  } | null>(
    chapter.localAudioName
      ? { fileName: chapter.localAudioName, sizeBytes: chapter.localAudioSize || 0 }
      : null
  );
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [audioCurrent, setAudioCurrent] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [audioRate, setAudioRate] = useState(1);
  const [audioError, setAudioError] = useState<string | null>(null);

  const driveAudioInfo = resolveAudioStreamUrl(chapter.driveAudioUrl || '');
  const activeAudioSrc = localAudioUrl || driveAudioInfo.streamUrl || null;
  const activeAudioSourceLabel = localAudioUrl
    ? `Local NotebookLM Audio · ${localAudioMeta?.fileName || chapter.localAudioName || 'Uploaded file'}${
        localAudioMeta?.sizeBytes ? ` (${formatFileSizeBytes(localAudioMeta.sizeBytes)})` : ''
      }`
    : driveAudioInfo.streamUrl
      ? driveAudioInfo.sourceType === 'drive'
        ? 'Google Drive NotebookLM Audio Stream'
        : 'Direct Audio URL Stream'
      : null;

  // Keep activePartIndex in bounds when video list changes
  useEffect(() => {
    setActivePartIndex((prev) => {
      if (videos.length === 0) return 0;
      return Math.min(prev, videos.length - 1);
    });
  }, [videos.length, chapter.id]);

  // Sync drafts when chapter changes
  useEffect(() => {
    setNotesDraft(chapter.notes || '');
    setAudioDriveDraft(chapter.driveAudioUrl || '');
    setShowFullVideo(chapter.status !== 'Needs Revision');
    setBlueprintBoxExpanded(
      Boolean(
        chapter.blueprintAnalysis &&
          (!pyqHotspot || chapter.blueprintAnalysis.priorityTier === 'Must-Master')
      )
    );
    setPyqBoxExpanded(Boolean(pyqHotspot && pyqHotspot.hotspotLevel === 'High'));
  }, [
    chapter.id,
    chapter.notes,
    chapter.driveAudioUrl,
    chapter.status,
    chapter.blueprintAnalysis,
    pyqHotspot,
  ]);

  // Load local NotebookLM audio blob from IndexedDB for this chapter
  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;

    setAudioPlaying(false);
    setAudioCurrent(0);
    setAudioDuration(0);
    setAudioError(null);

    void getChapterAudio(chapter.id).then((record) => {
      if (!active) return;
      if (record && record.blob) {
        objectUrl = URL.createObjectURL(record.blob);
        setLocalAudioUrl(objectUrl);
        setLocalAudioMeta({ fileName: record.fileName, sizeBytes: record.sizeBytes });
      } else {
        setLocalAudioUrl(null);
        setLocalAudioMeta(null);
      }
    });

    return () => {
      active = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [chapter.id]);

  // Apply playback speed cleanly whenever source loads or changes
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = audioRate;
    }
  }, [audioRate, activeAudioSrc]);

  const activeVideo: ChapterVideoPart | null =
    videos.length > 0 ? videos[Math.min(activePartIndex, videos.length - 1)] : null;
  const activeEmbedUrl = activeVideo ? buildYouTubeEmbedUrlForId(activeVideo.videoId) : '';
  const youtubeSearchUrl = buildYouTubeSearchLink(subject.name, chapter.title);

  // Attach one or multiple video URLs manually
  const handleAttachManualVideos = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = quickVideoInput.trim();
    if (!raw) return;

    const merged = parseManualVideoInputs(raw, chapter.title, videos);
    if (merged.length === videos.length) {
      onToast(
        'error',
        'No Valid YouTube Link Detected',
        'Paste a valid YouTube watch URL (youtube.com/watch?v=...), youtu.be link, or 11-character Video ID.'
      );
      return;
    }

    const addedCount = merged.length - videos.length;
    onUpdateChapter(subject.id, chapter.id, {
      videos: merged,
      youtubeUrl: `https://www.youtube.com/watch?v=${merged[0].videoId}`,
    });
    setQuickVideoInput('');
    setActivePartIndex(videos.length); // jump to first newly attached part
    setShowFullVideo(true);
    onToast(
      'success',
      `Attached ${addedCount} ${addedCount === 1 ? 'Video Part' : 'Video Parts'}`,
      `${chapter.title} is now Video Ready (${merged.length} ${merged.length === 1 ? 'Part' : 'Parts'}).`
    );
  };

  const handleRemoveVideoPart = (videoIdToRemove: string) => {
    const remaining = videos.filter((v) => v.videoId !== videoIdToRemove);
    onUpdateChapter(subject.id, chapter.id, {
      videos: remaining,
      youtubeUrl: remaining[0] ? `https://www.youtube.com/watch?v=${remaining[0].videoId}` : '',
    });
    onToast('info', 'Video part removed');
  };

  // NotebookLM Audio Hub handlers
  const handleUploadLocalAudio = async (file: File) => {
    const validExt = /\.(mp3|wav|m4a|ogg|aac|webm)$/i.test(file.name);
    const validMime = file.type.startsWith('audio/');
    if (!validExt && !validMime) {
      onToast(
        'error',
        'Unsupported Audio Format',
        'Please upload an .mp3, .wav, .m4a, .ogg, or .aac file exported from NotebookLM.'
      );
      return;
    }
    if (file.size > MAX_AUDIO_BYTES) {
      onToast('error', 'Audio File Too Large', 'Please choose an audio file under 150 MB.');
      return;
    }

    setUploadingAudio(true);
    setAudioError(null);
    try {
      const saved = await saveChapterAudio(chapter.id, file);
      if (localAudioUrl) {
        URL.revokeObjectURL(localAudioUrl);
      }
      const nextUrl = URL.createObjectURL(file);
      setLocalAudioUrl(nextUrl);
      setLocalAudioMeta({ fileName: saved.fileName, sizeBytes: saved.sizeBytes });
      setAudioPlaying(false);
      setAudioCurrent(0);
      setAudioDuration(0);

      onUpdateChapter(subject.id, chapter.id, {
        localAudioName: saved.fileName,
        localAudioSize: saved.sizeBytes,
      });

      onToast(
        'success',
        'NotebookLM Audio Saved Locally',
        `${saved.fileName} (${formatFileSizeBytes(saved.sizeBytes)}) stored safely in IndexedDB.`
      );
    } catch (err) {
      onToast(
        'error',
        'Audio Upload Failed',
        err instanceof Error ? err.message : 'Unable to save audio file in IndexedDB.'
      );
    } finally {
      setUploadingAudio(false);
    }
  };

  const handleRemoveLocalAudio = async () => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    await deleteChapterAudio(chapter.id);
    if (localAudioUrl) {
      URL.revokeObjectURL(localAudioUrl);
    }
    setLocalAudioUrl(null);
    setLocalAudioMeta(null);
    setAudioPlaying(false);
    setAudioCurrent(0);
    setAudioDuration(0);
    onUpdateChapter(subject.id, chapter.id, {
      localAudioName: undefined,
      localAudioSize: undefined,
    });
    onToast('info', 'Removed local NotebookLM audio');
  };

  const handleSaveDriveAudioLink = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = audioDriveDraft.trim();
    if (trimmed && !resolveAudioStreamUrl(trimmed).streamUrl) {
      onToast(
        'error',
        'Invalid Audio URL',
        'Paste a valid https:// Google Drive share link or direct .mp3/.wav/.m4a link.'
      );
      return;
    }
    setAudioError(null);
    onUpdateChapter(subject.id, chapter.id, { driveAudioUrl: trimmed });
    setShowAudioLinkForm(false);
    onToast(
      'success',
      trimmed ? 'Audio Link Attached' : 'Audio Link Cleared',
      trimmed ? 'NotebookLM Audio Hub is ready to stream.' : undefined
    );
  };

  const toggleHtmlAudio = async () => {
    const el = audioRef.current;
    if (!el) return;
    setAudioError(null);
    if (audioPlaying) {
      el.pause();
      setAudioPlaying(false);
    } else {
      try {
        el.playbackRate = audioRate;
        await el.play();
        setAudioPlaying(true);
      } catch {
        setAudioError(
          'Unable to stream this audio link directly. For Google Drive links, verify sharing is set to "Anyone with the link", or upload the downloaded .mp3/.wav file from NotebookLM.'
        );
        setAudioPlaying(false);
      }
    }
  };

  const skipAudio = (delta: number) => {
    const el = audioRef.current;
    if (!el) return;
    const maxTime = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : audioDuration;
    const next = Math.max(0, Math.min(maxTime || 0, el.currentTime + delta));
    el.currentTime = next;
    setAudioCurrent(next);
  };

  const handleChangeAudioRate = (rate: number) => {
    setAudioRate(rate);
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
  };

  const handleGenerateShortNotes = async () => {
    setNotesLoading(true);
    try {
      const res = await apiGenerateShortNotes({
        subjectName: subject.name,
        chapterTitle: chapter.title,
        existingNotes: notesDraft,
        marksWeightage: chapter.marksWeightage,
        examName: examTitle,
      });

      const combined = notesDraft.trim()
        ? `${notesDraft.trim()}\n\n--- AI High-Yield Revision Notes ---\n${res.notes}`
        : res.notes;

      setNotesDraft(combined);
      onUpdateChapter(subject.id, chapter.id, { notes: combined });
      onToast('success', 'AI Short Notes Generated', 'Added exam-ready formulas & key pointers.');
    } catch (err) {
      onToast(
        'error',
        'Short Notes Generation Failed',
        err instanceof Error ? err.message : 'Unable to generate notes.'
      );
    } finally {
      setNotesLoading(false);
    }
  };

  const handleSaveNotes = () => {
    onUpdateChapter(subject.id, chapter.id, { notes: notesDraft });
    setEditingNotes(false);
    onToast('success', 'Master notes saved');
  };

  const isCompleted = chapter.status === 'Completed';

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-50 dark:bg-[#0b0f19] overflow-hidden">
      {/* Focused Distraction-Free Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
            Exit Room
          </button>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span
                className="h-2.5 w-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: subject.color }}
                aria-hidden="true"
              />
              <span className="font-semibold text-slate-700 dark:text-slate-300 truncate">
                {subject.name}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums shrink-0">{chapter.marksWeightage} Marks</span>
              {videos.length > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 shrink-0">
                  <Video className="h-3 w-3" />
                  Video Ready ({videos.length} {videos.length === 1 ? 'Part' : 'Parts'})
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300 shrink-0">
                  <VideoOff className="h-3 w-3" />
                  No Video
                </span>
              )}
              {pyqHotspot && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300 shrink-0">
                    <Flame className="h-3 w-3 text-amber-500" />
                    PYQ / Exam Hotspot ({pyqHotspot.totalPyqMarksSeen}M)
                  </span>
                </>
              )}
              {isFastRevision && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-violet-600 dark:text-violet-400 shrink-0">
                    <Zap className="h-3 w-3" />
                    Final Revision Mode
                  </span>
                </>
              )}
            </div>
            <h1 className="truncate text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50">
              {chapter.title}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowManageVideos((v) => !v)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            {showManageVideos ? 'Close Video Manager' : `Manage Videos (${videos.length})`}
          </button>

          <button
            type="button"
            onClick={() => onOpenDpp(subject, chapter)}
            className="inline-flex items-center gap-2 rounded-lg bg-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-500 transition-colors whitespace-nowrap"
          >
            <FileCheck2 className="h-4 w-4" />
            Open Blueprint AI DPP
          </button>

          {!isCompleted && (
            <button
              type="button"
              onClick={() => onCompleteAndUnlockDpp(subject, chapter)}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors whitespace-nowrap"
            >
              <CheckCircle2 className="h-4 w-4" />
              {isFastRevision ? 'Mark Revised & Completed' : 'Mark Completed & Unlock DPP'}
            </button>
          )}
        </div>
      </header>

      {/* Optional Multi-Part Video Manager Drawer */}
      {showManageVideos && (
        <div className="border-b border-slate-200 dark:border-slate-800 bg-indigo-500/5 px-6 py-4">
          <div className="mx-auto max-w-7xl space-y-3">
            <form
              onSubmit={handleAttachManualVideos}
              className="flex flex-col gap-2 sm:flex-row sm:items-center"
            >
              <input
                type="text"
                value={quickVideoInput}
                onChange={(e) => setQuickVideoInput(e.target.value)}
                placeholder="Paste one or more YouTube URLs / 11-char IDs (comma or space separated)..."
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!quickVideoInput.trim()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Video Part(s)
              </button>
            </form>

            {videos.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {videos.map((v, idx) => (
                  <div
                    key={v.videoId}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  >
                    <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                      {v.label || `Part ${idx + 1}`}
                    </span>
                    <span className="max-w-[180px] truncate text-slate-600 dark:text-slate-300">
                      {v.title}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">{v.videoId}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveVideoPart(v.videoId)}
                      className="rounded p-0.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-500"
                      aria-label={`Remove ${v.label || `Part ${idx + 1}`}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Split Lecture Workspace */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left 7 cols: Multi-Part Video Player (or Missing Video Fallback) + NotebookLM Audio Hub */}
          <div className="flex flex-col gap-6 lg:col-span-7">
            {/* Video Player Section */}
            <section
              className={`overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] ${
                isFastRevision ? 'order-2' : 'order-1'
              }`}
            >
              {isFastRevision && (
                <button
                  type="button"
                  onClick={() => setShowFullVideo((v) => !v)}
                  className="flex w-full items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-3.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Video className="h-4 w-4 text-violet-500 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        Video Lecture ({videos.length > 0 ? `${videos.length} Parts Ready` : 'No Video Linked'} — Optional in Final Revision)
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {showFullVideo
                          ? 'Click to collapse video and focus on NotebookLM Podcast + Master Notes'
                          : 'Hidden by default to save time — expand anytime if you need a concept refresher'}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-violet-600 dark:text-violet-400 shrink-0 whitespace-nowrap">
                    {showFullVideo ? (
                      <>
                        Hide Video
                        <ChevronUp className="h-4 w-4" />
                      </>
                    ) : (
                      <>
                        Expand Video
                        <ChevronDown className="h-4 w-4" />
                      </>
                    )}
                  </span>
                </button>
              )}

              {showFullVideo &&
                (activeVideo && activeEmbedUrl ? (
                  <>
                    {/* Multi-Part Switcher Tabs Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 px-4 py-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {videos.map((part, idx) => {
                          const isActive = idx === activePartIndex;
                          return (
                            <button
                              key={part.videoId}
                              type="button"
                              onClick={() => setActivePartIndex(idx)}
                              title={part.title}
                              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                                isActive
                                  ? 'bg-indigo-600 text-white shadow-sm'
                                  : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-indigo-500/40 hover:text-indigo-600 dark:hover:text-indigo-400'
                              }`}
                            >
                              {part.label || `Part ${idx + 1}`}
                            </button>
                          );
                        })}
                      </div>

                      {videos.length > 1 && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={activePartIndex === 0}
                            onClick={() => setActivePartIndex((i) => Math.max(0, i - 1))}
                            className="inline-flex items-center gap-0.5 rounded-md border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                          >
                            <ChevronLeft className="h-3.5 w-3.5" />
                            Prev
                          </button>
                          <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                            {activePartIndex + 1}/{videos.length}
                          </span>
                          <button
                            type="button"
                            disabled={activePartIndex >= videos.length - 1}
                            onClick={() =>
                              setActivePartIndex((i) => Math.min(videos.length - 1, i + 1))
                            }
                            className="inline-flex items-center gap-0.5 rounded-md border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                          >
                            Next
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* 16:9 YouTube Player */}
                    <div className="aspect-video w-full bg-black">
                      <iframe
                        key={activeVideo.videoId}
                        src={activeEmbedUrl}
                        title={`${subject.name} - ${activeVideo.title}`}
                        className="h-full w-full"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    </div>

                    {/* Video Footer */}
                    <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs text-slate-500 dark:text-slate-400">
                      <div className="min-w-0 flex-1 truncate">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {activeVideo.label}:
                        </span>{' '}
                        <span>{activeVideo.title}</span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <a
                          href={`https://www.youtube.com/watch?v=${activeVideo.videoId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400"
                        >
                          Watch on YouTube
                          <ExternalLink className="h-3 w-3" />
                        </a>
                        <button
                          type="button"
                          onClick={() => setShowManageVideos(true)}
                          className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                        >
                          Add / Edit Parts
                        </button>
                      </div>
                    </div>
                  </>
                ) : (
                  /* Missing Video Fallback Card */
                  <div className="p-6 sm:p-8 space-y-5">
                    <div className="flex items-start gap-4">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
                        <VideoOff className="h-6 w-6" />
                      </div>
                      <div className="space-y-1">
                        <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                          No Playlist Video Found
                        </h2>
                        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                          This chapter doesn&apos;t have a YouTube lecture linked yet. Search YouTube directly, paste one or more video URLs below, or keep studying right now using NotebookLM Podcast, AI Short Notes, and Blueprint DPP.
                        </p>
                      </div>
                    </div>

                    {/* (a) 1-Click Search on YouTube */}
                    <div className="flex flex-wrap items-center gap-2.5">
                      <a
                        href={youtubeSearchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 transition-colors whitespace-nowrap"
                      >
                        <Search className="h-3.5 w-3.5" />
                        Search on YouTube: &ldquo;DAV Class 7 {subject.name}&rdquo;
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>

                    {/* (b) Quick Paste Video URL Input Box */}
                    <form
                      onSubmit={handleAttachManualVideos}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4 space-y-2.5"
                    >
                      <label
                        htmlFor="missing-video-url-input"
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Paste YouTube Video URL (or multiple URLs separated by commas)
                      </label>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          id="missing-video-url-input"
                          type="text"
                          value={quickVideoInput}
                          onChange={(e) => setQuickVideoInput(e.target.value)}
                          placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
                          className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={!quickVideoInput.trim()}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 whitespace-nowrap"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Attach Video
                        </button>
                      </div>
                    </form>

                    {/* (c) Immediate Study Shortcuts so study never stops */}
                    <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 dark:border-slate-800 pt-4">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
                        Study Now Without Video:
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          audioHubRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20"
                      >
                        <Headphones className="h-3.5 w-3.5" />
                        NotebookLM Podcast
                      </button>
                      <button
                        type="button"
                        disabled={notesLoading}
                        onClick={() => void handleGenerateShortNotes()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/20 disabled:opacity-50"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Generate AI Notes
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenDpp(subject, chapter)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20"
                      >
                        <FileCheck2 className="h-3.5 w-3.5" />
                        Launch AI DPP
                      </button>
                    </div>
                  </div>
                ))}
            </section>

            {/* NotebookLM Audio Hub (Replaces Web Speech API TTS Completely) */}
            <section
              ref={audioHubRef}
              className={`rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-4 ${
                isFastRevision ? 'order-1' : 'order-2'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-400">
                    <Headphones className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      NotebookLM Audio Hub
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {activeAudioSourceLabel ||
                        'Upload a downloaded NotebookLM podcast (.mp3/.wav/.m4a) or paste a Drive audio link'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href="https://notebooklm.google.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20 transition-colors whitespace-nowrap"
                  >
                    Open NotebookLM
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>

              {/* Hidden Local Audio File Input */}
              <input
                ref={audioFileInputRef}
                type="file"
                accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleUploadLocalAudio(file);
                  e.target.value = '';
                }}
              />

              {/* Custom HTML5 Audio Player when audio is loaded */}
              {activeAudioSrc ? (
                <div className="space-y-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4">
                  <audio
                    ref={audioRef}
                    src={activeAudioSrc}
                    preload="metadata"
                    onTimeUpdate={(e) => setAudioCurrent(e.currentTarget.currentTime)}
                    onLoadedMetadata={(e) => {
                      setAudioDuration(e.currentTarget.duration);
                      e.currentTarget.playbackRate = audioRate;
                    }}
                    onEnded={() => setAudioPlaying(false)}
                    onError={() => {
                      setAudioPlaying(false);
                      setAudioError(
                        'Could not play this audio source. For Google Drive links, verify sharing is set to "Anyone with the link" — or upload the downloaded NotebookLM .mp3/.wav file directly.'
                      );
                    }}
                  />

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => skipAudio(-15)}
                      className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-mono font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      title="Back 15 seconds"
                      aria-label="Rewind 15 seconds"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      15s
                    </button>

                    <button
                      type="button"
                      onClick={() => void toggleHtmlAudio()}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white hover:bg-indigo-500 transition-colors shadow-sm"
                      aria-label={audioPlaying ? 'Pause NotebookLM podcast' : 'Play NotebookLM podcast'}
                    >
                      {audioPlaying ? (
                        <Pause className="h-5 w-5 fill-current" />
                      ) : (
                        <Play className="h-5 w-5 fill-current ml-0.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => skipAudio(15)}
                      className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-mono font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      title="Forward 15 seconds"
                      aria-label="Skip forward 15 seconds"
                    >
                      15s
                      <RotateCw className="h-3.5 w-3.5" />
                    </button>

                    <div className="flex-1 space-y-1 min-w-0">
                      <input
                        type="range"
                        min={0}
                        max={audioDuration || 100}
                        step={0.5}
                        value={audioCurrent}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setAudioCurrent(val);
                          if (audioRef.current) audioRef.current.currentTime = val;
                        }}
                        className="w-full accent-indigo-600 cursor-pointer"
                        aria-label="Seek podcast position"
                      />
                      <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        <span>{formatAudioTime(audioCurrent)}</span>
                        <span>{formatAudioTime(audioDuration)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Speed Controls + Source Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 pt-3">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Speed
                      </span>
                      <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 p-0.5">
                        {SPEED_OPTIONS.map((rate) => (
                          <button
                            key={rate}
                            type="button"
                            onClick={() => handleChangeAudioRate(rate)}
                            className={`rounded-md px-2.5 py-1 text-[11px] font-mono font-semibold transition-colors ${
                              audioRate === rate
                                ? 'bg-indigo-600 text-white'
                                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {rate}x
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <button
                        type="button"
                        disabled={uploadingAudio}
                        onClick={() => audioFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        Replace Audio File
                      </button>
                      <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                        ·
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowAudioLinkForm((v) => !v)}
                        className="font-semibold text-slate-600 dark:text-slate-300 hover:underline"
                      >
                        Drive/URL Link
                      </button>
                      {localAudioUrl && (
                        <>
                          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                            ·
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleRemoveLocalAudio()}
                            className="font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                          >
                            Remove Local File
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {audioError && (
                    <div className="flex items-start gap-2 rounded-lg bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{audioError}</span>
                    </div>
                  )}
                </div>
              ) : (
                /* Empty NotebookLM Audio Hub State */
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 p-6 text-center space-y-4">
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                      Attach Your NotebookLM Audio Overview
                    </p>
                    <p className="mx-auto max-w-md text-xs text-slate-500 dark:text-slate-400">
                      Generate a natural Audio Overview in NotebookLM, then upload the downloaded <span className="font-mono">.mp3/.wav/.m4a</span> file (saved offline in IndexedDB) or paste a Google Drive link.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      disabled={uploadingAudio}
                      onClick={() => audioFileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60 transition-colors"
                    >
                      {uploadingAudio ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      Upload Local Audio (.mp3 / .wav / .m4a)
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAudioLinkForm((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      <Link2 className="h-3.5 w-3.5 text-cyan-500" />
                      Paste Drive / Audio Link
                    </button>
                  </div>
                </div>
              )}

              {/* Optional Drive / Direct Audio Link Form */}
              {showAudioLinkForm && (
                <form
                  onSubmit={handleSaveDriveAudioLink}
                  className="flex flex-col gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3.5 sm:flex-row sm:items-center"
                >
                  <input
                    type="text"
                    value={audioDriveDraft}
                    onChange={(e) => setAudioDriveDraft(e.target.value)}
                    placeholder="https://drive.google.com/file/d/FILE_ID/view or direct .mp3 URL"
                    className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 whitespace-nowrap"
                    >
                      Save Audio Link
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAudioLinkForm(false)}
                      className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </section>
          </div>

          {/* Right 5 cols: Mandatory Chapter Blueprint + PYQ Frequently Asked Concepts + Side-by-Side Master Notes */}
          <div className="flex flex-col gap-5 lg:col-span-5 lg:max-h-[calc(100vh-120px)]">
            {chapter.blueprintAnalysis && (
              <section className="overflow-hidden rounded-2xl border border-indigo-500/35 bg-indigo-500/8 dark:bg-indigo-500/10 shrink-0">
                <button
                  type="button"
                  onClick={() => setBlueprintBoxExpanded((v) => !v)}
                  className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left hover:bg-indigo-500/10 transition-colors"
                  aria-expanded={blueprintBoxExpanded}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-700 dark:text-indigo-300">
                      <ClipboardList className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        Chapter Blueprint &amp; Question Split (Mandatory)
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-indigo-800 dark:text-indigo-300 truncate">
                        {chapter.blueprintAnalysis.priorityTier} ·{' '}
                        {chapter.blueprintAnalysis.blueprintMarks}M ({chapter.blueprintAnalysis.examLabel}) ·{' '}
                        {formatQuestionSplitShort(chapter.blueprintAnalysis.questionSplit)}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-800 dark:text-indigo-300 shrink-0 whitespace-nowrap">
                    {blueprintBoxExpanded ? (
                      <>
                        Hide
                        <ChevronUp className="h-4 w-4" />
                      </>
                    ) : (
                      <>
                        Show Split
                        <ChevronDown className="h-4 w-4" />
                      </>
                    )}
                  </span>
                </button>

                {blueprintBoxExpanded && (
                  <div className="max-h-72 overflow-y-auto border-t border-indigo-500/25 bg-white/90 dark:bg-[#111827]/95 px-5 py-4 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                      <span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          Status:{' '}
                        </span>
                        {chapter.blueprintAnalysis.includedInUpcoming
                          ? 'Included in Upcoming Exam'
                          : 'Excluded in Uploaded Blueprint'}
                        {' · '}
                        <span>
                          {chapter.blueprintAnalysis.sourceKind === 'uploaded-blueprint'
                            ? 'Synced from Uploaded Blueprint'
                            : chapter.blueprintAnalysis.sourceKind === 'ai-audit'
                              ? 'Gemini Blueprint Audit'
                              : 'Baseline DAV Pattern'}
                        </span>
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-indigo-700 dark:text-indigo-300">
                        {chapter.blueprintAnalysis.blueprintMarks}M Total
                      </span>
                    </div>

                    {/* Tabular Question-Type Split */}
                    <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-900/70 text-[11px] text-slate-500 dark:text-slate-400">
                          <tr>
                            <th className="px-3 py-1.5 font-semibold">Question Type</th>
                            <th className="px-3 py-1.5 font-semibold text-right">Format</th>
                            <th className="px-3 py-1.5 font-semibold text-right">Marks</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
                          {chapter.blueprintAnalysis.questionSplit.map((row, idx) => (
                            <tr key={`${row.questionType}-${idx}`}>
                              <td className="px-3 py-1.5 font-medium">{row.questionType}</td>
                              <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                                {row.count} × {row.marksPerQuestion}M
                              </td>
                              <td className="px-3 py-1.5 text-right font-mono tabular-nums font-semibold">
                                {row.totalMarks}M
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {chapter.blueprintAnalysis.pyqAlignmentNote && (
                      <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          PYQ Match:{' '}
                        </span>
                        {chapter.blueprintAnalysis.pyqAlignmentNote}
                      </p>
                    )}

                    {chapter.blueprintAnalysis.studyFocusTip && (
                      <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                        <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                          Exam Focus:{' '}
                        </span>
                        {chapter.blueprintAnalysis.studyFocusTip}
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-2 border-t border-slate-200 dark:border-slate-800 pt-3">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        DPP questions follow this exact chapter blueprint split.
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenDpp(subject, chapter)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors whitespace-nowrap"
                      >
                        <FileCheck2 className="h-3.5 w-3.5" />
                        Generate Blueprint-Exact DPP
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}

            {pyqHotspot && (
              <section className="overflow-hidden rounded-2xl border border-amber-500/35 bg-amber-500/8 dark:bg-amber-500/10 shrink-0">
                <button
                  type="button"
                  onClick={() => setPyqBoxExpanded((v) => !v)}
                  className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left hover:bg-amber-500/10 transition-colors"
                  aria-expanded={pyqBoxExpanded}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/20 text-amber-700 dark:text-amber-300">
                      <Flame className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        Frequently Asked Concepts (DAV PYQ Hotspot)
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-amber-800 dark:text-amber-300">
                        {pyqHotspot.hotspotLevel} Priority · {pyqHotspot.totalPyqMarksSeen}M in {pyqHotspot.appearancesCount}{' '}
                        {pyqHotspot.appearancesCount === 1 ? 'Paper' : 'Papers'} · {pyqHotspot.sampleQuestions.length} PYQs
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 dark:text-amber-300 shrink-0 whitespace-nowrap">
                    {pyqBoxExpanded ? (
                      <>
                        Hide
                        <ChevronUp className="h-4 w-4" />
                      </>
                    ) : (
                      <>
                        Show Concepts
                        <ChevronDown className="h-4 w-4" />
                      </>
                    )}
                  </span>
                </button>

                {pyqBoxExpanded && (
                  <div className="max-h-72 overflow-y-auto border-t border-amber-500/25 bg-white/85 dark:bg-[#111827]/90 px-5 py-4 space-y-4">
                    <div className="text-[11px] text-slate-600 dark:text-slate-400">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        Formats Tested:{' '}
                      </span>
                      {pyqHotspot.questionFormatsSeen.join(' · ')}
                      {subjectPyqPattern && (
                        <>
                          {' · '}
                          <span>Difficulty: {subjectPyqPattern.difficultyLevel}</span>
                        </>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        Recurring High-Yield Concepts
                      </p>
                      <ul className="space-y-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300 list-disc pl-4">
                        {pyqHotspot.frequentlyAskedConcepts.map((concept, idx) => (
                          <li key={idx}>{concept}</li>
                        ))}
                      </ul>
                    </div>

                    {pyqHotspot.sampleQuestions.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                          Actual DAV Question Paper Samples
                        </p>
                        <div className="space-y-2">
                          {pyqHotspot.sampleQuestions.map((q) => (
                            <div
                              key={q.id}
                              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3 space-y-1"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                <span className="font-semibold text-amber-700 dark:text-amber-300">
                                  {q.questionNumber ? `${q.questionNumber} · ` : ''}
                                  {q.questionType} · {q.marks}M
                                </span>
                                <span>{q.examYear}</span>
                              </div>
                              <p className="text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                                {q.questionText}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 border-t border-slate-200 dark:border-slate-800 pt-3">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        AI DPP automatically mirrors these exact DAV formats.
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenDpp(subject, chapter)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-500 transition-colors whitespace-nowrap"
                      >
                        <FileCheck2 className="h-3.5 w-3.5" />
                        Practice PYQ DPP
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}

            <section className="flex min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-5 py-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Master Notes &amp; Study Guide
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Used directly to ground Blueprint AI DPPs and revision summaries.
                  </p>
                </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={notesLoading}
                  onClick={() => void handleGenerateShortNotes()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-500 disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  {notesLoading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Generating...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      Generate AI Short Notes
                    </>
                  )}
                </button>
                {!editingNotes ? (
                  <button
                    type="button"
                    onClick={() => setEditingNotes(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSaveNotes}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {editingNotes ? (
                <textarea
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  rows={18}
                  placeholder="Paste your NotebookLM study guide, key formulas, definitions, and exam pointers here..."
                  className="h-full min-h-[360px] w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-4 text-sm leading-relaxed text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
              ) : notesDraft.trim() ? (
                <div className="whitespace-pre-wrap text-sm leading-7 text-slate-700 dark:text-slate-300">
                  {notesDraft}
                </div>
              ) : (
                <div className="flex h-full min-h-[300px] flex-col items-center justify-center text-center space-y-3 p-6">
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    No Master Notes yet for this chapter
                  </p>
                  <p className="max-w-xs text-xs text-slate-500 dark:text-slate-400">
                    Paste your NotebookLM summary or click &ldquo;Generate AI Short Notes&rdquo; to auto-build exam revision bullets and key formulas.
                  </p>
                  <button
                    type="button"
                    onClick={() => setEditingNotes(true)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Write or Paste Notes
                  </button>
                </div>
              )}
            </div>
          </section>
          </div>
        </div>
      </div>
    </div>
  );
};
