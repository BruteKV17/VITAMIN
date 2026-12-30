import * as React from 'react';
import {
  FileText,
  AlignLeft,
  HelpCircle,
  SlidersHorizontal,
  Lock,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { Input } from '@/components/common/Input';
import { cn } from '@/utils/cn';
import { formatTimestamp } from '@/utils/youtube';
import {
  formatStudyDuration,
  MAX_DAILY_STUDY_MINUTES,
  MIN_DAILY_STUDY_MINUTES,
} from '@/services/schedule.service';
import type {
  CourseDocument,
  CourseTopic,
  EnrollmentDocument,
  TranscriptSegment,
} from '@/types/course';

export type LearningTabKey = 'notes' | 'transcript' | 'quiz' | 'resources';

/**
 * Feature flags to temporarily lock Notes & Quiz without deleting their architecture.
 * Flip to `true` once AI notes and quiz generation are ready.
 */
export const NOTES_ENABLED = false;
export const QUIZ_ENABLED = false;

export interface LearningTabsProps {
  course: CourseDocument;
  enrollment: EnrollmentDocument | null;
  activeTopic: CourseTopic | null;
  currentTime: number;
  transcriptSegments: TranscriptSegment[];
  transcriptLoading: boolean;
  transcriptError: string | null;
  onRequestTranscript: () => void;
  onSeekToSeconds: (seconds: number) => void;
  onRecalculateSchedule?: (dailyMinutes: number) => Promise<void>;
}

const DAILY_PRESETS = [
  { minutes: 30, label: '30m' },
  { minutes: 60, label: '1h' },
  { minutes: 120, label: '2h' },
  { minutes: 180, label: '3h' },
  { minutes: 300, label: '5h' },
];

const isValidTimestamp = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

export const LearningTabs: React.FC<LearningTabsProps> = ({
  course,
  enrollment,
  activeTopic,
  currentTime,
  transcriptSegments,
  transcriptLoading,
  transcriptError,
  onRequestTranscript,
  onSeekToSeconds,
  onRecalculateSchedule,
}) => {
  const [activeTab, setActiveTab] = React.useState<LearningTabKey>('transcript');

  const initialMinutes = enrollment?.schedule?.preferences?.dailyStudyMinutes ?? 60;
  const [dailyHours, setDailyHours] = React.useState(String(Math.floor(initialMinutes / 60)));
  const [dailyMins, setDailyMins] = React.useState(String(initialMinutes % 60));
  const [savingSchedule, setSavingSchedule] = React.useState(false);
  const [scheduleMessage, setScheduleMessage] = React.useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  React.useEffect(() => {
    const mins = enrollment?.schedule?.preferences?.dailyStudyMinutes;
    if (typeof mins === 'number' && mins > 0) {
      setDailyHours(String(Math.floor(mins / 60)));
      setDailyMins(String(mins % 60));
    }
  }, [enrollment?.schedule?.preferences?.dailyStudyMinutes]);

  const totalDailyMinutes = React.useMemo(() => {
    const h = Number(dailyHours);
    const m = Number(dailyMins);
    const safeH = Number.isFinite(h) && h >= 0 ? Math.floor(h) : 0;
    const safeM = Number.isFinite(m) && m >= 0 ? Math.floor(m) : 0;
    return safeH * 60 + safeM;
  }, [dailyHours, dailyMins]);

  const tabs: Array<{
    key: LearningTabKey;
    label: string;
    icon: React.FC<{ className?: string }>;
    locked: boolean;
  }> = [
    { key: 'transcript', label: 'Transcript', icon: AlignLeft, locked: false },
    { key: 'notes', label: 'Notes', icon: FileText, locked: !NOTES_ENABLED },
    { key: 'quiz', label: 'Quiz', icon: HelpCircle, locked: !QUIZ_ENABLED },
    { key: 'resources', label: 'Resources', icon: SlidersHorizontal, locked: false },
  ];

  const handleTabChange = (tab: LearningTabKey, locked: boolean) => {
    if (locked) return;
    setActiveTab(tab);
    if (tab === 'transcript' && transcriptSegments.length === 0 && !transcriptLoading) {
      onRequestTranscript();
    }
  };

  const handleSaveAvailability = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onRecalculateSchedule) return;
    setScheduleMessage(null);

    if (totalDailyMinutes < MIN_DAILY_STUDY_MINUTES) {
      setScheduleMessage({
        type: 'error',
        text: `Please enter at least ${MIN_DAILY_STUDY_MINUTES} minutes of daily availability.`,
      });
      return;
    }
    if (totalDailyMinutes > MAX_DAILY_STUDY_MINUTES) {
      setScheduleMessage({ type: 'error', text: 'Daily availability cannot exceed 24 hours.' });
      return;
    }

    setSavingSchedule(true);
    try {
      await onRecalculateSchedule(totalDailyMinutes);
      setScheduleMessage({
        type: 'ok',
        text: `Study plan updated for ${formatStudyDuration(totalDailyMinutes)}/day.`,
      });
    } catch (err) {
      setScheduleMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not update schedule.',
      });
    } finally {
      setSavingSchedule(false);
    }
  };

  // Highlight currently playing transcript segment when real timing data exists.
  const activeSegmentIndex = React.useMemo(() => {
    if (!transcriptSegments.length || currentTime < 0) return -1;
    let found = -1;
    for (let i = 0; i < transcriptSegments.length; i++) {
      const seg = transcriptSegments[i];
      if (!isValidTimestamp(seg.startSeconds)) continue;
      if (isValidTimestamp(seg.endSeconds)) {
        if (currentTime >= seg.startSeconds && currentTime < seg.endSeconds) {
          return i;
        }
      }
      if (currentTime >= seg.startSeconds) {
        found = i;
      } else {
        break;
      }
    }
    return found;
  }, [transcriptSegments, currentTime]);

  return (
    <section className="card overflow-hidden" aria-label="Learning materials">
      {/* Tab bar */}
      <div
        role="tablist"
        aria-label="Course learning tabs"
        className="flex items-center gap-1 overflow-x-auto border-b border-border bg-paper-white-5 px-3 py-2"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const selected = activeTab === tab.key && !tab.locked;

          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-disabled={tab.locked || undefined}
              disabled={tab.locked}
              title={tab.locked ? `${tab.label} — Coming soon` : tab.label}
              onClick={() => handleTabChange(tab.key, tab.locked)}
              className={cn(
                'inline-flex shrink-0 items-center gap-2 rounded-[12px] px-3.5 py-2 text-[14px] font-medium transition-colors duration-150',
                tab.locked
                  ? 'text-ink-black-3/60 border border-transparent cursor-not-allowed select-none'
                  : selected
                    ? 'bg-paper-white text-ink-black border border-border'
                    : 'text-ink-black-3 border border-transparent hover:text-ink-black hover:bg-paper-white/60',
              )}
            >
              {tab.locked ? (
                <Lock className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Icon className="h-4 w-4 shrink-0" />
              )}
              <span>{tab.label}</span>
              {tab.locked && (
                <span className="rounded-full bg-paper-white border border-border px-1.5 py-0.5 text-[10px] font-medium text-ink-black-3 leading-none">
                  Coming soon
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab content */}
      <div className="p-5 sm:p-6">
        {activeTab === 'transcript' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-border">
              <p className="text-[13px] font-medium text-ink-black">Original transcript</p>
              {transcriptSegments.length > 0 && (
                <span className="font-mono text-[12px] text-ink-black-3">
                  {transcriptSegments.length} segments
                </span>
              )}
            </div>

            {transcriptLoading && (
              <div className="flex items-center gap-2.5 py-8 justify-center text-[14px] text-ink-black-3">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Loading transcript…</span>
              </div>
            )}

            {!transcriptLoading && transcriptError && (
              <div className="rounded-control border border-border bg-paper-white-5 p-4 space-y-3">
                <div className="flex items-start gap-2.5 text-[14px] text-ink-black-3">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-ink-black-3" />
                  <p>{transcriptError}</p>
                </div>
                <Button variant="secondary" size="sm" onClick={onRequestTranscript}>
                  Retry loading transcript
                </Button>
              </div>
            )}

            {!transcriptLoading && !transcriptError && transcriptSegments.length === 0 && (
              <div className="rounded-control border border-border bg-paper-white-5 p-6 text-center space-y-2">
                <p className="text-[14px] font-medium text-ink-black">No transcript loaded yet</p>
                <p className="text-[13px] text-ink-black-3">
                  Click below to retrieve the cached or authorized transcript for this video.
                </p>
                <div className="pt-2">
                  <Button variant="secondary" size="sm" onClick={onRequestTranscript}>
                    Load transcript
                  </Button>
                </div>
              </div>
            )}

            {!transcriptLoading && transcriptSegments.length > 0 && (
              <div className="max-h-[420px] overflow-y-auto space-y-1 pr-1">
                {transcriptSegments.map((seg, idx) => {
                  const hasTs = isValidTimestamp(seg.startSeconds);
                  const isActive = idx === activeSegmentIndex;
                  return (
                    <button
                      key={`${seg.startSeconds ?? idx}-${idx}`}
                      type="button"
                      disabled={!hasTs}
                      onClick={() => {
                        if (hasTs) onSeekToSeconds(seg.startSeconds!);
                      }}
                      className={cn(
                        'w-full flex items-start gap-3 rounded-[12px] px-3 py-2 text-left text-[14px] transition-colors',
                        isActive
                          ? 'bg-paper-white-3 border border-ink-black-4/25 text-ink-black font-medium'
                          : 'border border-transparent text-ink-black-3 hover:bg-paper-white-5 hover:text-ink-black',
                        !hasTs && 'cursor-default hover:bg-transparent',
                      )}
                    >
                      <span className="font-mono text-[12px] text-ink-black-4 shrink-0 pt-0.5 tabular-nums w-12">
                        {hasTs ? formatTimestamp(seg.startSeconds) : '—'}
                      </span>
                      <span className="leading-relaxed">{seg.text}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Notes architecture preserved behind NOTES_ENABLED */}
        {activeTab === 'notes' && NOTES_ENABLED && (
          <div className="text-[14px] text-ink-black-3">
            Notes for {activeTopic?.title ?? course.title}
          </div>
        )}

        {/* Quiz architecture preserved behind QUIZ_ENABLED */}
        {activeTab === 'quiz' && QUIZ_ENABLED && (
          <div className="text-[14px] text-ink-black-3">
            Quiz for {activeTopic?.title ?? course.title}
          </div>
        )}

        {/* Resources tab: no duplicate topic list! Focuses on course metadata & schedule availability */}
        {activeTab === 'resources' && (
          <div className="space-y-6">
            <div className="space-y-1.5 pb-4 border-b border-border">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[15px] font-medium text-ink-black">Course overview</h3>
                <Badge variant="neutral">
                  {course.transcriptSource === 'authorized_provider'
                    ? 'Captions'
                    : course.transcriptSource === 'user_upload'
                      ? 'Uploaded transcript'
                      : 'Pasted transcript'}
                </Badge>
              </div>
              {course.description ? (
                <p className="text-[14px] leading-relaxed text-ink-black-3">{course.description}</p>
              ) : (
                <p className="text-[14px] text-ink-black-3">
                  Your day-wise chapters and segments are listed in the study plan panel.
                </p>
              )}
            </div>

            {enrollment && onRecalculateSchedule && (
              <form onSubmit={handleSaveAvailability} className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-[15px] font-medium text-ink-black">Daily study availability</h3>
                    <p className="text-[13px] text-ink-black-3">
                      Adjust how much time you have available each day to recalculate your day-wise plan.
                    </p>
                  </div>
                  <span className="font-mono text-[12px] text-ink-black-4">
                    {formatStudyDuration(totalDailyMinutes)} / day
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {DAILY_PRESETS.map((preset) => {
                    const selected = totalDailyMinutes === preset.minutes;
                    return (
                      <button
                        key={preset.minutes}
                        type="button"
                        aria-pressed={selected}
                        disabled={savingSchedule}
                        onClick={() => {
                          setDailyHours(String(Math.floor(preset.minutes / 60)));
                          setDailyMins(String(preset.minutes % 60));
                          setScheduleMessage(null);
                        }}
                        className={cn(
                          'h-9 rounded-control border px-3.5 text-[13px] font-medium transition-colors duration-150',
                          selected
                            ? 'bg-highlighter-yellow border-ink-black-4/30 text-ink-black'
                            : 'bg-paper-white border-border text-ink-black-3 hover:bg-paper-white-5 hover:text-ink-black',
                        )}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-3 max-w-xs">
                  <Input
                    id="resDailyHours"
                    label="Hours"
                    type="number"
                    min={0}
                    max={24}
                    value={dailyHours}
                    disabled={savingSchedule}
                    onChange={(e) => {
                      setDailyHours(e.target.value);
                      if (scheduleMessage) setScheduleMessage(null);
                    }}
                  />
                  <Input
                    id="resDailyMins"
                    label="Minutes"
                    type="number"
                    min={0}
                    max={59}
                    value={dailyMins}
                    disabled={savingSchedule}
                    onChange={(e) => {
                      setDailyMins(e.target.value);
                      if (scheduleMessage) setScheduleMessage(null);
                    }}
                  />
                </div>

                {scheduleMessage && (
                  <div
                    role={scheduleMessage.type === 'error' ? 'alert' : 'status'}
                    className={cn(
                      'flex items-center gap-2 text-[13px]',
                      scheduleMessage.type === 'ok' ? 'text-ink-black-4' : 'text-error',
                    )}
                  >
                    {scheduleMessage.type === 'ok' ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                    ) : (
                      <AlertCircle className="h-4 w-4 shrink-0" />
                    )}
                    <span>{scheduleMessage.text}</span>
                  </div>
                )}

                <Button type="submit" variant="primary" size="sm" isLoading={savingSchedule}>
                  Recalculate study plan
                </Button>
              </form>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
