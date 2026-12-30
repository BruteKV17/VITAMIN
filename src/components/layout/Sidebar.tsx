import * as React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  BookOpen,
  Compass,
  BarChart3,
  Settings,
  LogOut,
  Menu,
  X,
  Plus,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { useAuth } from '@/hooks/useAuth';

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  matchPrefix?: boolean;
}

const navItems: NavItem[] = [
  { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { label: 'Courses', href: '/courses', icon: BookOpen, matchPrefix: true },
  { label: 'Explore', href: '/explore', icon: Compass },
  { label: 'Analytics', href: '/analytics', icon: BarChart3 },
  { label: 'Settings', href: '/settings', icon: Settings },
];

export const BrandMark: React.FC<{ size?: 'sm' | 'md' }> = ({ size = 'md' }) => (
  <span
    className={cn(
      'inline-flex items-center justify-center rounded-[10px] bg-ink-black text-highlighter-yellow font-medium select-none shrink-0',
      size === 'sm' ? 'h-7 w-7 text-[14px]' : 'h-8 w-8 text-[15px]',
    )}
    aria-hidden="true"
  >
    V
  </span>
);

const getInitials = (name?: string | null, email?: string | null): string => {
  const source = name?.trim() || email?.trim() || 'U';
  const parts = source.split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return source.slice(0, 2).toUpperCase();
};

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen, onClose }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, userProfile, signOut } = useAuth();

  const displayName = userProfile?.displayName || user?.displayName || 'Learner';
  const email = userProfile?.email || user?.email || '';
  const photoURL = userProfile?.photoURL || user?.photoURL || null;

  const handleSignOut = async () => {
    try {
      await signOut();
      navigate('/login', { replace: true });
    } catch (err) {
      console.error('Sign out failed:', err);
    }
  };

  React.useEffect(() => {
    onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  React.useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-40 bg-ink-black/30 lg:hidden transition-opacity duration-200"
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Primary navigation"
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-60 flex-col bg-paper-white border-r border-border transition-transform duration-200 ease-out lg:z-30 lg:translate-x-0',
          isOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        {/* Brand header */}
        <div className="flex h-16 items-center justify-between px-5 border-b border-border shrink-0">
          <Link to="/dashboard" className="flex items-center gap-2.5">
            <BrandMark />
            <span className="text-[18px] font-medium tracking-[-0.02em] text-ink-black">
              Vitamin
            </span>
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="lg:hidden rounded-control p-2 text-ink-black-3 hover:bg-paper-white-5 hover:text-ink-black transition-colors duration-150"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Quick create CTA inside mobile drawer */}
        <div className="px-3.5 pt-4 lg:hidden">
          <Link
            to="/courses/create"
            className="flex h-10 w-full items-center justify-center gap-2 rounded-control bg-highlighter-yellow text-ink-black border border-ink-black-4/20 text-[14px] font-medium hover:bg-primary-accent-hover transition-colors"
          >
            <Plus className="h-4 w-4" />
            New course
          </Link>
        </div>

        {/* Navigation links */}
        <nav className="flex-1 overflow-y-auto px-3.5 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = item.matchPrefix
              ? location.pathname === item.href || location.pathname.startsWith(`${item.href}/`)
              : location.pathname === item.href;

            return (
              <Link
                key={item.href}
                to={item.href}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-3 rounded-control px-3 py-2.5 text-[15px] transition-colors duration-150',
                  isActive
                    ? 'bg-paper-white-3 text-ink-black font-medium border border-ink-black-4/15'
                    : 'text-ink-black-3 font-normal border border-transparent hover:bg-paper-white-5 hover:text-ink-black',
                )}
              >
                <Icon
                  className={cn('h-[18px] w-[18px] shrink-0', isActive ? 'text-ink-black-4' : 'text-ink-black-3')}
                  strokeWidth={1.75}
                />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* User footer */}
        <div className="border-t border-border p-3.5 shrink-0">
          <div className="flex items-center gap-2.5 rounded-control p-2">
            {photoURL ? (
              <img
                src={photoURL}
                alt={displayName}
                className="h-9 w-9 rounded-full object-cover border border-border shrink-0"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-paper-white-3 border border-ink-black-4/15 text-[13px] font-medium text-ink-black-4">
                {getInitials(displayName, email)}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-medium text-ink-black truncate">{displayName}</p>
              {email && (
                <p className="text-[12px] text-ink-black-3 truncate">{email}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="mt-1 flex w-full items-center gap-2.5 rounded-control px-3 py-2 text-[14px] font-normal text-ink-black-3 hover:bg-paper-white-5 hover:text-ink-black transition-colors duration-150"
          >
            <LogOut className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>
    </>
  );
};

Sidebar.displayName = 'Sidebar';

interface MobileTopBarProps {
  onOpenSidebar: () => void;
}

export const MobileTopBar: React.FC<MobileTopBarProps> = ({ onOpenSidebar }) => {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between bg-paper-white border-b border-border px-4 lg:hidden">
      <Link to="/dashboard" className="flex items-center gap-2">
        <BrandMark size="sm" />
        <span className="text-[17px] font-medium tracking-[-0.02em] text-ink-black">Vitamin</span>
      </Link>
      <div className="flex items-center gap-2">
        <Link
          to="/courses/create"
          className="inline-flex h-9 items-center gap-1.5 rounded-control bg-highlighter-yellow px-3 text-[13px] font-medium text-ink-black border border-ink-black-4/20"
        >
          <Plus className="h-3.5 w-3.5" />
          New
        </Link>
        <button
          type="button"
          onClick={onOpenSidebar}
          className="rounded-control p-2 text-ink-black-3 hover:bg-paper-white-5 hover:text-ink-black transition-colors duration-150"
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" />
        </button>
      </div>
    </header>
  );
};

MobileTopBar.displayName = 'MobileTopBar';
