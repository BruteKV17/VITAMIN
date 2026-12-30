import * as React from 'react';
import { cn } from '@/utils/cn';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline' | 'ink';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  asChild?: boolean;
}

const buttonVariants: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary:
    'bg-highlighter-yellow text-ink-black border border-ink-black-4/20 hover:bg-primary-accent-hover hover:border-ink-black-4/35 focus-visible:ring-ink-black-4',
  ink:
    'bg-ink-black text-paper-white border border-ink-black hover:bg-ink-black/90 focus-visible:ring-ink-black-4',
  secondary:
    'bg-paper-white text-ink-black border border-border hover:bg-paper-white-3 hover:border-border-strong focus-visible:ring-ink-black-4',
  ghost:
    'bg-transparent text-ink-black-3 border border-transparent hover:bg-paper-white-5 hover:text-ink-black focus-visible:ring-ink-black-4',
  outline:
    'bg-transparent text-ink-black border border-border-strong hover:bg-paper-white-5 focus-visible:ring-ink-black-4',
  danger:
    'bg-error text-paper-white border border-error hover:opacity-90 focus-visible:ring-error',
};

const buttonSizes: Record<NonNullable<ButtonProps['size']>, string> = {
  sm: 'h-9 px-3.5 text-[14px] font-medium',
  md: 'h-11 px-5 text-[15px] font-medium',
  lg: 'h-12 px-6 text-[16px] font-medium',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'primary',
      size = 'md',
      isLoading,
      leftIcon,
      rightIcon,
      disabled,
      children,
      asChild,
      ...props
    },
    ref,
  ) => {
    const baseClasses = cn(
      'inline-flex items-center justify-center gap-2 rounded-control whitespace-nowrap transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none select-none',
      buttonVariants[variant],
      buttonSizes[size],
      className,
    );

    if (asChild && React.isValidElement(children)) {
      return React.cloneElement(children as React.ReactElement<{ className?: string; 'aria-disabled'?: boolean }>, {
        className: cn((children as React.ReactElement<{ className?: string }>).props.className, baseClasses),
        ...(isLoading || disabled ? { 'aria-disabled': true } : {}),
      });
    }

    return (
      <button
        ref={ref}
        className={baseClasses}
        disabled={disabled || isLoading}
        {...props}
      >
        {isLoading && (
          <svg
            className="animate-spin h-4 w-4 shrink-0"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path
              className="opacity-80"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            />
          </svg>
        )}
        {!isLoading && leftIcon && <span className="shrink-0 flex items-center">{leftIcon}</span>}
        {children}
        {!isLoading && rightIcon && <span className="shrink-0 flex items-center">{rightIcon}</span>}
      </button>
    );
  },
);

Button.displayName = 'Button';
