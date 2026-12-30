import * as React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, Plus } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';

export const TopNav: React.FC = () => {
  const navigate = useNavigate();
  const { user, userProfile } = useAuth();
  const [query, setQuery] = React.useState('');

  const displayName = userProfile?.displayName || user?.displayName || 'Learner';
  const email = userProfile?.email || user?.email || '';
  const photoURL = userProfile?.photoURL || user?.photoURL || null;

  const initials = React.useMemo(() => {
    const source = displayName.trim() || email.trim() || 'U';
    const parts = source.split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return source.slice(0, 2).toUpperCase();
  }, [displayName, email]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (trimmed) {
      navigate(`/courses?q=${encodeURIComponent(trimmed)}`);
    } else {
      navigate('/courses');
    }
  };

  return (
    <header className="sticky top-0 z-20 hidden lg:flex h-16 items-center justify-between gap-4 bg-paper-white-2/95 backdrop-blur-sm border-b border-border px-8">
      <form onSubmit={handleSearchSubmit} className="relative w-full max-w-sm">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-black-3" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search courses…"
          aria-label="Search courses"
          className="block h-10 w-full rounded-control border border-border bg-paper-white pl-10 pr-4 text-[14px] text-ink-black placeholder:text-ink-black-3/65 hover:border-border-strong focus:border-ink-black-4 focus:outline-none focus:ring-2 focus:ring-highlighter-yellow/70 transition-colors"
        />
      </form>

      <div className="flex items-center gap-4 shrink-0">
        <Link
          to="/courses/create"
          className="inline-flex h-10 items-center justify-center gap-2 rounded-control bg-highlighter-yellow px-4 text-[14px] font-medium text-ink-black border border-ink-black-4/20 hover:bg-primary-accent-hover transition-colors duration-150"
        >
          <Plus className="h-4 w-4" strokeWidth={2} />
          New course
        </Link>

        <Link
          to="/settings"
          className="flex items-center gap-2.5 pl-4 border-l border-border group"
          title="Account settings"
        >
          <div className="text-right hidden xl:block">
            <p className="text-[14px] font-medium leading-tight text-ink-black group-hover:text-ink-black-4 transition-colors">
              {displayName}
            </p>
            {email && (
              <p className="text-[12px] leading-tight text-ink-black-3 truncate max-w-[160px]">
                {email}
              </p>
            )}
          </div>
          {photoURL ? (
            <img
              src={photoURL}
              alt={displayName}
              className="h-8 w-8 rounded-full object-cover border border-border"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-paper-white-3 border border-ink-black-4/15 text-[12px] font-medium text-ink-black-4">
              {initials}
            </div>
          )}
        </Link>
      </div>
    </header>
  );
};

TopNav.displayName = 'TopNav';
