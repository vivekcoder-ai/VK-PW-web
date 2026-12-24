import React, { useEffect, useState } from 'react';
import {
  CalendarPlus,
  Check,
  CheckCheck,
  CheckCircle2,
  Edit3,
  FileCheck2,
  FileUp,
  Flame,
  Headphones,
  History,
  ListChecks,
  ListPlus,
  ListVideo,
  Play,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Video,
  VideoOff,
  X,
  Zap,
} from 'lucide-react';
import type { AppState, Chapter, ChapterStatus, Subject, WeightageTier } from '../types';
import { SUBJECT_COLORS } from '../data/sampleSyllabus';
import { findChapterPyqHotspot, findSubjectPyqPattern } from '../data/pyqHotspots';
import { formatQuestionSplitShort } from '../utils/blueprintEngine';
import {
  extractYouTubeVideoId,
  getChapterVideos,
  resolveAudioStreamUrl,
} from '../utils/media';
import {
  formatDisplayDate,
  getAllPt3ChapterIds,
  getTierInfo,
  getTodayISO,
  isLikelyHyChapter,
  isMajorPercentageSubject,
} from '../utils/scheduler';
import { ChapterCheckbox } from './ChapterCheckbox';
import type { BulkManagerPreset } from './BulkChecklistModal';

interface SubjectsViewProps {
  state: AppState;
  onAddSubject: (subject: Omit<Subject, 'id' | 'chapters'>) => string;
  onUpdateSubject: (subjectId: string, patch: Partial<Omit<Subject, 'id' | 'chapters'>>) => void;
  onDeleteSubject: (subjectId: string) => void;
  onBulkAddChapters: (subjectId: string, lines: string) => void;
  onSaveChapter: (subjectId: string, chapter: Omit<Chapter, 'id' | 'subjectId'>, existingId?: string) => void;
  onDeleteChapter: (subjectId: string, chapterId: string) => void;
  onToggleChapterComplete: (subjectId: string, chapterId: string) => void;
  onToggleNeedsRevision: (subjectId: string, chapterId: string) => void;
  onToggleChapterHard?: (subjectId: string, chapterId: string) => void;
  onMoveToToday?: (subjectId: string, chapterId: string) => void;
  onOpenBulkManager: (preset?: BulkManagerPreset) => void;
  onApplyBulkStatusChanges: (statusById: Record<string, ChapterStatus>) => void;
  onOpenLecture: (subject: Subject, chapter: Chapter) => void;
  onOpenDpp: (subject: Subject, chapter: Chapter) => void;
  onOpenPlaylistImporter: (subjectId?: string) => void;
  onOpenPyqAnalyzer: (subjectId?: string) => void;
  onOpenBlueprintVault: (subjectId?: string) => void;
  onOpenConfigPdf: () => void;
  onOpenBlueprint: () => void;
  onRebalanceSchedule: () => void;
}

