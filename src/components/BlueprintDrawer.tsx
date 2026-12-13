import React, { useState } from 'react';
import { Plus, Trash2, X, Check } from 'lucide-react';
import type { BlueprintSection, ExamBlueprint, QuestionFormat } from '../types';

interface BlueprintDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  blueprint: ExamBlueprint;
  onSave: (updated: ExamBlueprint) => void;
}

const QUESTION_TYPES: QuestionFormat[] = [
  'MCQ',
  'Assertion-Reason',
  'Case-Study',
  'Fill-in-the-Blank',
  'Short Answer',
  'Long Answer',
];

export const BlueprintDrawer: React.FC<BlueprintDrawerProps> = ({
  isOpen,
  onClose,
  blueprint,
  onSave,
}) => {
  const [examName, setExamName] = useState(blueprint.examName);
  const [durationMinutes, setDurationMinutes] = useState(blueprint.durationMinutes);
  const [sections, setSections] = useState<BlueprintSection[]>(blueprint.sections);

  if (!isOpen) return null;

  const computedTotalMarks = sections.reduce(
    (sum, s) => sum + (Number(s.count) || 0) * (Number(s.marksPerQuestion) || 0),
    0
  );
  const computedTotalQuestions = sections.reduce((sum, s) => sum + (Number(s.count) || 0), 0);

  const updateSection = (id: string, patch: Partial<BlueprintSection>) => {
    setSections((prev) => prev.map((sec) => (sec.id === id ? { ...sec, ...patch } : sec)));
  };

  const addSection = () => {
    const nextLetter = String.fromCharCode(65 + (sections.length % 26));
    setSections((prev) => [
      ...prev,
      {
        id: `sec-${Date.now()}`,
        name: `Section ${nextLetter} — Custom Section`,
        questionType: 'Short Answer',
        count: 4,
        marksPerQuestion: 2,
        description: 'Competency or structured questions.',
      },
    ]);
  };

  const removeSection = (id: string) => {
    setSections((prev) => prev.filter((sec) => sec.id !== id));
  };

  const handleSave = () => {
    onSave({
      examName: examName.trim() || 'Active Exam Blueprint',
      totalMarks: computedTotalMarks,
      durationMinutes: Math.max(15, Number(durationMinutes) || 180),
      sections,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="blueprint-drawer-title"
    >
      <div className="flex h-full w-full max-w-xl flex-col border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4">
          <div>
            <h2 id="blueprint-drawer-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Active Exam Blueprint
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              AI DPPs and Sunday Mock Tests strictly enforce these section rules.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            aria-label="Close blueprint editor"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Blueprint Name
              </label>
              <input
                type="text"
                value={examName}
                onChange={(e) => setExamName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Duration (min)
              </label>
              <input
                type="number"
                min={15}
                max={360}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between border-y border-slate-200 dark:border-slate-800 py-3 text-xs text-slate-600 dark:text-slate-400">
            <span className="font-mono tabular-nums">
              {sections.length} Sections · {computedTotalQuestions} Questions
            </span>
            <span className="font-mono tabular-nums text-sm font-bold text-indigo-600 dark:text-indigo-400">
              Total: {computedTotalMarks} Marks
            </span>
          </div>

          <div className="space-y-4">
            {sections.map((sec) => (
              <div
                key={sec.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <input
                    type="text"
                    value={sec.name}
                    onChange={(e) => updateSection(sec.id, { name: e.target.value })}
                    className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => removeSection(sec.id)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/10 hover:text-rose-500 transition-colors"
                    aria-label="Delete section"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs text-slate-500 dark:text-slate-400">
                      Question Format
                    </label>
                    <select
                      value={sec.questionType}
                      onChange={(e) => updateSection(sec.id, { questionType: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                    >
                      {QUESTION_TYPES.map((qt) => (
                        <option key={qt} value={qt}>
                          {qt}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-500 dark:text-slate-400">
                      Question Count
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={sec.count}
                      onChange={(e) => updateSection(sec.id, { count: Math.max(1, Number(e.target.value)) })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-500 dark:text-slate-400">
                      Marks / Question
                    </label>
                    <input
                      type="number"
                      min={0.5}
                      step={0.5}
                      max={20}
                      value={sec.marksPerQuestion}
                      onChange={(e) =>
                        updateSection(sec.id, { marksPerQuestion: Math.max(0.5, Number(e.target.value)) })
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>

                <input
                  type="text"
                  value={sec.description}
                  onChange={(e) => updateSection(sec.id, { description: e.target.value })}
                  placeholder="Section rule notes..."
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            ))}

            <button
              type="button"
              onClick={addSection}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 py-3 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/5 transition-colors"
            >
              <Plus className="h-4 w-4" />
              Add Blueprint Section
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 border-t border-slate-200 dark:border-slate-800 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors"
          >
            <Check className="h-4 w-4" />
            Save Blueprint Rules
          </button>
        </div>
      </div>
    </div>
  );
};
