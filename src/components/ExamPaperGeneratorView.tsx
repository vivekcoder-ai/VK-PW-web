import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  BookMarked,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileImage,
  FileText,
  FileUp,
  FolderOpen,
  Link2,
  Loader2,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  AppState,
  ExamPaperDocCategory,
  GeneratedFinalExamPaper,
  SubjectBookLink,
} from '../types';
import {
  deleteExamRepoDocument,
  emitEcosystemRepoUpdated,
  formatDocSize,
  getExamRepoDocument,
  listAllExamRepoCounts,
  listExamRepoDocsBySubject,
  readBlobAsBase64Async,
  saveExamRepoDocument,
  type ExamRepoDocumentMeta,
  type SubjectRepoCount,
} from '../utils/examPaperStorage';
import { extractPdfForGemini } from '../utils/pdfParser';
import { apiGenerateFinalExamPaper } from '../utils/api';
import {
  buildSubjectUnifiedContext,
  getDefaultBookLabel,
  getSubjectBookLinks,
} from '../utils/unifiedEcosystem';

function getSafeExternalHref(raw: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
  } catch {
    return null;
  }
  return null;
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDurationLabel(minutes: number): string {
  const safe = Math.max(30, Math.round(Number(minutes) || 180));
  const hrs = Math.floor(safe / 60);
  const mins = safe % 60;
  if (mins === 0) return `${hrs} ${hrs === 1 ? 'Hour' : 'Hours'}`;
  if (mins === 30) return `${hrs}.5 Hours`;
  return `${hrs}h ${mins}m`;
}

