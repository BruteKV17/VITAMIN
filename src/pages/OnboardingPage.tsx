import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, GraduationCap, Calendar, AlertCircle, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/common/Button';
import { Input } from '@/components/common/Input';
import { Textarea } from '@/components/common/Textarea';
import { BrandMark } from '@/components/layout/Sidebar';
import { cn } from '@/utils/cn';
import { useAuth } from '@/hooks/useAuth';
import { updateUserProfile } from '@/services/user.service';

interface OnboardingStep {
  title: string;
  description: string;
  icon: LucideIcon;
}

const steps: OnboardingStep[] = [
  {
    title: 'Tell us about yourself',
    description: 'Help us personalize your workspace and recommendations.',
    icon: GraduationCap,
  },
  {
    title: 'Set your learning pace',
    description: 'Choose how much time you want to spend each day.',
    icon: Calendar,
  },
];

interface FormData {
  displayName: string;
  interests: string;
  dailyLearningTime: string;
  studyDays: string[];
  schedulingPreference: string;
}

const studyDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const OnboardingPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, userProfile, isAuthenticated, loading: authLoading, refreshUserProfile } = useAuth();
  const [currentStep, setCurrentStep] = React.useState(0);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const isLastStep = currentStep === steps.length - 1;

  React.useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      navigate('/login', { replace: true });
    }
  }, [authLoading, isAuthenticated, navigate]);

  React.useEffect(() => {
    if (userProfile?.onboardingCompleted) {
      navigate('/dashboard', { replace: true });
    }
  }, [userProfile, navigate]);

  const [formData, setFormData] = React.useState<FormData>({
    displayName: userProfile?.displayName ?? user?.displayName ?? '',
    interests: '',
    dailyLearningTime: '30',
    studyDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    schedulingPreference: 'fixed',
  });

  React.useEffect(() => {
    if (!formData.displayName && (userProfile?.displayName || user?.displayName)) {
      setFormData((prev) => ({
        ...prev,
        displayName: userProfile?.displayName ?? user?.displayName ?? '',
      }));
    }
  }, [userProfile?.displayName, user?.displayName, formData.displayName]);

  const handleInputChange = (key: keyof FormData, value: string) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const handleStudyDayToggle = (day: string) => {
    setFormData((prev) => {
      const days = prev.studyDays.includes(day)
        ? prev.studyDays.filter((d) => d !== day)
        : [...prev.studyDays, day];
      return { ...prev, studyDays: days };
    });
  };

  const handleNext = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isLastStep) {
      setCurrentStep((prev) => prev + 1);
      return;
    }

    setSaving(true);
    try {
      const uid = userProfile?.uid || user?.uid;
      if (uid) {
        await updateUserProfile(uid, {
          displayName: formData.displayName.trim() || null,
          onboardingCompleted: true,
        });
        await refreshUserProfile();
      }
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your preferences. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (authLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background gap-3">
        <BrandMark />
        <p className="text-[14px] text-ink-black-3">Preparing onboarding…</p>
      </div>
    );
  }

  const StepIcon = steps[currentStep].icon;

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="px-4 sm:px-8 h-16 flex items-center justify-between border-b border-border bg-paper-white-2">
        <div className="flex items-center gap-2.5">
          <BrandMark />
          <span className="text-[18px] font-medium tracking-[-0.02em] text-ink-black">Vitamin</span>
        </div>
        <span className="text-[13px] font-mono text-ink-black-3">
          Step {currentStep + 1} of {steps.length}
        </span>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <form onSubmit={handleNext} className="w-full max-w-[540px] card p-7 sm:p-9 space-y-7">
          {/* Progress indicator */}
          <div className="flex items-center gap-2" aria-label="Onboarding progress">
            {steps.map((step, index) => (
              <div
                key={step.title}
                className={cn(
                  'h-1.5 flex-1 rounded-full transition-colors duration-200',
                  index <= currentStep ? 'bg-ink-black-4' : 'bg-paper-white-5 border border-border',
                )}
              />
            ))}
          </div>

          <div className="space-y-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-control bg-paper-white-3 border border-ink-black-4/15 text-ink-black-4">
              <StepIcon className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <div>
              <h1 className="text-[26px] font-normal tracking-[-0.02em] leading-[1.15] text-ink-black">
                {steps[currentStep].title}
              </h1>
              <p className="mt-1.5 text-[15px] text-ink-black-3">
                {steps[currentStep].description}
              </p>
            </div>
          </div>

          {currentStep === 0 && (
            <div className="space-y-5">
              <Input
                id="displayName"
                label="Display name"
                type="text"
                value={formData.displayName}
                onChange={(e) => handleInputChange('displayName', e.target.value)}
                placeholder="How should we greet you?"
              />
              <Textarea
                id="interests"
                label="Learning interests (optional)"
                rows={3}
                value={formData.interests}
                onChange={(e) => handleInputChange('interests', e.target.value)}
                placeholder="e.g. Psychology, Computer Science, Design Systems"
                helperText="Optional. Helps shape future course recommendations."
              />
            </div>
          )}

          {currentStep === 1 && (
            <div className="space-y-5">
              <div>
                <label htmlFor="dailyLearningTime" className="label-base">
                  Preferred daily learning time
                </label>
                <select
                  id="dailyLearningTime"
                  className="input-base h-11 py-0"
                  value={formData.dailyLearningTime}
                  onChange={(e) => handleInputChange('dailyLearningTime', e.target.value)}
                >
                  <option value="15">15 minutes per day</option>
                  <option value="30">30 minutes per day</option>
                  <option value="45">45 minutes per day</option>
                  <option value="60">60 minutes per day</option>
                  <option value="90">90 minutes per day</option>
                </select>
              </div>

              <div>
                <span className="label-base">Preferred study days</span>
                <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                  {studyDays.map((day) => {
                    const active = formData.studyDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleStudyDayToggle(day)}
                        className={cn(
                          'h-10 rounded-[12px] text-[13px] font-medium border transition-colors duration-150',
                          active
                            ? 'bg-highlighter-yellow border-ink-black-4/30 text-ink-black'
                            : 'bg-paper-white border-border text-ink-black-3 hover:bg-paper-white-5 hover:text-ink-black',
                        )}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="schedulingPreference" className="label-base">
                  Scheduling style
                </label>
                <select
                  id="schedulingPreference"
                  className="input-base h-11 py-0"
                  value={formData.schedulingPreference}
                  onChange={(e) => handleInputChange('schedulingPreference', e.target.value)}
                >
                  <option value="fixed">Fixed daily time</option>
                  <option value="flexible">Flexible, whenever I'm free</option>
                </select>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-control border border-error/25 bg-[#faf0ef] p-3.5 text-[14px] text-error"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-border">
            {currentStep === 0 ? (
              <Button type="button" variant="ghost" onClick={() => navigate('/dashboard')}>
                Skip for now
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                leftIcon={<ArrowLeft className="h-4 w-4" />}
                onClick={() => setCurrentStep((prev) => prev - 1)}
              >
                Back
              </Button>
            )}

            <Button
              type="submit"
              variant="primary"
              isLoading={saving}
              disabled={saving}
              rightIcon={<ArrowRight className="h-4 w-4" />}
            >
              {isLastStep ? 'Finish setup' : 'Continue'}
            </Button>
          </div>
        </form>
      </main>
    </div>
  );
};
