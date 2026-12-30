import * as React from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/utils/cn';
import { BookOpen, Plus } from 'lucide-react';
import { Button } from './Button';

export interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  icon,
  action,
  className,
}) => (
  <div
    className={cn(
      'card flex flex-col items-center justify-center text-center py-14 px-6 sm:px-10',
      className,
    )}
  >
    <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-control bg-paper-white-3 border border-ink-black-4/15 text-ink-black-4">
      {icon || <BookOpen className="h-5 w-5" strokeWidth={1.75} />}
    </div>
    <h3 className="text-[18px] font-medium tracking-[-0.02em] text-ink-black">{title}</h3>
    {description && (
      <p className="mt-2 max-w-md text-[15px] leading-relaxed text-ink-black-3">{description}</p>
    )}
    {action && <div className="mt-6">{action}</div>}
  </div>
);

export const EmptyCoursesState: React.FC<{
  title?: string;
  description?: string;
  showAction?: boolean;
}> = ({
  title = 'No courses yet',
  description = 'Paste a YouTube course or playlist URL to organize it into structured daily lessons.',
  showAction = true,
}) => (
  <EmptyState
    icon={<BookOpen className="h-5 w-5" strokeWidth={1.75} />}
    title={title}
    description={description}
    action={
      showAction ? (
        <Button variant="primary" asChild>
          <Link to="/courses/create">
            <Plus className="h-4 w-4" />
            Create course
          </Link>
        </Button>
      ) : undefined
    }
  />
);
