import React from 'react';
import { Check } from 'lucide-react';

interface ChapterCheckboxProps {
  checked: boolean;
  chapterTitle: string;
  onToggle: () => void;
}

export const ChapterCheckbox: React.FC<ChapterCheckboxProps> = ({
  checked,
  chapterTitle,
  onToggle,
}) => {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={
        checked
          ? `Mark "${chapterTitle}" as pending`
          : `Mark "${chapterTitle}" as completed`
      }
      title={checked ? 'Completed — click to mark pending' : 'Tick to mark chapter completed'}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className="group/cb flex h-10 w-10 shrink-0 items-center justify-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 transition-transform active:scale-95"
    >
      <span
        className={`flex h-5 w-5 items-center justify-center rounded-md border transition-colors duration-150 ${
          checked
            ? 'border-emerald-600 bg-emerald-600 text-white'
            : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-transparent group-hover/cb:border-indigo-500 dark:group-hover/cb:border-indigo-400'
        }`}
      >
        <Check className="h-3.5 w-3.5 stroke-[3]" />
      </span>
    </button>
  );
};
