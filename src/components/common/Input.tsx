import * as React from 'react';
import { cn } from '@/utils/cn';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, helperText, leftIcon, rightIcon, id, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id || generatedId;

    return (
      <div className="w-full">
        {label && (
          <label htmlFor={inputId} className="label-base">
            {label}
          </label>
        )}
        <div className="relative flex items-center">
          {leftIcon && (
            <div className="absolute left-3.5 text-ink-black-3 pointer-events-none flex items-center">
              {leftIcon}
            </div>
          )}
          <input
            ref={ref}
            id={inputId}
            aria-invalid={error ? 'true' : undefined}
            className={cn(
              'block w-full h-11 rounded-control border bg-paper-white px-4 text-[15px] text-ink-black placeholder:text-ink-black-3/65 transition-colors duration-150 focus:outline-none',
              error
                ? 'border-error focus:border-error focus:ring-2 focus:ring-error/20'
                : 'border-border hover:border-border-strong focus:border-ink-black-4 focus:ring-2 focus:ring-highlighter-yellow/80',
              leftIcon && 'pl-10',
              rightIcon && 'pr-10',
              'disabled:opacity-60 disabled:bg-paper-white-5 disabled:cursor-not-allowed',
              className,
            )}
            {...props}
          />
          {rightIcon && (
            <div className="absolute right-3.5 text-ink-black-3 flex items-center">
              {rightIcon}
            </div>
          )}
        </div>
        {error && <p className="mt-1.5 text-[13px] text-error">{error}</p>}
        {helperText && !error && <p className="mt-1.5 text-[13px] text-ink-black-3">{helperText}</p>}
      </div>
    );
  },
);

Input.displayName = 'Input';
