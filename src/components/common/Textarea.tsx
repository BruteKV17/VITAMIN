import * as React from 'react';
import { cn } from '@/utils/cn';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  helperText?: string;
  rows?: number;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, label, error, helperText, rows = 4, id, ...props }, ref) => {
    const generatedId = React.useId();
    const textareaId = id || generatedId;

    return (
      <div className="w-full">
        {label && (
          <label htmlFor={textareaId} className="label-base">
            {label}
          </label>
        )}
        <textarea
          ref={ref}
          id={textareaId}
          rows={rows}
          aria-invalid={error ? 'true' : undefined}
          className={cn(
            'block w-full rounded-control border bg-paper-white px-4 py-3 text-[15px] leading-relaxed text-ink-black placeholder:text-ink-black-3/65 transition-colors duration-150 focus:outline-none resize-y',
            error
              ? 'border-error focus:border-error focus:ring-2 focus:ring-error/20'
              : 'border-border hover:border-border-strong focus:border-ink-black-4 focus:ring-2 focus:ring-highlighter-yellow/80',
            'disabled:opacity-60 disabled:bg-paper-white-5 disabled:cursor-not-allowed',
            className,
          )}
          {...props}
        />
        {error && <p className="mt-1.5 text-[13px] text-error">{error}</p>}
        {helperText && !error && <p className="mt-1.5 text-[13px] text-ink-black-3">{helperText}</p>}
      </div>
    );
  },
);

Textarea.displayName = 'Textarea';
