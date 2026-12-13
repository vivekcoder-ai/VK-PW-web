import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  RotateCcw,
  Sparkles,
  X,
  XCircle,
  AlertCircle,
} from 'lucide-react';
import type {
  AssessmentQuestion,
  Chapter,
  ExamBlueprint,
  GradeAssessmentResponse,
  PyqChapterHotspot,
  PyqSubjectPattern,
  Subject,
} from '../types';
import { apiGenerateDpp, apiGradeAssessment } from '../utils/api';
import { formatQuestionSplitShort } from '../utils/blueprintEngine';

interface DppModalProps {
  subject: Subject;
  chapter: Chapter;
  blueprint: ExamBlueprint;
  pyqSubjectPattern?: PyqSubjectPattern | null;
  pyqChapterHotspot?: PyqChapterHotspot | null;
  onClose: () => void;
  onSaveDppOutcome: (
    subjectId: string,
    chapterId: string,
    score: number,
    maxScore: number,
    percentage: number,
    weakConcepts: Array<{ subjectName: string; chapterTitle: string; concept: string; reason: string }>
  ) => void;
  onToast: (type: 'success' | 'error' | 'info' | 'warning', title: string, detail?: string) => void;
}

export const DppModal: React.FC<DppModalProps> = ({
  subject,
  chapter,
  blueprint,
  pyqSubjectPattern,
  pyqChapterHotspot,
  onClose,
  onSaveDppOutcome,
  onToast,
}) => {
  const [loading, setLoading] = useState(true);
  const [grading, setGrading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dppTitle, setDppTitle] = useState('');
  const [questions, setQuestions] = useState<AssessmentQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [graded, setGraded] = useState<GradeAssessmentResponse | null>(null);

  const generateNewDpp = async () => {
    setLoading(true);
    setError(null);
    setGraded(null);
    setAnswers({});
    try {
      const res = await apiGenerateDpp({
        subjectName: subject.name,
        chapterTitle: chapter.title,
        marksWeightage: chapter.marksWeightage,
        notes: chapter.notes,
        blueprint,
        pyqSubjectPattern: pyqSubjectPattern || null,
        pyqChapterHotspot: pyqChapterHotspot || null,
        chapterBlueprintAnalysis: chapter.blueprintAnalysis || null,
      });
      setDppTitle(res.title || `${chapter.title} — Blueprint DPP`);
      setQuestions(res.questions || []);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate AI DPP.';
      setError(msg);
      onToast('error', 'DPP Generation Failed', msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void generateNewDpp();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapter.id]);

  const handleSubmitDpp = async () => {
    if (questions.length === 0) return;
    setGrading(true);
    try {
      const res = await apiGradeAssessment({
        assessmentType: 'DPP',
        title: dppTitle,
        defaultSubject: subject.name,
        defaultChapter: chapter.title,
        questions,
        userAnswers: answers,
      });
      setGraded(res);
      onSaveDppOutcome(
        subject.id,
        chapter.id,
        res.scoredMarks,
        res.totalMarks,
        Math.round(res.percentage),
        res.weakConcepts || []
      );
      onToast(
        'success',
        `DPP Graded: ${res.scoredMarks}/${res.totalMarks} (${Math.round(res.percentage)}%)`,
        res.weakConcepts?.length
          ? `${res.weakConcepts.length} weak concept(s) added to your Dashboard Revision Queue.`
          : 'Great accuracy! Zero weak concepts flagged.'
      );
    } catch (err) {
      onToast(
        'error',
        'Auto-Grading Failed',
        err instanceof Error ? err.message : 'Unable to grade DPP.'
      );
    } finally {
      setGrading(false);
    }
  };

  const answeredCount = questions.filter((q) => (answers[q.id] || '').trim().length > 0).length;
  const totalMarks = questions.reduce((sum, q) => sum + (Number(q.marks) || 1), 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-2xl">
        {/* Header */}
        <header className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-6 py-4">
          <div className="min-w-0">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {subject.name} · Blueprint-Aligned 10-Question AI DPP
              {chapter.blueprintAnalysis
                ? ` · ${chapter.blueprintAnalysis.blueprintMarks}M (${formatQuestionSplitShort(chapter.blueprintAnalysis.questionSplit)})`
                : ''}
              {pyqChapterHotspot
                ? ` · DAV PYQ Hotspot (${pyqChapterHotspot.totalPyqMarksSeen}M)`
                : pyqSubjectPattern
                  ? ` · DAV ${pyqSubjectPattern.fullMarks}M Pattern`
                  : ''}
            </p>
            <h2 className="truncate text-lg font-bold text-slate-900 dark:text-slate-50">
              {dppTitle || `${chapter.title} — Daily Practice Problems`}
            </h2>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {!loading && questions.length > 0 && !graded && (
              <span className="hidden sm:inline font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                {answeredCount}/{questions.length} Answered · {totalMarks} Marks
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              aria-label="Close DPP modal"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </header>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="flex h-full flex-col items-center justify-center space-y-4 py-16 text-center">
              <Loader2 className="h-9 w-9 animate-spin text-indigo-500" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Crafting 10 DAV PYQ-Calibrated Questions with Gemini AI...
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {chapter.blueprintAnalysis
                    ? `Enforcing ${chapter.blueprintAnalysis.blueprintMarks}M chapter blueprint (${formatQuestionSplitShort(chapter.blueprintAnalysis.questionSplit)})${
                        pyqChapterHotspot
                          ? ` + ${pyqChapterHotspot.frequentlyAskedConcepts.length} recurring DAV PYQ concepts.`
                          : '.'
                      }`
                    : pyqChapterHotspot
                      ? `Drilling ${pyqChapterHotspot.frequentlyAskedConcepts.length} recurring DAV concepts (${pyqChapterHotspot.questionFormatsSeen.join(', ')}) at exact Class 7 difficulty.`
                      : `Aligning MCQs, Assertion-Reason, Case-Study, and Short/Long answers to ${blueprint.examName}.`}
                </p>
              </div>
            </div>
          ) : error ? (
            <div className="mx-auto max-w-md py-16 text-center space-y-4">
              <AlertCircle className="mx-auto h-9 w-9 text-rose-500" />
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Could not generate DPP
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{error}</p>
              <button
                type="button"
                onClick={() => void generateNewDpp()}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                <RotateCcw className="h-4 w-4" />
                Retry Generation
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Scorecard Banner when graded */}
              {graded && (
                <section className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                        Gemini Auto-Grader Scorecard
                      </p>
                      <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                        {graded.scoredMarks} / {graded.totalMarks}{' '}
                        <span className="text-base font-semibold text-cyan-600 dark:text-cyan-400">
                          ({Math.round(graded.percentage)}%)
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void generateNewDpp()}
                      className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Generate Fresh 10-Q DPP
                    </button>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    {graded.overallFeedback}
                  </p>
                  {graded.weakConcepts?.length > 0 && (
                    <div className="pt-1 text-xs text-amber-700 dark:text-amber-300">
                      Added to Revision Queue:{' '}
                      {graded.weakConcepts.map((wc) => wc.concept).join(' · ')}
                    </div>
                  )}
                </section>
              )}

              {/* Questions List */}
              {questions.map((q, index) => {
                const isObjective = Array.isArray(q.options) && q.options.length > 0;
                const gradedItem = graded?.results?.find((r) => r.questionId === q.id);

                return (
                  <article
                    key={q.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-5 space-y-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                          Q{index + 1}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          {q.questionType}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{q.sectionName}</span>
                      </div>
                      <span className="font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-300">
                        {gradedItem
                          ? `${gradedItem.marksAwarded} / ${gradedItem.maxMarks} Marks`
                          : `${q.marks} ${q.marks === 1 ? 'Mark' : 'Marks'}`}
                      </span>
                    </div>

                    {q.passage && q.passage.trim().length > 0 && (
                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 p-3.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                        <p className="mb-1 font-semibold text-slate-900 dark:text-slate-100">
                          Case Study / Passage
                        </p>
                        <p className="whitespace-pre-wrap">{q.passage}</p>
                      </div>
                    )}

                    <p className="whitespace-pre-wrap text-sm font-medium leading-relaxed text-slate-900 dark:text-slate-100">
                      {q.question}
                    </p>

                    {isObjective ? (
                      <div className="space-y-2">
                        {q.options.map((opt, optIdx) => {
                          const selected = answers[q.id] === opt;
                          return (
                            <label
                              key={optIdx}
                              className={`flex items-start gap-3 rounded-lg border px-3.5 py-2.5 text-xs cursor-pointer transition-colors ${
                                selected
                                  ? 'border-indigo-500 bg-indigo-500/10 text-slate-900 dark:text-white font-medium'
                                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                              }`}
                            >
                              <input
                                type="radio"
                                name={`dpp-${q.id}`}
                                checked={selected}
                                disabled={Boolean(graded)}
                                onChange={() =>
                                  setAnswers((prev) => ({ ...prev, [q.id]: opt }))
                                }
                                className="mt-0.5 accent-indigo-600"
                              />
                              <span>{opt}</span>
                            </label>
                          );
                        })}
                      </div>
                    ) : (
                      <textarea
                        rows={q.questionType.toLowerCase().includes('long') ? 5 : 3}
                        disabled={Boolean(graded)}
                        value={answers[q.id] || ''}
                        onChange={(e) =>
                          setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        placeholder="Type your step-by-step answer here..."
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none disabled:opacity-80"
                      />
                    )}

                    {/* Grading Explanation */}
                    {gradedItem && (
                      <div
                        className={`rounded-lg border p-3.5 text-xs space-y-1.5 ${
                          gradedItem.status === 'Correct'
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200'
                            : gradedItem.status === 'Partial'
                              ? 'border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200'
                              : 'border-rose-500/30 bg-rose-500/10 text-rose-900 dark:text-rose-200'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-bold">
                          {gradedItem.status === 'Correct' ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                          ) : (
                            <XCircle className="h-4 w-4 text-rose-500" />
                          )}
                          <span>
                            {gradedItem.status} ({gradedItem.marksAwarded}/{gradedItem.maxMarks}M)
                          </span>
                        </div>
                        <p>
                          <span className="font-semibold">Model Answer: </span>
                          {gradedItem.correctAnswer}
                        </p>
                        <p className="leading-relaxed">
                          <span className="font-semibold">Marking Scheme Explanation: </span>
                          {gradedItem.explanation}
                        </p>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        {!loading && !error && questions.length > 0 && (
          <footer className="flex items-center justify-between gap-4 border-t border-slate-200 dark:border-slate-800 px-6 py-4">
            <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {graded
                ? `Final Score: ${graded.scoredMarks}/${graded.totalMarks} (${Math.round(graded.percentage)}%)`
                : `${answeredCount} of ${questions.length} attempted`}
            </p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Close
              </button>
              {!graded && (
                <button
                  type="button"
                  disabled={grading}
                  onClick={() => void handleSubmitDpp()}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60 transition-colors"
                >
                  {grading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Grading with Gemini...
                    </>
                  ) : (
                    <>
                      <ClipboardCheck className="h-4 w-4" />
                      Submit & Auto-Grade DPP
                    </>
                  )}
                </button>
              )}
            </div>
          </footer>
        )}
      </div>
    </div>
  );
};
