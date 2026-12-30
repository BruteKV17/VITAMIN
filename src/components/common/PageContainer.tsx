import * as React from 'react';
import { cn } from '@/utils/cn';

export interface PageContainerProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
}

const maxWidths: Record<NonNullable<PageContainerProps['maxWidth']>, string> = {
  sm: 'max-w-[560px]',
  md: 'max-w-[760px]',
  lg: 'max-w-[920px]',
  xl: 'max-w-page', // 1180px — matches CourseIt design system
  full: 'max-w-full',
};

export const PageContainer: React.FC<PageContainerProps> = ({
  children,
  className,
  maxWidth = 'xl',
  ...props
}) => (
  <div
    {...props}
    className={cn('w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10', maxWidths[maxWidth], className)}
  >
    {children}
  </div>
);

PageContainer.displayName = 'PageContainer';
