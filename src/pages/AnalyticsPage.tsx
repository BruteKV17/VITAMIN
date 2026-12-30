import * as React from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, Activity, Clock, TrendingUp, Plus } from 'lucide-react';
import { PageContainer } from '@/components/common/PageContainer';
import { EmptyState } from '@/components/common/EmptyState';
import { Button } from '@/components/common/Button';

export const AnalyticsPage: React.FC = () => (
  <PageContainer>
    <div className="mb-8">
      <h1 className="text-[30px] sm:text-[36px] font-normal tracking-[-0.025em] leading-[1.1] text-ink-black">
        Learning analytics
      </h1>
      <p className="mt-1.5 text-[15px] text-ink-black-3">
        Your study time, completed sessions, and assessment scores will appear here once learning activity is tracked.
      </p>
    </div>

    {/* Stat grid — honest zero defaults until session data exists */}
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-8">
      {[
        { label: 'Total hours', value: '0h', icon: Activity },
        { label: 'Sessions', value: '0', icon: Clock },
        { label: 'Assessments', value: '0', icon: TrendingUp },
        { label: 'Avg. score', value: '—', icon: BarChart3 },
      ].map((stat) => {
        const Icon = stat.icon;
        return (
          <div key={stat.label} className="card p-5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-ink-black-3 truncate">{stat.label}</p>
              <p className="mt-1 text-[26px] sm:text-[28px] font-normal tracking-[-0.02em] text-ink-black tabular-nums">
                {stat.value}
              </p>
            </div>
            <div className="hidden sm:flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-paper-white-3 text-ink-black-4">
              <Icon className="h-5 w-5" strokeWidth={1.75} />
            </div>
          </div>
        );
      })}
    </div>

    <EmptyState
      icon={<BarChart3 className="h-5 w-5" strokeWidth={1.75} />}
      title="No learning analytics yet"
      description="Analytics and weekly activity charts are not backed by Firestore data yet. Start a course once course persistence is enabled to track your progress."
      action={
        <Button variant="primary" asChild>
          <Link to="/courses/create">
            <Plus className="h-4 w-4" />
            Create course
          </Link>
        </Button>
      }
    />
  </PageContainer>
);