function downloadPrintablePaperHtml(
  paper: GeneratedFinalExamPaper,
  includeAnswers: boolean
): void {
  const sectionsHtml = paper.sections
    .map((sec) => {
      const qsHtml = sec.questions
        .map((q) => {
          const passageHtml =
            q.passage && q.passage.trim()
              ? `<div class="passage">${escapeHtml(q.passage)}</div>`
              : '';
          const optsHtml =
            q.options && q.options.length > 0
              ? `<div class="options">${q.options
                  .map((o) => `<div>${escapeHtml(o)}</div>`)
                  .join('')}</div>`
              : '';
          const choiceHtml =
            q.internalChoiceText && q.internalChoiceText.trim()
              ? `<div class="or-choice"><strong>OR</strong><p>${escapeHtml(q.internalChoiceText)}</p></div>`
              : '';
          const ansHtml = includeAnswers
            ? `<div class="ans"><strong>Answer Key:</strong> ${escapeHtml(q.answerKey)}${
                q.markingSteps
                  ? `<div class="steps"><em>Marking Steps:</em> ${escapeHtml(q.markingSteps)}</div>`
                  : ''
              }</div>`
            : '';
          return `<div class="q-item">
            <div class="q-row">
              <div class="q-body">
                ${passageHtml}
                <p><strong>${escapeHtml(q.qNo)}.</strong> ${escapeHtml(q.questionText)}</p>
                ${optsHtml}
                ${choiceHtml}
              </div>
              <div class="q-marks">[${Number(q.marks) || 0}]</div>
            </div>
            ${ansHtml}
          </div>`;
        })
        .join('');
      return `<section class="sec">
        <div class="sec-head">
          <h3>${escapeHtml(sec.sectionCode)} — ${escapeHtml(sec.title)}</h3>
          <span>(${Number(sec.totalMarks) || 0} Marks)</span>
        </div>
        ${sec.instructions ? `<p class="sec-inst">${escapeHtml(sec.instructions)}</p>` : ''}
        ${qsHtml}
      </section>`;
    })
    .join('');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(paper.title)} — ${escapeHtml(paper.subjectName)}</title>
  <style>
    body { font-family: Georgia, "Times New Roman", serif; color: #111; max-width: 820px; margin: 28px auto; padding: 0 20px; line-height: 1.5; }
    header { text-align: center; border-bottom: 2px solid #111; padding-bottom: 12px; margin-bottom: 16px; }
    header h1 { font-size: 20px; margin: 4px 0; }
    .meta { display: flex; justify-content: space-between; font-weight: bold; font-size: 13px; margin-top: 10px; }
    .inst { border-bottom: 1px solid #bbb; padding-bottom: 12px; margin-bottom: 18px; font-size: 13px; }
    .sec { margin-bottom: 24px; }
    .sec-head { display: flex; justify-content: space-between; border-bottom: 1px solid #333; padding-bottom: 4px; margin-bottom: 8px; }
    .sec-head h3 { margin: 0; font-size: 15px; }
    .sec-inst { font-size: 12px; color: #444; margin: 0 0 10px; }
    .q-item { margin-bottom: 14px; page-break-inside: avoid; }
    .q-row { display: flex; justify-content: space-between; gap: 16px; }
    .q-body { flex: 1; white-space: pre-wrap; font-size: 14px; }
    .q-body p { margin: 0 0 6px; }
    .q-marks { font-weight: bold; font-size: 13px; white-space: nowrap; }
    .passage { background: #f5f5f5; border: 1px solid #ccc; padding: 10px; margin-bottom: 8px; font-size: 13px; }
    .options { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 16px; padding-left: 18px; font-size: 13px; }
    .or-choice { padding-left: 18px; margin-top: 6px; }
    .ans { margin: 8px 0 0 18px; padding: 8px 10px; background: #ecfdf5; border-left: 3px solid #059669; font-size: 13px; }
    .steps { margin-top: 4px; color: #333; font-size: 12px; }
    @media print { body { margin: 12px; } }
  </style>
</head>
<body>
  <header>
    <div style="font-size:12px;font-weight:bold;letter-spacing:1px;">D.A.V. PUBLIC SCHOOLS (BIHAR ZONE) · CLASS VII</div>
    <h1>${escapeHtml(paper.title)}</h1>
    <div style="font-size:13px;">${escapeHtml(paper.examSession)}</div>
    <div class="meta">
      <span>Time Allowed: ${formatDurationLabel(paper.durationMinutes || 180)}</span>
      <span>Subject: ${escapeHtml(paper.subjectName)}</span>
      <span>Maximum Marks: ${Number(paper.totalMarks) || 70}</span>
    </div>
  </header>
  ${
    paper.generalInstructions?.length
      ? `<div class="inst"><strong>General Instructions:</strong><ol>${paper.generalInstructions
          .map((i) => `<li>${escapeHtml(i)}</li>`)
          .join('')}</ol></div>`
      : ''
  }
  ${sectionsHtml}
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeSub = paper.subjectName.replace(/[^a-z0-9]+/gi, '_');
  const marksTag = Number(paper.totalMarks) || 70;
  const dateStamp = (paper.generatedAt || new Date().toISOString()).slice(0, 10);
  a.href = url;
  a.download = `DAV_Class7_${safeSub}_${marksTag}M_Paper_${dateStamp}${includeAnswers ? '_WithKey' : ''}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

interface ExamPaperGeneratorViewProps {
  state: AppState;
  onSaveBookLinks: (subjectId: string, links: SubjectBookLink[]) => void;
  onSaveGeneratedPaper: (subjectId: string, paper: GeneratedFinalExamPaper) => void;
  onDeleteGeneratedPaper: (paperId: string) => void;
  onToast: (
    type: 'success' | 'error' | 'info' | 'warning',
    title: string,
    detail?: string
  ) => void;
}

const DOC_CATEGORY_OPTIONS: Array<{ value: ExamPaperDocCategory; label: string }> = [
  { value: 'book', label: 'DAV Textbook / Chapter PDF' },
  { value: 'annual-pyq', label: 'Previous Year Annual Paper' },
  { value: 'pt1', label: 'PT-1 Question Paper' },
  { value: 'half-yearly', label: 'Half-Yearly Exam Paper' },
  { value: 'pt3', label: 'PT-3 Question Paper' },
  { value: 'pt4', label: 'PT-4 Question Paper' },
  { value: 'sample', label: 'DAV Sample / Blueprint Paper' },
];

function getCategoryLabel(cat: ExamPaperDocCategory): string {
  return DOC_CATEGORY_OPTIONS.find((o) => o.value === cat)?.label || cat;
}

export const ExamPaperGeneratorView: React.FC<ExamPaperGeneratorViewProps> = ({
  state,
  onSaveBookLinks,
  onSaveGeneratedPaper,
  onDeleteGeneratedPaper,
  onToast,
}) => {
  const allSavedPapers = useMemo(() => {
    const byId = new Map<string, GeneratedFinalExamPaper>();
    (state.generatedPaperHistory || []).forEach((p) => {
      if (p?.id) byId.set(p.id, p);
    });
    Object.values(state.generatedFinalPapers || {}).forEach((p) => {
      if (p?.id) byId.set(p.id, p);
    });
    return Array.from(byId.values()).sort((a, b) =>
      (b.generatedAt || '').localeCompare(a.generatedAt || '')
    );
  }, [state.generatedPaperHistory, state.generatedFinalPapers]);

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(() => {
    // Auto-focus the subject of the most recently generated paper so the user immediately sees it
    const latest =
      state.generatedPaperHistory?.[0] ||
      Object.values(state.generatedFinalPapers || {})[0];
    if (latest && state.subjects.some((s) => s.id === latest.subjectId)) {
      return latest.subjectId;
    }
    return state.subjects[0]?.id || '';
  });
  const [selectedPaperId, setSelectedPaperId] = useState<string | null>(
    () => allSavedPapers[0]?.id || null
  );
  const [bookLinkDrafts, setBookLinkDrafts] = useState<SubjectBookLink[]>([]);
  const [docCategory, setDocCategory] = useState<ExamPaperDocCategory>('annual-pyq');
  const [subjectDocs, setSubjectDocs] = useState<ExamRepoDocumentMeta[]>([]);
  const [repoCounts, setRepoCounts] = useState<Record<string, SubjectRepoCount>>({});
  const [loadingDocs, setLoadingDocs] = useState(false);

  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadStage, setUploadStage] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const [examPreset, setExamPreset] = useState<'vault-blueprint' | 'annual-70' | 'pt4-40' | 'custom'>('vault-blueprint');
  const [customMarks, setCustomMarks] = useState<number>(70);
  const [customFocusNotes, setCustomFocusNotes] = useState('');
  const [generating, setGenerating] = useState(false);
  const [genStage, setGenStage] = useState('');
  const [genError, setGenError] = useState<string | null>(null);
  const [driveStatusNote, setDriveStatusNote] = useState<string | null>(null);

  const [showAllAnswers, setShowAllAnswers] = useState(false);
  const [revealedQuestionKeys, setRevealedQuestionKeys] = useState<Record<string, boolean>>({});
  const [showWeightageBreakdown, setShowWeightageBreakdown] = useState(true);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const paperPreviewRef = useRef<HTMLDivElement>(null);

  const scrollToPaper = useCallback(() => {
    setTimeout(() => {
      paperPreviewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  }, []);

  const activeSubject = useMemo(
    () =>
      state.subjects.find((s) => s.id === selectedSubjectId) ||
      state.subjects[0] ||
      null,
    [state.subjects, selectedSubjectId]
  );

  // Keep selectedSubjectId valid if subjects change
  useEffect(() => {
    if (activeSubject && activeSubject.id !== selectedSubjectId) {
      setSelectedSubjectId(activeSubject.id);
    }
  }, [activeSubject, selectedSubjectId]);

  // Sync saved multi-book Drive links for active subject
  useEffect(() => {
    if (!activeSubject) return;
    const savedLinks = getSubjectBookLinks(state, activeSubject.id, activeSubject.name);
    setBookLinkDrafts(
      savedLinks.length > 0
        ? savedLinks
        : [
            {
              id: `book-draft-${activeSubject.id}-1`,
              label: getDefaultBookLabel(activeSubject.name, 0),
              url: '',
            },
          ]
    );
    setDriveStatusNote(null);
    setRevealedQuestionKeys({});
  }, [activeSubject, state.subjectBookLinks]);

  const refreshRepoData = useCallback(async (subjectId: string) => {
    if (!subjectId) return;
    setLoadingDocs(true);
    try {
      const [docs, counts] = await Promise.all([
        listExamRepoDocsBySubject(subjectId),
        listAllExamRepoCounts(),
      ]);
      setSubjectDocs(docs);
      setRepoCounts(counts);
    } catch (err) {
      console.warn('Could not load IndexedDB exam repo:', err);
    } finally {
      setLoadingDocs(false);
    }
  }, []);

  useEffect(() => {
    if (activeSubject?.id) {
      void refreshRepoData(activeSubject.id);
    }
  }, [activeSubject?.id, refreshRepoData]);

  const activePaper: GeneratedFinalExamPaper | null = useMemo(() => {
    if (selectedPaperId) {
      const exact = allSavedPapers.find((p) => p.id === selectedPaperId);
      if (exact && (!activeSubject || exact.subjectId === activeSubject.id)) {
        return exact;
      }
    }
    if (!activeSubject) return allSavedPapers[0] || null;
    return (
      allSavedPapers.find((p) => p.subjectId === activeSubject.id) ||
      state.generatedFinalPapers?.[activeSubject.id] ||
      null
    );
  }, [selectedPaperId, allSavedPapers, activeSubject, state.generatedFinalPapers]);

  const unifiedContext = useMemo(
    () => (activeSubject ? buildSubjectUnifiedContext(state, activeSubject) : null),
    [state, activeSubject]
  );

  const vaultBlueprintMarks = unifiedContext?.vaultFullMarks || 70;
  const resolvedTargetMarks = useMemo(() => {
    if (examPreset === 'annual-70') return 70;
    if (examPreset === 'pt4-40') return 40;
    if (examPreset === 'custom') {
      return Math.max(15, Math.min(100, Math.round(Number(customMarks) || 70)));
    }
    return vaultBlueprintMarks;
  }, [examPreset, customMarks, vaultBlueprintMarks]);

  const resolvedDurationMinutes = useMemo(() => {
    if (resolvedTargetMarks >= 65) return 180;
    if (resolvedTargetMarks >= 50) return 120;
    if (resolvedTargetMarks >= 35) return 90;
    return 60;
  }, [resolvedTargetMarks]);

  const resolvedExamModeShort = useMemo(() => {
    if (examPreset === 'pt4-40') return 'PT-4';
    if (examPreset === 'custom') return 'Custom';
    return 'Annual';
  }, [examPreset]);

  const resolvedExamTypeLabel = useMemo(() => {
    if (examPreset === 'pt4-40') return 'Periodic Test-4 (PT-4) Examination';
    if (examPreset === 'custom') {
      return `DAV Class VII Custom Practice Paper (${resolvedTargetMarks} Marks)`;
    }
    return 'Annual / Final Examination (Bihar Zone)';
  }, [examPreset, resolvedTargetMarks]);

  const handleAddBookLinkRow = () => {
    if (!activeSubject) return;
    setBookLinkDrafts((prev) => [
      ...prev,
      {
        id: `book-${activeSubject.id}-${Date.now()}-${prev.length + 1}`,
        label: getDefaultBookLabel(activeSubject.name, prev.length),
        url: '',
      },
    ]);
  };

  const handleUpdateBookRow = (
    rowId: string,
    field: 'label' | 'url',
    value: string
  ) => {
    setBookLinkDrafts((prev) =>
      prev.map((row) => (row.id === rowId ? { ...row, [field]: value } : row))
    );
  };

  const handleRemoveBookRow = (rowId: string) => {
    if (!activeSubject) return;
    const remaining = bookLinkDrafts.filter((row) => row.id !== rowId);
    const cleanedToSave = remaining
      .filter((row) => row.url.trim().length > 0)
      .map((row, idx) => ({
        id: row.id,
        label: row.label.trim() || getDefaultBookLabel(activeSubject.name, idx),
        url: row.url.trim(),
      }));

    onSaveBookLinks(activeSubject.id, cleanedToSave);
    setBookLinkDrafts(
      remaining.length > 0
        ? remaining
        : [
            {
              id: `book-draft-${activeSubject.id}-${Date.now()}`,
              label: getDefaultBookLabel(activeSubject.name, 0),
              url: '',
            },
          ]
    );
    onToast('info', 'Book Link Removed', `Updated textbook links for ${activeSubject.name}.`);
  };

  const handleSaveDriveLinks = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSubject) return;
    const cleaned = bookLinkDrafts
      .filter((row) => row.url.trim().length > 0)
      .map((row, idx) => ({
        id: row.id || `book-${activeSubject.id}-${Date.now()}-${idx}`,
        label: row.label.trim() || getDefaultBookLabel(activeSubject.name, idx),
        url: row.url.trim(),
      }));

    onSaveBookLinks(activeSubject.id, cleaned);
    onToast(
      'success',
      cleaned.length > 0
        ? `Saved ${cleaned.length} Textbook ${cleaned.length === 1 ? 'Link' : 'Links'}`
        : 'Book Links Cleared',
      cleaned.length > 0
        ? `${activeSubject.name}: ${cleaned.map((c) => c.label).join(' + ')}`
        : `Cleared Google Drive textbook links for ${activeSubject.name}.`
    );
  };

  const handleUploadFiles = async (fileList: FileList | File[]) => {
    if (!activeSubject) return;
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setUploadingFile(true);
    setUploadProgress(5);

    let savedCount = 0;
    try {
      for (let idx = 0; idx < files.length; idx++) {
        const file = files[idx];
        const isPdf =
          file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
        const isImage =
          file.type.startsWith('image/') ||
          /\.(png|jpe?g|webp)$/i.test(file.name);

        if (!isPdf && !isImage) {
          onToast(
            'warning',
            `Skipped ${file.name}`,
            'Upload PDF documents or PNG/JPG/WEBP paper images.'
          );
          continue;
        }

        const MAX_FILE_BYTES = 25 * 1024 * 1024;
        if (file.size > MAX_FILE_BYTES) {
          onToast(
            'warning',
            `${file.name} is larger than 25 MB`,
            'For 4GB RAM safety, split very large books into chapter PDFs under 25 MB.'
          );
          continue;
        }

        let extractedText: string | undefined;
        let pageCount: number | undefined;

        if (isPdf) {
          setUploadStage(`Extracting text from ${file.name}...`);
          try {
            const pdfResult = await extractPdfForGemini(file, (stage, pct) => {
              setUploadStage(`${file.name}: ${stage}`);
              setUploadProgress(Math.min(90, pct));
            });
            pageCount = pdfResult.pageCount;
            if (pdfResult.extractedText && pdfResult.extractedText.trim().length >= 120) {
              // Store crisp extracted text in IndexedDB so generation uses almost zero RAM
              extractedText = pdfResult.extractedText.slice(0, 85000);
            }
          } catch {
            // Scanned PDF fallback — raw blob will be streamed via Gemini Vision during generation
          }
        } else {
          setUploadStage(`Saving ${file.name} (${formatDocSize(file.size)})...`);
          setUploadProgress(65);
        }

        setUploadStage(`Saving ${file.name} to IndexedDB...`);
        setUploadProgress(94);

        await saveExamRepoDocument({
          id: `doc-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          subjectId: activeSubject.id,
          subjectName: activeSubject.name,
          docCategory,
          fileName: file.name,
          mimeType: file.type || (isPdf ? 'application/pdf' : 'image/jpeg'),
          sizeBytes: file.size,
          extractedText,
          pageCount,
          blob: file,
          uploadedAt: new Date().toISOString(),
        });

        savedCount++;
      }

      await refreshRepoData(activeSubject.id);
      emitEcosystemRepoUpdated();

      if (savedCount > 0) {
        onToast(
          'success',
          `Stored ${savedCount} ${savedCount === 1 ? 'File' : 'Files'} for ${activeSubject.name}`,
          `Saved locally in IndexedDB and ready for ${resolvedTargetMarks}-mark DAV paper generation.`
        );
      }
    } catch (err) {
      onToast(
        'error',
        'Upload Failed',
        err instanceof Error ? err.message : 'Could not store file in IndexedDB.'
      );
    } finally {
      setUploadingFile(false);
      setUploadStage('');
      setUploadProgress(0);
    }
  };

  const handleDeleteDoc = async (doc: ExamRepoDocumentMeta) => {
    if (!activeSubject) return;
    try {
      await deleteExamRepoDocument(doc.id);
      await refreshRepoData(activeSubject.id);
      emitEcosystemRepoUpdated();
      onToast('info', 'Removed Document', `${doc.fileName} deleted from local IndexedDB.`);
    } catch (err) {
      onToast(
        'error',
        'Delete Failed',
        err instanceof Error ? err.message : 'Could not remove file.'
      );
    }
  };

  const handleGeneratePaper = async () => {
    if (!activeSubject || generating) return;

    setGenerating(true);
    setGenError(null);
    setDriveStatusNote(null);
    setGenStage(`Preparing ${activeSubject.name} syllabus & repository files...`);

    // Temporary payload array — explicitly cleared in finally block for 4GB RAM hygiene
    let preparedDocs: Array<{
      fileName: string;
      docCategory: string;
      mimeType: string;
      extractedText?: string;
      inlineBase64?: string;
    }> = [];

    try {
      const cleanedDraftLinks: SubjectBookLink[] = bookLinkDrafts
        .filter((row) => row.url.trim().length > 0)
        .map((row, idx) => ({
          id: row.id || `book-${activeSubject.id}-${Date.now()}-${idx}`,
          label: row.label.trim() || getDefaultBookLabel(activeSubject.name, idx),
          url: row.url.trim(),
        }));

      const persistedLinks = getSubjectBookLinks(
        state,
        activeSubject.id,
        activeSubject.name
      );
      const effectiveBookLinks =
        cleanedDraftLinks.length > 0 ? cleanedDraftLinks : persistedLinks;

      if (
        cleanedDraftLinks.length > 0 &&
        JSON.stringify(cleanedDraftLinks) !== JSON.stringify(persistedLinks)
      ) {
        onSaveBookLinks(activeSubject.id, cleanedDraftLinks);
      }

      // Read up to 6 stored docs asynchronously, preferring pre-extracted text over raw base64
      const docsToProcess = subjectDocs.slice(0, 6);
      let binaryBudgetBytes = 10 * 1024 * 1024; // 10 MB memory-safe total binary budget

      for (let i = 0; i < docsToProcess.length; i++) {
        const meta = docsToProcess[i];
        setGenStage(
          `Reading document ${i + 1} of ${docsToProcess.length}: ${meta.fileName}...`
        );
        const fullRec = await getExamRepoDocument(meta.id);
        if (!fullRec) continue;

        if (fullRec.extractedText && fullRec.extractedText.trim().length >= 120) {
          preparedDocs.push({
            fileName: fullRec.fileName,
            docCategory: fullRec.docCategory,
            mimeType: fullRec.mimeType,
            extractedText: fullRec.extractedText.slice(0, 45000),
          });
        } else if (fullRec.blob && fullRec.blob.size <= binaryBudgetBytes) {
          binaryBudgetBytes -= fullRec.blob.size;
          const b64 = await readBlobAsBase64Async(fullRec.blob);
          preparedDocs.push({
            fileName: fullRec.fileName,
            docCategory: fullRec.docCategory,
            mimeType: fullRec.mimeType || 'application/pdf',
            inlineBase64: b64,
          });
        }
      }

      const liveUnified = buildSubjectUnifiedContext(state, activeSubject);

      setGenStage(
        `Unifying Vault blueprints, recurring hotspots, weak chapters & uploaded papers with Gemini AI...`
      );

      const result = await apiGenerateFinalExamPaper({
        subjectId: activeSubject.id,
        subjectName: activeSubject.name,
        subjectChapters: activeSubject.chapters.map((ch) => ({
          title: ch.title,
          marksWeightage: ch.marksWeightage,
          status: ch.status,
          isHard: Boolean(ch.isHard),
          termOrigin: ch.termOrigin,
          priorityTier: ch.blueprintAnalysis?.priorityTier,
        })),
        targetMarks: resolvedTargetMarks,
        durationMinutes: resolvedDurationMinutes,
        examPreset,
        examTypeLabel: resolvedExamTypeLabel,
        pyqPatternSummary: liveUnified.pyqPatternSummary || undefined,
        vaultHotspotsSummary: liveUnified.vaultHotspotsSummary || undefined,
        vaultBlueprintsSummary: liveUnified.vaultBlueprintsSummary || undefined,
        weakTargetSummary: liveUnified.weakTargetSummary || undefined,
        driveBookLinks:
          effectiveBookLinks.length > 0
            ? effectiveBookLinks.map((b) => ({ label: b.label, url: b.url }))
            : undefined,
        documents: preparedDocs,
        customFocusNotes: customFocusNotes.trim() || undefined,
      });

      if (result.driveFetchNote) {
        setDriveStatusNote(result.driveFetchNote);
      }

      onSaveGeneratedPaper(activeSubject.id, result.paper);
      setSelectedPaperId(result.paper.id);
      setShowAllAnswers(false);
      setRevealedQuestionKeys({});
      setGenError(null);
      scrollToPaper();
      onToast(
        'success',
        `${result.paper.totalMarks}-Mark ${activeSubject.name} DAV Paper Ready`,
        `Saved in "My Saved Exam Papers" at the top & opened below with Answer Key & Download.`
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not generate March Final Exam paper.';
      setGenError(msg);
      onToast('error', 'Paper Generation Failed', msg);
    } finally {
      // Explicitly release temporary binary buffers for 4GB RAM stability
      preparedDocs.length = 0;
      preparedDocs = [];
      setGenerating(false);
      setGenStage('');
    }
  };

  const toggleSingleAnswer = (key: string) => {
    setRevealedQuestionKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handlePrintPaper = () => {
    window.print();
  };

  if (!activeSubject) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-8 text-center">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Add subjects or load the DAV Class VII syllabus first to generate final exam papers.
        </p>
      </div>
    );
  }

  const totalSubjectBytes = subjectDocs.reduce((sum, d) => sum + d.sizeBytes, 0);

  return (
    <div className="space-y-6">
      {/* Header Banner (hidden on print) */}
      <section className="no-print flex flex-col gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0e1422] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            DAV Book Repository &amp; Bihar Zone Exam Paper Generator
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Save Drive textbook links, store PT-1 / Half-Yearly / PT-3 / PT-4 / PYQ papers per subject in IndexedDB, and generate authentic DAV Class VII Bihar Zone ({resolvedTargetMarks}-Mark) papers with Answer Key.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
          <span className="font-semibold text-cyan-600 dark:text-cyan-400">
            {allSavedPapers.length} saved {allSavedPapers.length === 1 ? 'paper' : 'papers'}
          </span>
          <span aria-hidden="true">·</span>
          <span>{subjectDocs.length} local files</span>
          <span aria-hidden="true">·</span>
          <span>{formatDocSize(totalSubjectBytes)}</span>
        </div>
      </section>

      {/* MY SAVED EXAM PAPERS SHELF (Always at the top for 1-click access across all subjects) */}
      <section className="no-print rounded-2xl border border-cyan-500/30 bg-white dark:bg-[#0e1422] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-cyan-500 shrink-0" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              My Saved Exam Papers ({allSavedPapers.length})
            </h2>
          </div>
          {activePaper && (
            <button
              type="button"
              onClick={scrollToPaper}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600/15 border border-cyan-500/35 px-3 py-1.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-600/25 transition-colors"
            >
              <ArrowDown className="h-3.5 w-3.5" />
              Jump to Open Paper
            </button>
          )}
        </div>

        {allSavedPapers.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No exam papers saved yet. Pick a subject below and click{' '}
            <span className="font-semibold text-cyan-600 dark:text-cyan-400">
              Generate {resolvedTargetMarks}-Mark DAV {resolvedExamModeShort} Exam Paper
            </span>{' '}
            — every generated paper will appear right here for 1-click viewing, PDF printing, and offline download.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3">
            {allSavedPapers.map((p) => {
              const isSelected = activePaper?.id === p.id;
              const dateLabel = p.generatedAt
                ? new Date(p.generatedAt).toLocaleString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : '';
              return (
                <div
                  key={p.id}
                  className={`flex flex-col justify-between gap-2.5 rounded-xl border p-3.5 transition-colors ${
                    isSelected
                      ? 'border-cyan-500 bg-cyan-500/10'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#111827]'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                      <span className="font-bold text-cyan-700 dark:text-cyan-400">
                        {p.subjectName} · {p.totalMarks}M
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {dateLabel}
                      </span>
                    </div>
                    <p className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                      {p.title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {p.sections.length} sections ·{' '}
                      {p.sections.reduce((s, sec) => s + (sec.questions?.length || 0), 0)} questions
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSubjectId(p.subjectId);
                        setSelectedPaperId(p.id);
                        scrollToPaper();
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-cyan-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-cyan-500 transition-colors"
                    >
                      <Eye className="h-3 w-3" />
                      View Paper
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadPrintablePaperHtml(p, true)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      title="Download printable offline HTML file with Answer Key"
                    >
                      <Download className="h-3 w-3" />
                      Download
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSubjectId(p.subjectId);
                        setSelectedPaperId(p.id);
                        setTimeout(() => window.print(), 150);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      <Printer className="h-3 w-3" />
                      PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteGeneratedPaper(p.id)}
                      aria-label={`Delete ${p.title}`}
                      className="ml-auto flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/10 hover:text-rose-500 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Subject Selector Tabs (hidden on print) */}
      <div
        className="no-print flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-[#0e1422] p-1.5"
        role="tablist"
        aria-label="Select DAV Subject"
      >
        {state.subjects.map((sub) => {
          const active = sub.id === activeSubject.id;
          const docCount = repoCounts[sub.id]?.count || 0;
          const hasPaper = Boolean(state.generatedFinalPapers?.[sub.id]);
          return (
            <button
              key={sub.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setSelectedSubjectId(sub.id);
                setSelectedPaperId(null);
              }}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-cyan-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800/80'
              }`}
            >
              <span>{sub.name}</span>
              {docCount > 0 && (
                <span
                  className={`font-mono tabular-nums text-[11px] ${
                    active ? 'text-cyan-100' : 'text-cyan-600 dark:text-cyan-400'
                  }`}
                >
                  ({docCount})
                </span>
              )}
              {hasPaper && (
                <CheckCircle2
                  className={`h-3.5 w-3.5 ${
                    active ? 'text-white' : 'text-emerald-500'
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        {/* LEFT COLUMN: Book Link + IndexedDB Paper Repository + Generator Controls */}
        <div className="no-print space-y-5 xl:col-span-5">
          {/* 1. Multi-Book Google Drive Textbook Links Manager */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <BookMarked className="h-4 w-4 text-cyan-500 shrink-0" />
                <h2 className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                  {activeSubject.name} — Google Drive Textbook Links
                </h2>
              </div>
              <span className="shrink-0 text-[11px] font-mono tabular-nums text-slate-400">
                {bookLinkDrafts.filter((b) => b.url.trim()).length} linked · localStorage
              </span>
            </div>

            <form onSubmit={handleSaveDriveLinks} className="space-y-2.5">
              <div className="space-y-2.5">
                {bookLinkDrafts.map((book, idx) => {
                  const safeHref = getSafeExternalHref(book.url);
                  return (
                    <div
                      key={book.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-2.5 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <span className="shrink-0 text-[11px] font-mono font-semibold text-cyan-600 dark:text-cyan-400">
                          Book {idx + 1}
                        </span>
                        <input
                          type="text"
                          value={book.label}
                          onChange={(e) =>
                            handleUpdateBookRow(book.id, 'label', e.target.value)
                          }
                          placeholder={getDefaultBookLabel(activeSubject.name, idx)}
                          aria-label={`Book ${idx + 1} label`}
                          className="min-w-0 flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none"
                        />
                        {safeHref && (
                          <a
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={`Open ${book.label || `Book ${idx + 1}`}`}
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveBookRow(book.id)}
                          title="Delete this book link"
                          aria-label={`Delete ${book.label || `Book ${idx + 1}`} link`}
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/10 hover:text-rose-500 transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="relative">
                        <Link2 className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="url"
                          value={book.url}
                          onChange={(e) =>
                            handleUpdateBookRow(book.id, 'url', e.target.value)
                          }
                          placeholder="https://drive.google.com/file/d/.../view"
                          aria-label={`Book ${idx + 1} Google Drive URL`}
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={handleAddBookLinkRow}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20 transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Book Link
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-cyan-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-cyan-500 transition-colors"
                >
                  <Save className="h-3.5 w-3.5" />
                  Save Book Links
                </button>
              </div>
            </form>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Add multiple textbooks per subject (e.g., Literature / Reader + Practice / Grammar, or Gyan Sagar + Abhyas Sagar). All linked Drive PDFs are analyzed together during paper &amp; mock generation, with local uploads below as a reliable fallback.
            </p>

            {driveStatusNote && (
              <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/8 px-3 py-2 text-xs text-cyan-800 dark:text-cyan-300">
                {driveStatusNote}
              </div>
            )}
          </section>

          {/* 2. Local Paper & Book Uploader (IndexedDB) */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FolderOpen className="h-4 w-4 text-indigo-500 dark:text-cyan-400 shrink-0" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Local Books &amp; Previous Papers ({activeSubject.name})
                </h2>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-slate-400">
                IndexedDB · {subjectDocs.length} stored
              </span>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Document Category (Mapped to {activeSubject.name})
              </label>
              <select
                value={docCategory}
                onChange={(e) => setDocCategory(e.target.value as ExamPaperDocCategory)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-cyan-500 focus:outline-none"
              >
                {DOC_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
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
                if (e.dataTransfer.files?.length) {
                  void handleUploadFiles(e.dataTransfer.files);
                }
              }}
              className={`rounded-xl border border-dashed p-4 text-center transition-colors ${
                isDragging
                  ? 'border-cyan-500 bg-cyan-500/10'
                  : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,application/pdf,image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void handleUploadFiles(e.target.files);
                  }
                  e.target.value = '';
                }}
              />

              {uploadingFile ? (
                <div className="space-y-2 py-2">
                  <Loader2 className="mx-auto h-6 w-6 animate-spin text-cyan-500" />
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                    {uploadStage || 'Processing file...'}
                  </p>
                  <div className="mx-auto h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className="h-full bg-cyan-500 transition-all duration-200"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <FileUp className="mx-auto h-6 w-6 text-cyan-500" />
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                    Upload Chapter/Book PDF or Previous Year Paper (PDF / Image)
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Supports PT-1, Half-Yearly, PT-3/PT-4, Annual PYQs &amp; DAV Textbooks
                  </p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors"
                  >
                    <FileUp className="h-3.5 w-3.5" />
                    Choose PDF or Image Files
                  </button>
                </div>
              )}
            </div>

            {/* Stored Documents List */}
            {loadingDocs ? (
              <div className="flex items-center gap-2 py-2 text-xs text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Loading stored documents...</span>
              </div>
            ) : subjectDocs.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No files uploaded for {activeSubject.name} yet. You can still generate a {resolvedTargetMarks}-mark DAV Bihar Zone paper using your syllabus &amp; analyzed Paper Vault blueprints, or upload papers above for higher accuracy.
              </p>
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-slate-800 max-h-60 overflow-y-auto">
                {subjectDocs.map((doc) => {
                  const isImg = doc.mimeType.startsWith('image/');
                  return (
                    <li
                      key={doc.id}
                      className="flex items-center justify-between gap-3 py-2.5"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        {isImg ? (
                          <FileImage className="mt-0.5 h-4 w-4 shrink-0 text-cyan-500" />
                        ) : (
                          <FileText className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500 dark:text-cyan-400" />
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                            {doc.fileName}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                            {getCategoryLabel(doc.docCategory)} · {formatDocSize(doc.sizeBytes)}
                            {doc.hasExtractedText
                              ? ` · Text indexed (${doc.pageCount || 1}p)`
                              : ' · Vision ready'}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteDoc(doc)}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/10 hover:text-rose-500 transition-colors"
                        aria-label={`Delete ${doc.fileName}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* 3. Generate Authentic DAV Exam Paper Card */}
          <section className="rounded-2xl border border-cyan-500/35 bg-white dark:bg-[#0e1422] p-5 space-y-3.5">
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Generate {resolvedTargetMarks}-Mark DAV {resolvedExamModeShort} Exam Paper
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Automatically follows DAV Class VII Bihar Zone Paper Vault blueprints &amp; hotspots, uploaded books/papers, and your live weak/hard/backlog chapters for {activeSubject.name}.
              </p>
              {unifiedContext && (
                <p className="pt-1 text-[11px] font-mono tabular-nums text-cyan-700 dark:text-cyan-400">
                  Live Sync · {unifiedContext.vaultPatternLabel} · {unifiedContext.vaultHotspotCount} Vault hotspots ·{' '}
                  {unifiedContext.weakTargetCount} Weak/Hard targets ·{' '}
                  {bookLinkDrafts.filter((b) => b.url.trim()).length} Drive books · {subjectDocs.length} Repo files
                </p>
              )}
            </div>

            {/* DAV Exam Pattern & Marks Selector */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
              <div className={examPreset === 'custom' ? 'sm:col-span-8' : 'sm:col-span-12'}>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Exam Pattern &amp; Marks (Bihar Zone Standard)
                </label>
                <select
                  value={examPreset}
                  onChange={(e) =>
                    setExamPreset(
                      e.target.value as 'vault-blueprint' | 'annual-70' | 'pt4-40' | 'custom'
                    )
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:border-cyan-500 focus:outline-none"
                >
                  <option value="vault-blueprint">
                    {vaultBlueprintMarks === 70
                      ? '70 Marks — DAV Annual (Bihar Zone Vault · 2.5–3 Hrs)'
                      : `${vaultBlueprintMarks} Marks — ${activeSubject.name} Vault Blueprint (${formatDurationLabel(vaultBlueprintMarks >= 65 ? 180 : 120)})`}
                  </option>
                  {vaultBlueprintMarks !== 70 && (
                    <option value="annual-70">
                      70 Marks — DAV Annual Theory Standard (2.5–3 Hrs)
                    </option>
                  )}
                  <option value="pt4-40">40 Marks — PT-4 Unit Exam (1.5 Hrs)</option>
                  <option value="custom">Custom Marks (15–100 Marks)</option>
                </select>
              </div>
              {examPreset === 'custom' && (
                <div className="sm:col-span-4">
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Total Marks
                  </label>
                  <input
                    type="number"
                    min={15}
                    max={100}
                    step={5}
                    value={customMarks}
                    onChange={(e) => setCustomMarks(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono tabular-nums text-xs font-bold text-slate-900 dark:text-slate-100 focus:border-cyan-500 focus:outline-none"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Optional Focus Instructions (e.g., extra numericals or Term-2 weightage)
              </label>
              <input
                type="text"
                value={customFocusNotes}
                onChange={(e) => setCustomFocusNotes(e.target.value)}
                placeholder={`Authentic ${resolvedTargetMarks}-mark DAV Class VII Bihar Zone pattern (${formatDurationLabel(resolvedDurationMinutes)})`}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <button
              type="button"
              disabled={generating || uploadingFile}
              onClick={() => void handleGeneratePaper()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-600 px-4 py-3 text-sm font-bold text-white hover:bg-cyan-500 disabled:opacity-60 transition-colors"
            >
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Generating {resolvedTargetMarks}-Mark DAV Paper...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>
                    Generate {resolvedTargetMarks}-Mark DAV {resolvedExamModeShort} Exam Paper
                  </span>
                </>
              )}
            </button>

            {generating && genStage && (
              <p className="text-center text-xs font-medium text-cyan-700 dark:text-cyan-300">
                {genStage}
              </p>
            )}

            {genError && !generating && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 space-y-2">
                <div className="flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-bold">Paper Generation Hit an Error</p>
                    <p className="leading-relaxed">{genError}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleGeneratePaper()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 transition-colors"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Try Generating Again
                </button>
              </div>
            )}

            {activePaper && !generating && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5">
                <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                  {activePaper.subjectName} {activePaper.totalMarks}M DAV paper ready below!
                </span>
                <button
                  type="button"
                  onClick={scrollToPaper}
                  className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-300 hover:underline"
                >
                  View Paper
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </section>
        </div>

        {/* RIGHT COLUMN: Generated Blueprint-Aligned DAV Question Paper Preview & Print Surface */}
        <div ref={paperPreviewRef} className="xl:col-span-7 space-y-4 scroll-mt-20">
          {!activePaper ? (
            <div className="no-print flex min-h-[420px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 bg-white dark:bg-[#0e1422]/70 p-8 text-center">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-500/30 bg-cyan-500/10 text-cyan-500">
                <FileText className="h-6 w-6" />
              </div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                No DAV Exam Paper Generated for {activeSubject.name} Yet
              </h3>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Upload your {activeSubject.name} PT-1, Half-Yearly, PT-3/PT-4 papers or DAV textbook PDF on the left (or paste Google Drive links), then click{' '}
                <span className="font-semibold text-cyan-600 dark:text-cyan-400">
                  Generate {resolvedTargetMarks}-Mark DAV {resolvedExamModeShort} Exam Paper
                </span>{' '}
                to build a complete {resolvedTargetMarks}-mark Bihar Zone printable paper with Answer Key.
              </p>
            </div>
          ) : (
            <>
              {/* Paper Action Toolbar (hidden on print) */}
              <div className="no-print flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] px-4 py-3">
                <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  <span>{activePaper.totalMarks} Marks</span>
                  <span aria-hidden="true"> · </span>
                  <span>{activePaper.durationMinutes} Mins</span>
                  <span aria-hidden="true"> · </span>
                  <span>{activePaper.sections.length} Sections</span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAllAnswers((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      showAllAnswers
                        ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {showAllAnswers ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                    {showAllAnswers ? 'Hide Answer Key' : 'Show Answer Key'}
                  </button>

                  <button
                    type="button"
                    onClick={() => downloadPrintablePaperHtml(activePaper, showAllAnswers)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
                    Download File
                  </button>

                  <button
                    type="button"
                    onClick={handlePrintPaper}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors whitespace-nowrap"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Print / Save PDF
                  </button>

                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => void handleGeneratePaper()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20 disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${generating ? 'animate-spin' : ''}`} />
                    Regenerate
                  </button>
                </div>
              </div>

              {/* Pattern & Chapter Weightage Breakdown (Collapsible, hidden on print) */}
              <section className="no-print rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowWeightageBreakdown((prev) => !prev)}
                  className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors"
                >
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      DAV Pattern Analysis &amp; Chapter Weightage Breakdown
                    </h3>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {activePaper.patternAnalysisSummary}
                    </p>
                  </div>
                  {showWeightageBreakdown ? (
                    <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                  )}
                </button>

                {showWeightageBreakdown && (
                  <div className="border-t border-slate-200 dark:border-slate-800 px-5 py-4 space-y-3">
                    {activePaper.sourceDocNames.length > 0 && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          Sources Analyzed:{' '}
                        </span>
                        {activePaper.sourceDocNames.join(' · ')}
                      </p>
                    )}

                    {activePaper.chapterWeightageBreakdown.length > 0 && (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                              <th className="pb-2 pr-3 font-semibold">Chapter</th>
                              <th className="pb-2 px-3 font-semibold text-right">Marks</th>
                              <th className="pb-2 pl-3 font-semibold">Pattern Rationale</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                            {activePaper.chapterWeightageBreakdown.map((row, idx) => (
                              <tr key={`${row.chapter}-${idx}`}>
                                <td className="py-2 pr-3 font-medium text-slate-800 dark:text-slate-200">
                                  {row.chapter}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-cyan-700 dark:text-cyan-400">
                                  {row.marks}M
                                </td>
                                <td className="py-2 pl-3 text-slate-500 dark:text-slate-400">
                                  {row.rationale}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* PRINTABLE BLUEPRINT-ALIGNED DAV QUESTION PAPER SHEET */}
              <article
                id="dav-printable-exam-paper"
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0e1422] p-6 sm:p-8 space-y-6 print:border-0 print:bg-white print:p-0 print:text-black"
              >
                {/* Formal Exam Masthead */}
                <header className="border-b-2 border-slate-900 dark:border-slate-700 pb-4 text-center space-y-1.5 print:border-black">
                  <p className="text-xs font-semibold tracking-wider text-slate-600 dark:text-cyan-400 print:text-black">
                    D.A.V. PUBLIC SCHOOLS (BIHAR ZONE) · CLASS VII
                  </p>
                  <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white print:text-black">
                    {activePaper.title}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 print:text-black">
                    {activePaper.examSession}
                  </p>
                  <div className="flex items-center justify-between pt-2 text-xs font-bold font-mono tabular-nums text-slate-800 dark:text-slate-200 print:text-black">
                    <span>Time Allowed: {formatDurationLabel(activePaper.durationMinutes)}</span>
                    <span>Subject: {activePaper.subjectName}</span>
                    <span>Maximum Marks: {activePaper.totalMarks}</span>
                  </div>
                </header>

                {/* General Instructions */}
                {activePaper.generalInstructions.length > 0 && (
                  <div className="space-y-1.5 border-b border-slate-200 dark:border-slate-800 pb-4 print:border-slate-300">
                    <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 print:text-black">
                      General Instructions:
                    </h3>
                    <ol className="list-decimal pl-5 space-y-1 text-xs text-slate-700 dark:text-slate-300 print:text-black">
                      {activePaper.generalInstructions.map((inst, i) => (
                        <li key={i}>{inst}</li>
                      ))}
                    </ol>
                  </div>
                )}

                {/* Sections & Questions */}
                <div className="space-y-7">
                  {activePaper.sections.map((section, sIdx) => (
                    <section key={`${section.sectionCode}-${sIdx}`} className="space-y-4">
                      <div className="border-b border-slate-200 dark:border-slate-800 pb-2 print:border-slate-400">
                        <div className="flex items-baseline justify-between gap-2">
                          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-cyan-300 print:text-black">
                            {section.sectionCode} — {section.title}
                          </h3>
                          <span className="font-mono tabular-nums text-xs font-bold text-slate-700 dark:text-slate-300 print:text-black">
                            ({section.totalMarks} Marks)
                          </span>
                        </div>
                        {section.instructions && (
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 print:text-slate-700">
                            {section.instructions}
                          </p>
                        )}
                      </div>

                      <div className="space-y-4">
                        {section.questions.map((q, qIdx) => {
                          const qKey = `${sIdx}-${q.qNo}-${qIdx}`;
                          const answerVisible = showAllAnswers || Boolean(revealedQuestionKeys[qKey]);
                          return (
                            <div
                              key={qKey}
                              className="space-y-2 break-inside-avoid border-b border-slate-100 dark:border-slate-800/60 pb-4 last:border-b-0 print:border-slate-200"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0 flex-1 space-y-1.5">
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 no-print">
                                    <span>{q.questionType}</span>
                                    <span aria-hidden="true">·</span>
                                    <span>{q.chapterRef}</span>
                                  </div>

                                  {q.passage && q.passage.trim() && (
                                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3 text-xs leading-relaxed text-slate-700 dark:text-slate-300 print:border-slate-300 print:bg-slate-50 print:text-black">
                                      {q.passage}
                                    </div>
                                  )}

                                  <p className="text-sm leading-relaxed text-slate-900 dark:text-slate-100 whitespace-pre-wrap print:text-black">
                                    <span className="font-bold mr-1.5">{q.qNo}.</span>
                                    {q.questionText}
                                  </p>

                                  {q.options && q.options.length > 0 && (
                                    <div className="grid grid-cols-1 gap-1.5 pl-5 pt-1 sm:grid-cols-2">
                                      {q.options.map((opt, oIdx) => (
                                        <p
                                          key={oIdx}
                                          className="text-xs text-slate-700 dark:text-slate-300 print:text-black"
                                        >
                                          {opt}
                                        </p>
                                      ))}
                                    </div>
                                  )}

                                  {q.internalChoiceText && q.internalChoiceText.trim() && (
                                    <div className="pl-5 pt-1.5 space-y-1">
                                      <p className="text-xs font-bold text-slate-500 dark:text-slate-400 print:text-black">
                                        OR
                                      </p>
                                      <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap print:text-black">
                                        {q.internalChoiceText}
                                      </p>
                                    </div>
                                  )}
                                </div>

                                <span className="shrink-0 font-mono tabular-nums text-xs font-bold text-slate-700 dark:text-cyan-400 print:text-black">
                                  [{q.marks}]
                                </span>
                              </div>

                              {/* Per-question Answer Key toggle */}
                              <div className="pl-5 pt-1">
                                <button
                                  type="button"
                                  onClick={() => toggleSingleAnswer(qKey)}
                                  className="no-print inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                                >
                                  {answerVisible ? (
                                    <ChevronUp className="h-3 w-3" />
                                  ) : (
                                    <ChevronDown className="h-3 w-3" />
                                  )}
                                  {answerVisible ? 'Hide Answer Key' : 'View Answer Key'}
                                </button>

                                {answerVisible && (
                                  <div className="mt-2 rounded-xl border border-emerald-500/30 bg-emerald-500/8 p-3 text-xs space-y-1 print:border-slate-400 print:bg-slate-50 print:text-black">
                                    <p className="font-semibold text-emerald-800 dark:text-emerald-300 print:text-black">
                                      Answer Key:
                                    </p>
                                    <p className="text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed print:text-black">
                                      {q.answerKey}
                                    </p>
                                    {q.markingSteps && q.markingSteps.trim() && (
                                      <p className="pt-1 text-[11px] text-slate-600 dark:text-slate-400 print:text-slate-700">
                                        <span className="font-semibold">Step Marking: </span>
                                        {q.markingSteps}
                                      </p>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </div>
              </article>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
