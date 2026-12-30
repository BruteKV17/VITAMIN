import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { User, Bell, Lock, Palette, LogOut, CheckCircle2, AlertCircle, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/common/Button';
import { Input } from '@/components/common/Input';
import { ConfirmationDialog } from '@/components/common/ConfirmationDialog';
import { PageContainer } from '@/components/common/PageContainer';
import { cn } from '@/utils/cn';
import { useAuth } from '@/hooks/useAuth';
import { updateUserProfile } from '@/services/user.service';

type TabKey = 'profile' | 'notifications' | 'security' | 'appearance';

interface SettingsTab {
  key: TabKey;
  label: string;
  icon: LucideIcon;
}

const tabs: SettingsTab[] = [
  { key: 'profile', label: 'Profile', icon: User },
  { key: 'notifications', label: 'Notifications', icon: Bell },
  { key: 'security', label: 'Security', icon: Lock },
  { key: 'appearance', label: 'Appearance', icon: Palette },
];

export const SettingsPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, userProfile, signOut, refreshUserProfile } = useAuth();
  const [activeTab, setActiveTab] = React.useState<TabKey>('profile');
  const [displayName, setDisplayName] = React.useState(
    userProfile?.displayName || user?.displayName || '',
  );
  const [saving, setSaving] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [confirmSignOut, setConfirmSignOut] = React.useState(false);

  const email = userProfile?.email || user?.email || '';

  React.useEffect(() => {
    setDisplayName(userProfile?.displayName || user?.displayName || '');
  }, [userProfile?.displayName, user?.displayName]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const uid = userProfile?.uid || user?.uid;
    if (!uid) {
      setFeedback({ type: 'error', message: 'You must be signed in to update your profile.' });
      return;
    }

    setSaving(true);
    try {
      await updateUserProfile(uid, { displayName: displayName.trim() || null });
      await refreshUserProfile();
      setFeedback({ type: 'success', message: 'Profile changes saved.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to save changes.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut();
      navigate('/login', { replace: true });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to sign out.',
      });
    }
  };

  return (
    <PageContainer>
      <div className="mb-8">
        <h1 className="text-[30px] sm:text-[36px] font-normal tracking-[-0.025em] leading-[1.1] text-ink-black">
          Settings
        </h1>
        <p className="mt-1.5 text-[15px] text-ink-black-3">
          Manage your account, notifications, and workspace preferences.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        {/* Sidebar tabs */}
        <nav aria-label="Settings sections" className="lg:col-span-1 flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  setActiveTab(tab.key);
                  setFeedback(null);
                }}
                className={cn(
                  'shrink-0 flex items-center gap-2.5 rounded-control px-3.5 py-2.5 text-[14px] text-left transition-colors duration-150',
                  active
                    ? 'bg-paper-white-3 border border-ink-black-4/15 text-ink-black font-medium'
                    : 'border border-transparent text-ink-black-3 hover:bg-paper-white-5 hover:text-ink-black',
                )}
              >
                <Icon
                  className={cn('h-4 w-4 shrink-0', active ? 'text-ink-black-4' : 'text-ink-black-3')}
                  strokeWidth={1.75}
                />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Active panel */}
        <div className="lg:col-span-3 space-y-5">
          {activeTab === 'profile' && (
            <div className="card p-6 sm:p-7 space-y-6">
              <div>
                <h2 className="text-[18px] font-medium text-ink-black">Profile</h2>
                <p className="mt-1 text-[14px] text-ink-black-3">
                  Your name and email associated with your Vitamin account.
                </p>
              </div>

              {feedback && (
                <div
                  role={feedback.type === 'error' ? 'alert' : 'status'}
                  className={cn(
                    'flex items-start gap-2.5 rounded-control border p-3.5 text-[14px]',
                    feedback.type === 'success'
                      ? 'border-ink-black-4/25 bg-paper-white-3 text-ink-black-4'
                      : 'border-error/25 bg-[#faf0ef] text-error',
                  )}
                >
                  {feedback.type === 'success' ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  )}
                  <span>{feedback.message}</span>
                </div>
              )}

              <form onSubmit={handleSaveProfile} className="space-y-5 max-w-lg">
                <Input
                  id="fullName"
                  label="Display name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your name"
                />

                <Input
                  id="email"
                  label="Email address"
                  type="email"
                  value={email}
                  disabled
                  helperText="Email is managed by your Google sign-in provider."
                />

                <div className="pt-1">
                  <Button type="submit" variant="primary" isLoading={saving} disabled={saving}>
                    Save changes
                  </Button>
                </div>
              </form>
            </div>
          )}

          {activeTab === 'notifications' && (
            <div className="card p-6 sm:p-7 space-y-4">
              <div>
                <h2 className="text-[18px] font-medium text-ink-black">Notifications</h2>
                <p className="mt-1 text-[14px] text-ink-black-3">
                  Daily study reminders and course completion updates.
                </p>
              </div>
              <div className="rounded-control border border-border bg-paper-white-5 p-4 text-[14px] text-ink-black-3">
                Notification scheduling will be configurable once reminders are enabled for your workspace.
              </div>
            </div>
          )}

          {activeTab === 'security' && (
            <div className="card p-6 sm:p-7 space-y-5">
              <div>
                <h2 className="text-[18px] font-medium text-ink-black">Security</h2>
                <p className="mt-1 text-[14px] text-ink-black-3">
                  Authentication is secured with Firebase and Google sign-in.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-control border border-border bg-paper-white-5 p-4">
                <div>
                  <p className="text-[14px] font-medium text-ink-black">Active session</p>
                  <p className="text-[13px] text-ink-black-3">Signed in as {email || 'Google user'}</p>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  leftIcon={<LogOut className="h-4 w-4" />}
                  onClick={() => setConfirmSignOut(true)}
                >
                  Sign out
                </Button>
              </div>
            </div>
          )}

          {activeTab === 'appearance' && (
            <div className="card p-6 sm:p-7 space-y-4">
              <div>
                <h2 className="text-[18px] font-medium text-ink-black">Appearance</h2>
                <p className="mt-1 text-[14px] text-ink-black-3">
                  Vitamin uses the calm paper-and-ink CourseIt theme by default.
                </p>
              </div>
              <div className="inline-flex items-center gap-3 rounded-control border border-ink-black-4/25 bg-paper-white-3 px-4 py-3">
                <div className="flex -space-x-1.5" aria-hidden="true">
                  <span className="h-5 w-5 rounded-full bg-paper-white-2 border border-border" />
                  <span className="h-5 w-5 rounded-full bg-highlighter-yellow border border-ink-black-4/20" />
                  <span className="h-5 w-5 rounded-full bg-ink-black border border-ink-black" />
                </div>
                <span className="text-[14px] font-medium text-ink-black">CourseIt Editorial (Active)</span>
              </div>
            </div>
          )}

          {/* Account session card */}
          <div className="card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-[16px] font-medium text-ink-black">Sign out of Vitamin</h3>
              <p className="mt-0.5 text-[14px] text-ink-black-3">
                You can sign back in anytime with your Google account.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<LogOut className="h-4 w-4" />}
              onClick={() => setConfirmSignOut(true)}
              className="self-start sm:self-auto"
            >
              Sign out
            </Button>
          </div>
        </div>
      </div>

      <ConfirmationDialog
        isOpen={confirmSignOut}
        title="Sign out of Vitamin?"
        description="You will need to sign in again with Google to access your learning workspace."
        confirmLabel="Sign out"
        cancelLabel="Cancel"
        confirmVariant="primary"
        onConfirm={handleSignOut}
        onCancel={() => setConfirmSignOut(false)}
      />
    </PageContainer>
  );
};
