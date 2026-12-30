import * as React from 'react';
import { cn } from '@/utils/cn';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'success' | 'warning' | 'error' | 'neutral' | 'ink';
}

const badgeVariants: Record<NonNullable<BadgeProps['variant']>, string> = {
  default: 'bg-paper-white-3 text-ink-black-4 border border-ink-black-4/20',
  success: 'bg-highlighter-yellow text-ink-black-4 border border-ink-black-4/20',
  warning: 'bg-paper-white-3 text-warning border border-warning/25',
  error: 'bg-[#faf0ef] text-error border border-error/25',
  neutral: 'bg-paper-white-5 text-ink-black-3 border border-border',
  ink: 'bg-ink-black text-paper-white border border-ink-black',
};

export const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(
  ({ className, variant = 'default', children, ...props }, ref) => {
    return (
      <span
        ref={ref}
        className={cn(
          'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-medium leading-5 whitespace-nowrap',
          badgeVariants[variant],
          className,
        )}
        {...props}
      >
        {children}
      </span>
    );
  },
);

Badge.displayName = 'Badge';
