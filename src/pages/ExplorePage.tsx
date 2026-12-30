import * as React from 'react';
import { Search } from 'lucide-react';
import { Input } from '@/components/common/Input';
import { EmptyCoursesState } from '@/components/common/EmptyState';
import { PageContainer } from '@/components/common/PageContainer';
import { cn } from '@/utils/cn';

const categories = ['All', 'Computer Science', 'Design', 'Psychology', 'Mathematics', 'Languages'];

export const ExplorePage: React.FC = () => {
  const [query, setQuery] = React.useState('');
  const [selectedCategory, setSelectedCategory] = React.useState('All');

  return (
    <PageContainer>
      <div className="mb-8">
        <h1 className="text-[30px] sm:text-[36px] font-normal tracking-[-0.025em] leading-[1.1] text-ink-black">
          Explore courses
        </h1>
        <p className="mt-1.5 text-[15px] text-ink-black-3">
          Discover community-curated learning journeys from YouTube.
        </p>
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div className="w-full md:max-w-sm">
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search public courses…"
            aria-label="Search public courses"
            leftIcon={<Search className="h-4 w-4" />}
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedCategory(cat)}
                className={cn(
                  'shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-medium border transition-colors duration-150',
                  active
                    ? 'bg-highlighter-yellow border-ink-black-4/25 text-ink-black'
                    : 'bg-paper-white border-border text-ink-black-3 hover:bg-paper-white-5 hover:text-ink-black',
                )}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      <EmptyCoursesState
        title={
          query.trim()
            ? `No public courses found for "${query.trim()}"`
            : 'Public catalog coming soon'
        }
        description="In the meantime, create your own structured course from any YouTube playlist or lecture URL."
      />
    </PageContainer>
  );
};