export const SubjectsView: React.FC<SubjectsViewProps> = ({
  state,
  onAddSubject,
  onUpdateSubject,
  onDeleteSubject,
  onBulkAddChapters,
  onSaveChapter,
  onDeleteChapter,
  onToggleChapterComplete,
  onToggleNeedsRevision,
  onToggleChapterHard,
  onMoveToToday,
  onOpenBulkManager,
  onApplyBulkStatusChanges,
  onOpenLecture,
  onOpenDpp,
  onOpenPlaylistImporter,
  onOpenPyqAnalyzer,
  onOpenBlueprintVault,
  onOpenConfigPdf,
  onOpenBlueprint,
  onRebalanceSchedule,
}) => {
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    state.subjects[0]?.id || ''
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | ChapterStatus>('All');
  const [hyOnlyFilter, setHyOnlyFilter] = useState(false);
  const [missingVideoOnly, setMissingVideoOnly] = useState(false);
  const [pyqHotspotsOnly, setPyqHotspotsOnly] = useState(false);
  const [mustMasterOnly, setMustMasterOnly] = useState(false);
  const [bulkSelectMode, setBulkSelectMode] = useState(false);
  const [selectedChapterIds, setSelectedChapterIds] = useState<Set<string>>(new Set());

  // Bulk add state
  const [showBulkBox, setShowBulkBox] = useState(false);
  const [bulkText, setBulkText] = useState('');

  // Subject Modal State
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [subName, setSubName] = useState('');
  const [subTier, setSubTier] = useState<WeightageTier>(1);
  const [subMarks, setSubMarks] = useState(80);
  const [subColor, setSubColor] = useState(SUBJECT_COLORS[0]);

  // Chapter Modal State
  const [chapterModalOpen, setChapterModalOpen] = useState(false);
  const [editingChapterId, setEditingChapterId] = useState<string | null>(null);
  const [chTitle, setChTitle] = useState('');
  const [chMarks, setChMarks] = useState(8);
  const [chStatus, setChStatus] = useState<ChapterStatus>('Pending');
  const [chDate, setChDate] = useState(getTodayISO());
  const [chYoutube, setChYoutube] = useState('');
  const [chAudio, setChAudio] = useState('');
  const [chNotes, setChNotes] = useState('');

  useEffect(() => {
    if (!state.subjects.some((s) => s.id === selectedSubjectId)) {
      setSelectedSubjectId(state.subjects[0]?.id || '');
    }
  }, [state.subjects, selectedSubjectId]);

  useEffect(() => {
    setSelectedChapterIds(new Set());
  }, [selectedSubjectId]);

  const activeSubject = state.subjects.find((s) => s.id === selectedSubjectId) || null;

  const openAddSubject = () => {
    setEditingSubjectId(null);
    setSubName('');
    setSubTier(1);
    setSubMarks(80);
    setSubColor(SUBJECT_COLORS[state.subjects.length % SUBJECT_COLORS.length]);
    setSubjectModalOpen(true);
  };

  const openEditSubject = (sub: Subject) => {
    setEditingSubjectId(sub.id);
    setSubName(sub.name);
    setSubTier(sub.tier);
    setSubMarks(sub.totalMarks);
    setSubColor(sub.color);
    setSubjectModalOpen(true);
  };

  const handleSubmitSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subName.trim()) return;
    if (editingSubjectId) {
      onUpdateSubject(editingSubjectId, {
        name: subName.trim(),
        tier: subTier,
        totalMarks: Number(subMarks) || 80,
        color: subColor,
      });
    } else {
      const newId = onAddSubject({
        name: subName.trim(),
        tier: subTier,
        totalMarks: Number(subMarks) || 80,
        color: subColor,
      });
      setSelectedSubjectId(newId);
    }
    setSubjectModalOpen(false);
  };

  const openAddChapter = () => {
    setEditingChapterId(null);
    setChTitle('');
    setChMarks(8);
    setChStatus('Pending');
    setChDate(getTodayISO());
    setChYoutube('');
    setChAudio('');
    setChNotes('');
    setChapterModalOpen(true);
  };

  const openEditChapter = (ch: Chapter) => {
    setEditingChapterId(ch.id);
    setChTitle(ch.title);
    setChMarks(ch.marksWeightage);
    setChStatus(ch.status);
    setChDate(ch.scheduledDate || getTodayISO());
    setChYoutube(ch.youtubeUrl || '');
    setChAudio(ch.driveAudioUrl || '');
    setChNotes(ch.notes || '');
    setChapterModalOpen(true);
  };

  const handleSubmitChapter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSubject || !chTitle.trim()) return;
    onSaveChapter(
      activeSubject.id,
      {
        title: chTitle.trim(),
        marksWeightage: Math.max(0, Number(chMarks) || 0),
        status: chStatus,
        scheduledDate: chDate,
        youtubeUrl: chYoutube.trim(),
        driveAudioUrl: chAudio.trim(),
        notes: chNotes,
      },
      editingChapterId || undefined
    );
    setChapterModalOpen(false);
  };

  const handleBulkSubmit = () => {
    if (!activeSubject || !bulkText.trim()) return;
    onBulkAddChapters(activeSubject.id, bulkText);
    setBulkText('');
    setShowBulkBox(false);
  };

  const todayISO = getTodayISO();
  const pt4ChapterIds = getAllPt3ChapterIds(state.pt3Portion);

  const subjectHyChapters = (activeSubject?.chapters || []).filter((ch) =>
    isLikelyHyChapter(ch)
  );

  const subjectMissingVideoChapters = (activeSubject?.chapters || []).filter(
    (ch) => getChapterVideos(ch).length === 0
  );

  const subjectPyqPattern = activeSubject
    ? findSubjectPyqPattern(state.pyqHotspotsData, activeSubject)
    : null;

  const subjectPyqChapters = (activeSubject?.chapters || []).filter((ch) =>
    Boolean(activeSubject && findChapterPyqHotspot(state.pyqHotspotsData, ch, activeSubject))
  );

  const subjectMustMasterChapters = (activeSubject?.chapters || []).filter(
    (ch) => ch.blueprintAnalysis?.priorityTier === 'Must-Master'
  );

  const filteredChapters = (activeSubject?.chapters || []).filter((ch) => {
    const matchesStatus = statusFilter === 'All' || ch.status === statusFilter;
    const matchesHy = !hyOnlyFilter || isLikelyHyChapter(ch);
    const matchesMissingVideo = !missingVideoOnly || getChapterVideos(ch).length === 0;
    const matchesPyq =
      !pyqHotspotsOnly ||
      Boolean(activeSubject && findChapterPyqHotspot(state.pyqHotspotsData, ch, activeSubject));
    const matchesMustMaster =
      !mustMasterOnly || ch.blueprintAnalysis?.priorityTier === 'Must-Master';
    const matchesSearch =
      !searchQuery.trim() ||
      ch.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      ch.notes.toLowerCase().includes(searchQuery.toLowerCase());
    return (
      matchesStatus &&
      matchesHy &&
      matchesMissingVideo &&
      matchesPyq &&
      matchesMustMaster &&
      matchesSearch
    );
  });

  const toggleSelectChapter = (chapterId: string) => {
    setSelectedChapterIds((prev) => {
      const next = new Set(prev);
      if (next.has(chapterId)) next.delete(chapterId);
      else next.add(chapterId);
      return next;
    });
  };

  const applyInlineBulkStatus = (targetStatus: ChapterStatus) => {
    if (selectedChapterIds.size === 0) return;
    const patch: Record<string, ChapterStatus> = {};
    selectedChapterIds.forEach((id) => {
      patch[id] = targetStatus;
    });
    onApplyBulkStatusChanges(patch);
    setSelectedChapterIds(new Set());
  };

  const parsedYtId = extractYouTubeVideoId(chYoutube);
  const parsedAudio = resolveAudioStreamUrl(chAudio);

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Subjects & Chapters
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Manage unlimited subjects, priority weightage tiers, bulk chapters, video/audio links, and NotebookLM notes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onOpenBulkManager('all')}
            className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition-colors whitespace-nowrap"
          >
            <CheckCheck className="h-4 w-4" />
            Bulk Tick Completed
          </button>
          <button
            type="button"
            onClick={() => onOpenBulkManager('hy')}
            className="inline-flex items-center gap-2 rounded-lg border border-violet-500/40 bg-violet-500/10 px-4 py-2 text-xs font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-500/20 transition-colors whitespace-nowrap"
          >
            <History className="h-4 w-4" />
            Final Revision Manager
          </button>
          <button
            type="button"
            onClick={() => onOpenPlaylistImporter(activeSubject?.id)}
            className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 transition-colors whitespace-nowrap"
          >
            <ListVideo className="h-4 w-4" />
            Import Subject Playlist
          </button>
          <button
            type="button"
            onClick={onOpenConfigPdf}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors whitespace-nowrap"
          >
            <FileUp className="h-4 w-4" />
            Import Syllabus / Blueprint PDF
          </button>
          <button
            type="button"
            onClick={() => onOpenPyqAnalyzer(activeSubject?.id)}
            className="inline-flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-500/20 transition-colors whitespace-nowrap"
          >
            <Flame className="h-4 w-4 text-amber-500" />
            PYQ Papers &amp; Patterns ({state.pyqHotspotsData?.analyzedSources?.length || 0})
          </button>
          <button
            type="button"
            onClick={onOpenBlueprint}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-cyan-500" />
            Active Blueprint ({state.blueprint.totalMarks}M)
          </button>
          <button
            type="button"
            onClick={openAddSubject}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Add Subject
          </button>
        </div>
      </div>

      {/* Main Split Workspace: Unlimited Subjects Rail + Active Subject Chapter Desk */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Rail: Subjects List (Unlimited) */}
        <aside className="space-y-3 lg:col-span-4">
          <div className="flex items-center justify-between px-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              All Subjects ({state.subjects.length})
            </span>
            <button
              type="button"
              onClick={onRebalanceSchedule}
              className="font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Auto-schedule all
            </button>
          </div>

          {state.subjects.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                No subjects configured
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add subjects manually or upload your DAV syllabus PDF.
              </p>
              <button
                type="button"
                onClick={openAddSubject}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                Create First Subject
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {state.subjects.map((sub) => {
                const isSelected = sub.id === activeSubject?.id;
                const done = sub.chapters.filter((c) => c.status === 'Completed').length;
                const revCount = sub.chapters.filter((c) => c.status === 'Needs Revision').length;
                const backlog = sub.chapters.filter((c) => c.status === 'Backlog').length;
                const tierInfo = getTierInfo(sub.tier);

                return (
                  <div
                    key={sub.id}
                    onClick={() => setSelectedSubjectId(sub.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedSubjectId(sub.id);
                      }
                    }}
                    className={`group rounded-xl border p-4 cursor-pointer transition-colors ${
                      isSelected
                        ? 'border-indigo-500 bg-indigo-500/10 dark:bg-indigo-500/12'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: sub.color }}
                            aria-hidden="true"
                          />
                          <h3 className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                            {sub.name}
                          </h3>
                        </div>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {isMajorPercentageSubject(sub) ? (
                            <span className="font-semibold text-cyan-700 dark:text-cyan-400">
                              Major · % Score
                            </span>
                          ) : (
                            <span className="font-medium text-slate-400 dark:text-slate-500">
                              Grade / Oral Only
                            </span>
                          )}{' '}
                          · {sub.totalMarks}M · {tierInfo.shortLabel}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditSubject(sub);
                          }}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800"
                          aria-label={`Edit ${sub.name}`}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteSubject(sub.id);
                          }}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-rose-500/15 hover:text-rose-500"
                          aria-label={`Delete ${sub.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      <span>
                        {done}/{sub.chapters.length} done ·{' '}
                        {sub.chapters.filter((c) => getChapterVideos(c).length > 0).length}/
                        {sub.chapters.length} vid
                      </span>
                      <div className="flex items-center gap-2">
                        {revCount > 0 && (
                          <span className="font-semibold text-violet-600 dark:text-violet-400">
                            {revCount} final rev
                          </span>
                        )}
                        {backlog > 0 && (
                          <span className="font-semibold text-rose-600 dark:text-rose-400">
                            {backlog} backlog
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </aside>

        {/* Right Desk: Chapters for Selected Subject */}
        <section className="lg:col-span-8">
          {!activeSubject ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-12 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Select a subject on the left or create a new one to manage chapters.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
              {/* Subject Desk Header */}
              <div className="border-b border-slate-200 dark:border-slate-800 p-6 space-y-4">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-3 w-3 rounded-sm"
                        style={{ backgroundColor: activeSubject.color }}
                        aria-hidden="true"
                      />
                      <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50">
                        {activeSubject.name}
                      </h2>
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {isMajorPercentageSubject(activeSubject)
                        ? 'Major Subject (Counts in % Score)'
                        : 'Grade / Oral Only (Does not affect %)'}{' '}
                      · {getTierInfo(activeSubject.tier).label} · {activeSubject.totalMarks} Total Marks ·{' '}
                      {activeSubject.chapters.length} Chapters
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowBulkBox((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                    >
                      <ListPlus className="h-4 w-4 text-cyan-500" />
                      Bulk Add Chapters
                    </button>
                    <button
                      type="button"
                      onClick={openAddChapter}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors whitespace-nowrap"
                    >
                      <Plus className="h-4 w-4" />
                      Add Chapter
                    </button>
                  </div>
                </div>

                {/* DAV PYQ Exam Pattern Summary Bar for Selected Subject */}
                {subjectPyqPattern && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/8 px-4 py-2.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2 text-slate-700 dark:text-slate-300">
                      <Flame className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        DAV Annual Paper Pattern ({subjectPyqPattern.fullMarks}M):
                      </span>
                      <span>
                        {subjectPyqPattern.sections
                          .map((s) => `${s.section} ${s.totalMarks}M`)
                          .join(' · ')}
                      </span>
                      <span aria-hidden="true" className="text-slate-400">·</span>
                      <span className="text-slate-500 dark:text-slate-400">
                        Difficulty: {subjectPyqPattern.difficultyLevel}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenBlueprintVault(activeSubject.id)}
                        className="font-semibold text-indigo-700 dark:text-indigo-300 hover:underline whitespace-nowrap"
                      >
                        Sync Upcoming Blueprint
                      </button>
                      <span aria-hidden="true" className="text-slate-400">·</span>
                      <button
                        type="button"
                        onClick={() => onOpenPyqAnalyzer(activeSubject.id)}
                        className="font-semibold text-amber-700 dark:text-amber-300 hover:underline whitespace-nowrap"
                      >
                        Open Paper Vault
                      </button>
                    </div>
                  </div>
                )}

                {/* 1-Click Bulk Add Chapters Panel */}
                {showBulkBox && (
                  <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        1-Click Bulk Add Chapters (one chapter per line)
                      </p>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Optional weightage: Chapter Name | 10
                      </span>
                    </div>
                    <textarea
                      rows={4}
                      value={bulkText}
                      onChange={(e) => setBulkText(e.target.value)}
                      placeholder={'Integers and Properties | 8\nFractions and Decimals | 10\nData Handling | 6'}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowBulkBox(false)}
                        className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-slate-800"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleBulkSubmit}
                        className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                      >
                        Create All Chapters
                      </button>
                    </div>
                  </div>
                )}

                {/* Search, Term-I HY Filter, Status Filter & Inline Bulk Select */}
                <div className="space-y-3">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative flex-1 max-w-sm">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search chapters or notes..."
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setMustMasterOnly((v) => !v)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          mustMasterOnly
                            ? 'border-indigo-500 bg-indigo-600 text-white'
                            : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-indigo-500/50 hover:text-indigo-700 dark:hover:text-indigo-300'
                        }`}
                      >
                        <FileCheck2 className="h-3.5 w-3.5" />
                        Must-Master Blueprint ({subjectMustMasterChapters.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setPyqHotspotsOnly((v) => !v)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          pyqHotspotsOnly
                            ? 'border-amber-500 bg-amber-600 text-white'
                            : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-amber-500/50 hover:text-amber-700 dark:hover:text-amber-300'
                        }`}
                      >
                        <Flame className="h-3.5 w-3.5" />
                        PYQ Hotspots ({subjectPyqChapters.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setMissingVideoOnly((v) => !v)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          missingVideoOnly
                            ? 'border-amber-500 bg-amber-600 text-white'
                            : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-amber-500/50 hover:text-amber-700 dark:hover:text-amber-300'
                        }`}
                      >
                        <VideoOff className="h-3.5 w-3.5" />
                        Missing Video ({subjectMissingVideoChapters.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setHyOnlyFilter((v) => !v)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          hyOnlyFilter
                            ? 'border-violet-500 bg-violet-600 text-white'
                            : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-violet-500/50 hover:text-violet-700 dark:hover:text-violet-300'
                        }`}
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Term-1 Final Carryover ({subjectHyChapters.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (bulkSelectMode) {
                            setBulkSelectMode(false);
                            setSelectedChapterIds(new Set());
                          } else {
                            setBulkSelectMode(true);
                          }
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          bulkSelectMode
                            ? 'border-indigo-500 bg-indigo-600 text-white'
                            : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <ListChecks className="h-3.5 w-3.5" />
                        {bulkSelectMode ? 'Exit Bulk Select' : 'Bulk Select'}
                      </button>
                    </div>
                  </div>

                  <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-1">
                    {(['All', 'Pending', 'Needs Revision', 'Completed', 'Backlog'] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setStatusFilter(tab)}
                        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          statusFilter === tab
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        {tab === 'Needs Revision' ? 'Final Revision' : tab}
                      </button>
                    ))}
                  </div>

                  {/* Inline Bulk Selection Bar (visible when Bulk Select mode is active) */}
                  {bulkSelectMode && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-4 py-2.5">
                      <div className="flex flex-wrap items-center gap-2.5 text-xs">
                        <span className="font-mono tabular-nums font-bold text-indigo-800 dark:text-indigo-200 whitespace-nowrap">
                          {selectedChapterIds.size} selected
                        </span>
                        <span className="text-slate-400" aria-hidden="true">·</span>
                        {subjectHyChapters.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const hyIds = subjectHyChapters.map((c) => c.id);
                              const allHyIn = hyIds.every((id) => selectedChapterIds.has(id));
                              setSelectedChapterIds((prev) => {
                                const next = new Set(prev);
                                hyIds.forEach((id) => {
                                  if (allHyIn) next.delete(id);
                                  else next.add(id);
                                });
                                return next;
                              });
                            }}
                            className="font-semibold text-violet-700 dark:text-violet-300 hover:underline whitespace-nowrap"
                          >
                            Select Term-1 Carryover ({subjectHyChapters.length})
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const visIds = filteredChapters.map((c) => c.id);
                            const allVisIn =
                              visIds.length > 0 &&
                              visIds.every((id) => selectedChapterIds.has(id));
                            setSelectedChapterIds((prev) => {
                              const next = new Set(prev);
                              visIds.forEach((id) => {
                                if (allVisIn) next.delete(id);
                                else next.add(id);
                              });
                              return next;
                            });
                          }}
                          className="font-semibold text-indigo-700 dark:text-indigo-300 hover:underline whitespace-nowrap"
                        >
                          Select Visible ({filteredChapters.length})
                        </button>
                        {selectedChapterIds.size > 0 && (
                          <button
                            type="button"
                            onClick={() => setSelectedChapterIds(new Set())}
                            className="font-medium text-slate-600 dark:text-slate-400 hover:underline whitespace-nowrap"
                          >
                            Clear
                          </button>
                        )}
                      </div>

                      {selectedChapterIds.size > 0 && (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => applyInlineBulkStatus('Completed')}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors whitespace-nowrap"
                          >
                            <CheckCheck className="h-3.5 w-3.5" />
                            Mark Completed
                          </button>
                          <button
                            type="button"
                            onClick={() => applyInlineBulkStatus('Needs Revision')}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 transition-colors whitespace-nowrap"
                          >
                            <History className="h-3.5 w-3.5" />
                            Mark Final Revision
                          </button>
                          <button
                            type="button"
                            onClick={() => applyInlineBulkStatus('Pending')}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Move to Pending
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Chapters List */}
              {filteredChapters.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    No matching chapters found.
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Try clearing your search/HY filter or add chapters to {activeSubject.name}.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredChapters.map((ch, idx) => {
                    const chapterVideos = getChapterVideos(ch);
                    const hasDriveAudio = Boolean(resolveAudioStreamUrl(ch.driveAudioUrl).streamUrl);
                    const hasLocalAudio = Boolean(ch.localAudioName);
                    const isRowSelected = selectedChapterIds.has(ch.id);
                    const pyqHotspot = findChapterPyqHotspot(
                      state.pyqHotspotsData,
                      ch,
                      activeSubject
                    );

                    return (
                      <div
                        key={ch.id}
                        className={`flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 transition-colors ${
                          bulkSelectMode && isRowSelected
                            ? 'bg-indigo-500/8 dark:bg-indigo-500/12'
                            : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/30'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          {bulkSelectMode ? (
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={isRowSelected}
                              aria-label={`Select ${ch.title} for bulk update`}
                              onClick={() => toggleSelectChapter(ch.id)}
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
                            >
                              <span
                                className={`flex h-5 w-5 items-center justify-center rounded-md border transition-colors ${
                                  isRowSelected
                                    ? 'border-indigo-600 bg-indigo-600 text-white'
                                    : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-transparent'
                                }`}
                              >
                                <Check className="h-3.5 w-3.5 stroke-[3]" />
                              </span>
                            </button>
                          ) : (
                            <ChapterCheckbox
                              checked={ch.status === 'Completed'}
                              chapterTitle={ch.title}
                              onToggle={() => onToggleChapterComplete(activeSubject.id, ch.id)}
                            />
                          )}
                          <div className="min-w-0 space-y-1.5 pt-0.5">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                              <span className="font-mono tabular-nums text-slate-400">
                                {String(idx + 1).padStart(2, '0')}.
                              </span>
                              <span
                                className={`font-semibold ${
                                  ch.status === 'Completed'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : ch.status === 'Needs Revision'
                                      ? 'text-violet-600 dark:text-violet-400'
                                      : ch.status === 'Backlog'
                                        ? 'text-rose-600 dark:text-rose-400'
                                        : 'text-amber-600 dark:text-amber-400'
                                }`}
                              >
                                {ch.status === 'Needs Revision' ? 'Needs Revision' : ch.status}
                              </span>
                              {ch.termOrigin && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span
                                    className={
                                      ch.termOrigin === 'Term-1 Carryover'
                                        ? 'font-medium text-violet-600 dark:text-violet-400'
                                        : 'text-slate-500 dark:text-slate-400'
                                    }
                                  >
                                    {ch.termOrigin}
                                  </span>
                                </>
                              )}
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">{ch.marksWeightage} Marks</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {ch.scheduledDate ? formatDisplayDate(ch.scheduledDate) : 'Unscheduled'}
                              </span>
                              {ch.dppSummary && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums text-cyan-600 dark:text-cyan-400">
                                    DPP {ch.dppSummary.score}/{ch.dppSummary.maxScore}
                                  </span>
                                </>
                              )}
                              {pt4ChapterIds.has(ch.id) && (
                                <span className="inline-flex items-center rounded-md border border-cyan-500/35 bg-cyan-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-700 dark:text-cyan-300">
                                  PT-4 Priority
                                </span>
                              )}
                              {ch.isHard && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-semibold text-rose-600 dark:text-rose-400">
                                    Hard
                                  </span>
                                </>
                              )}
                            </div>

                            <h3
                              className={`text-sm font-bold transition-colors ${
                                ch.status === 'Completed'
                                  ? 'text-slate-500 dark:text-slate-400 line-through'
                                  : 'text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {ch.title}
                            </h3>

                            {/* Mandatory Per-Chapter Blueprint Breakdown (clean unboxed metadata) */}
                            {ch.blueprintAnalysis && (
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                                <span
                                  className={`font-semibold ${
                                    ch.blueprintAnalysis.priorityTier === 'Must-Master'
                                      ? 'text-amber-700 dark:text-amber-300'
                                      : ch.blueprintAnalysis.priorityTier === 'High-ROI'
                                        ? 'text-indigo-700 dark:text-indigo-300'
                                        : ch.blueprintAnalysis.priorityTier === 'Excluded'
                                          ? 'text-rose-600 dark:text-rose-400'
                                          : 'text-slate-600 dark:text-slate-400'
                                  }`}
                                >
                                  Blueprint: {ch.blueprintAnalysis.priorityTier}
                                </span>
                                <span aria-hidden="true" className="text-slate-400">·</span>
                                <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                                  {ch.blueprintAnalysis.includedInUpcoming
                                    ? formatQuestionSplitShort(ch.blueprintAnalysis.questionSplit)
                                    : 'Excluded from upcoming blueprint'}
                                </span>
                                {ch.blueprintAnalysis.sourceKind === 'uploaded-blueprint' && (
                                  <>
                                    <span aria-hidden="true" className="text-slate-400">·</span>
                                    <span className="text-emerald-700 dark:text-emerald-300 font-medium">
                                      Synced ({ch.blueprintAnalysis.examLabel})
                                    </span>
                                  </>
                                )}
                              </div>
                            )}

                            <div className="flex flex-wrap items-center gap-2 text-[11px]">
                              {pyqHotspot && (
                                <button
                                  type="button"
                                  onClick={() => onOpenLecture(activeSubject, ch)}
                                  title={`${pyqHotspot.hotspotLevel} Priority PYQ Hotspot — ${pyqHotspot.totalPyqMarksSeen}M tested across ${pyqHotspot.appearancesCount} DAV paper(s). Click to view Frequently Asked Concepts.`}
                                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold transition-colors ${
                                    pyqHotspot.hotspotLevel === 'High'
                                      ? 'border-rose-500/40 bg-rose-500/12 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20'
                                      : 'border-amber-500/40 bg-amber-500/12 text-amber-800 dark:text-amber-300 hover:bg-amber-500/20'
                                  }`}
                                >
                                  <Flame className="h-3 w-3" />
                                  PYQ / Exam Hotspot · {pyqHotspot.totalPyqMarksSeen}M
                                </button>
                              )}
                              {chapterVideos.length > 0 ? (
                                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                                  <Video className="h-3 w-3" />
                                  Video Ready ({chapterVideos.length}{' '}
                                  {chapterVideos.length === 1 ? 'Part' : 'Parts'})
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/12 px-2.5 py-0.5 font-semibold text-amber-700 dark:text-amber-300">
                                  <VideoOff className="h-3 w-3" />
                                  No Video
                                </span>
                              )}

                              <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                                <Headphones className="h-3 w-3" />
                                {hasLocalAudio
                                  ? `NotebookLM Audio (${ch.localAudioName})`
                                  : hasDriveAudio
                                    ? 'Drive / Direct Podcast linked'
                                    : 'NotebookLM Audio Hub ready'}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pl-12 sm:pl-0 shrink-0">
                          {onMoveToToday && ch.status !== 'Completed' && (
                            <button
                              type="button"
                              disabled={ch.scheduledDate === todayISO}
                              onClick={() => onMoveToToday(activeSubject.id, ch.id)}
                              title={
                                ch.scheduledDate === todayISO
                                  ? "Already in Today's Agenda"
                                  : "Pull this chapter into Today's Agenda immediately"
                              }
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                                ch.scheduledDate === todayISO
                                  ? 'border-cyan-500/40 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 cursor-default'
                                  : 'border-cyan-500/40 bg-cyan-500/8 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20'
                              }`}
                            >
                              <CalendarPlus className="h-3.5 w-3.5" />
                              {ch.scheduledDate === todayISO ? 'Today ✓' : 'Move to Today'}
                            </button>
                          )}
                          {onToggleChapterHard && (
                            <button
                              type="button"
                              onClick={() => onToggleChapterHard(activeSubject.id, ch.id)}
                              title={
                                ch.isHard
                                  ? 'Remove Hard tag'
                                  : 'Flag as Hard — targets extra practice in Mock Test, Paper Generator & AI Assistant'
                              }
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                                ch.isHard
                                  ? 'border-rose-500/50 bg-rose-500/15 text-rose-700 dark:text-rose-300 hover:bg-rose-500/25'
                                  : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-700 dark:hover:text-rose-300'
                              }`}
                            >
                              {ch.isHard ? 'Hard ✓' : 'Hard'}
                            </button>
                          )}
                          {ch.status !== 'Completed' && (
                            <button
                              type="button"
                              onClick={() => onToggleNeedsRevision(activeSubject.id, ch.id)}
                              title={
                                ch.status === 'Needs Revision'
                                  ? 'Move back to Phase 1 Pending'
                                  : 'Move to Phase 2 Final Revision Queue (Needs Revision)'
                              }
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                                ch.status === 'Needs Revision'
                                  ? 'border-violet-500/50 bg-violet-500/15 text-violet-700 dark:text-violet-300 hover:bg-violet-500/25'
                                  : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-violet-500/40 hover:bg-violet-500/10 hover:text-violet-700 dark:hover:text-violet-300'
                              }`}
                            >
                              <History className="h-3.5 w-3.5" />
                              {ch.status === 'Needs Revision' ? 'Final Rev ✓' : 'Needs Rev'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenLecture(activeSubject, ch)}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap ${
                              ch.status === 'Needs Revision'
                                ? 'bg-violet-600 hover:bg-violet-500'
                                : 'bg-indigo-600 hover:bg-indigo-500'
                            }`}
                          >
                            {ch.status === 'Needs Revision' ? (
                              <>
                                <Zap className="h-3.5 w-3.5" />
                                Fast Revision
                              </>
                            ) : (
                              <>
                                <Play className="h-3.5 w-3.5 fill-current" />
                                Lecture Room
                              </>
                            )}
                          </button>
                          {(ch.status === 'Completed' || ch.status === 'Needs Revision') && (
                            <button
                              type="button"
                              onClick={() => onOpenDpp(activeSubject, ch)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20 transition-colors whitespace-nowrap"
                            >
                              <FileCheck2 className="h-3.5 w-3.5" />
                              AI DPP
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditChapter(ch)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                            aria-label={`Edit ${ch.title}`}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteChapter(activeSubject.id, ch.id)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-500"
                            aria-label={`Delete ${ch.title}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Add / Edit Subject Modal */}
      {subjectModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmitSubject}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {editingSubjectId ? 'Edit Subject' : 'Add New Subject'}
              </h2>
              <button
                type="button"
                onClick={() => setSubjectModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4 p-6">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Subject Name
                </label>
                <input
                  type="text"
                  required
                  value={subName}
                  onChange={(e) => setSubName(e.target.value)}
                  placeholder="e.g., Physics, Sanskrit, General Knowledge"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Weightage Tier
                  </label>
                  <select
                    value={subTier}
                    onChange={(e) => setSubTier(Number(e.target.value) as WeightageTier)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value={1}>Tier 1 — Heavy (3-4x/wk)</option>
                    <option value={2}>Tier 2 — Medium (2x/wk)</option>
                    <option value={3}>Tier 3 — Light (1x/wk)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Total Exam Marks
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={200}
                    value={subMarks}
                    onChange={(e) => setSubMarks(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Subject Accent Color
                </label>
                <div className="flex flex-wrap gap-2">
                  {SUBJECT_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setSubColor(hex)}
                      className={`h-7 w-7 rounded-lg transition-transform ${
                        subColor === hex ? 'scale-110 ring-2 ring-indigo-500 ring-offset-2 dark:ring-offset-[#111827]' : ''
                      }`}
                      style={{ backgroundColor: hex }}
                      aria-label={`Select color ${hex}`}
                    />
                  ))}
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 dark:border-slate-800 px-6 py-4">
              <button
                type="button"
                onClick={() => setSubjectModalOpen(false)}
                className="rounded-lg px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                {editingSubjectId ? 'Save Changes' : 'Add Subject'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add / Edit Chapter Modal */}
      {chapterModalOpen && activeSubject && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmitChapter}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {editingChapterId ? 'Edit Chapter Details' : `Add Chapter to ${activeSubject.name}`}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  YouTube lecture and Google Drive NotebookLM audio links are optional.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setChapterModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-6">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Chapter Title
                </label>
                <input
                  type="text"
                  required
                  value={chTitle}
                  onChange={(e) => setChTitle(e.target.value)}
                  placeholder="e.g., Exponents and Powers"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Marks Weightage
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={chMarks}
                    onChange={(e) => setChMarks(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Status
                  </label>
                  <select
                    value={chStatus}
                    onChange={(e) => setChStatus(e.target.value as ChapterStatus)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="Pending">Pending (Fresh Term-2)</option>
                    <option value="Needs Revision">Needs Revision (HY Studied)</option>
                    <option value="Completed">Completed</option>
                    <option value="Backlog">Backlog</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Scheduled Date
                  </label>
                  <input
                    type="date"
                    value={chDate}
                    onChange={(e) => setChDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  YouTube Lecture URL or 11-Char Video ID (Optional)
                </label>
                <input
                  type="text"
                  value={chYoutube}
                  onChange={(e) => setChYoutube(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=... or leave blank for auto DAV Guru embed"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {parsedYtId ? (
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-mono">
                      <CheckCircle2 className="h-3 w-3" />
                      Detected Video ID: {parsedYtId}
                    </span>
                  ) : (
                    `Blank fallback: auto-searches "DAV Class 7 ${activeSubject.name} ${chTitle || '[Chapter]'} DAV Guru"`
                  )}
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Google Drive NotebookLM Audio Link or Direct MP3/WAV (Optional)
                </label>
                <input
                  type="text"
                  value={chAudio}
                  onChange={(e) => setChAudio(e.target.value)}
                  placeholder="https://drive.google.com/file/d/FILE_ID/view or direct .mp3 link"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {parsedAudio.sourceType === 'drive' ? (
                    <span className="text-emerald-600 dark:text-emerald-400">
                      Google Drive share link detected — will stream automatically via direct audio URL.
                    </span>
                  ) : parsedAudio.sourceType === 'direct' ? (
                    <span className="text-emerald-600 dark:text-emerald-400">
                      Direct audio URL ready for HTML5 player.
                    </span>
                  ) : (
                    'Leave blank to use the built-in Gemini AI Hinglish Teacher-Student Podcast generator.'
                  )}
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  NotebookLM Study Guide / Master Notes
                </label>
                <textarea
                  rows={5}
                  value={chNotes}
                  onChange={(e) => setChNotes(e.target.value)}
                  placeholder="Paste NotebookLM summaries, formulas, key definitions, or revision notes here..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 dark:border-slate-800 px-6 py-4">
              <button
                type="button"
                onClick={() => setChapterModalOpen(false)}
                className="rounded-lg px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                {editingChapterId ? 'Save Chapter' : 'Create Chapter'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
