import * as React from 'react';
import {
  FileText,
  AlignLeft,
  HelpCircle,
  Calendar,
  Clock,
  Loader2,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { cn } from '@/utils/cn';
import { formatTimestamp } from '@/utils/youtube';
import type {
  CourseDocument,
  CourseTopic,
  EnrollmentDocument,
  TranscriptSegment,
} from '@/types/course';

export type LearningTabKey = 'notes' | 'transcript' | 'quiz' | 'resources';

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
  onSelectTopic: (topic: CourseTopic) => void;
}

const TABS: { key: LearningTabKey; label: string; icon: React.FC<{ className?: string }> }[] = [
  { key: 'notes', label: 'Notes', icon: FileText },
  { key: 'transcript', label: 'Transcript', icon: AlignLeft },
  { key: 'quiz', label: 'Quiz', icon: HelpCircle },
  { key: 'resources', label: 'Resources', icon: Calendar },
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
  onSelectTopic,
}) => {
  const [activeTab, setActiveTab] = React.useState<LearningTabKey>('notes');

  const handleTabChange = (tab: LearningTabKey) => {
    setActiveTab(tab);
    if (tab === 'transcript' && transcriptSegments.length === 0 && !transcriptLoading) {
      onRequestTranscript();
    }
  };

  // Determine active transcript segment strictly from real timing data.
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
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const selected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => handleTabChange(tab.key)}
              className={cn(
                'inline-flex shrink-0 items-center gap-2 rounded-[12px] px-3.5 py-2 text-[14px] font-medium transition-colors duration-150',
                selected
                  ? 'bg-paper-white text-ink-black border border-border'
                  : 'text-ink-black-3 border border-transparent hover:text-ink-black hover:bg-paper-white/60',
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab content */}
      <div className="p-5 sm:p-6">
        {activeTab === 'notes' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-ink-black-4" />
                <span className="text-[13px] font-medium text-ink-black">
                  {course.analysisSource === 'ai_backend'
                    ? 'AI-generated structured notes'
                    : 'Structured topic notes (derived from transcript)'}
                </span>
              </div>
              <Badge variant="neutral">
                {course.transcriptSource === 'authorized_provider'
                  ? 'Source: Captions'
                  : course.transcriptSource === 'user_upload'
                    ? 'Source: Uploaded transcript'
                    : 'Source: Pasted transcript'}
              </Badge>
            </div>

            {course.description && (
              <div className="rounded-control bg-paper-white-5 border border-border p-4">
                <p className="text-[12px] font-medium uppercase tracking-[0.05em] text-ink-black-4 mb-1">
                  Course overview
                </p>
                <p className="text-[14px] leading-relaxed text-ink-black-3">{course.description}</p>
              </div>
            )}

            <div className="space-y-4">
              {course.topics.map((topic, index) => {
                const isSelected = activeTopic?.id === topic.id;
                const hasStart = isValidTimestamp(topic.startSeconds);

                return (
                  <article
                    key={topic.id}
                    className={cn(
                      'rounded-control border p-4 space-y-2.5 transition-colors',
                      isSelected
                        ? 'border-ink-black-4/35 bg-paper-white-3'
                        : 'border-border bg-paper-white',
                    )}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectTopic(topic);
                          if (hasStart) onSeekToSeconds(topic.startSeconds!);
                        }}
                        className="text-left group"
                      >
                        <h3 className="text-[16px] font-medium text-ink-black group-hover:text-ink-black-4 transition-colors">
                          <span className="font-mono text-[12px] text-ink-black-3 mr-2">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          {topic.title}
                        </h3>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {hasStart && (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectTopic(topic);
                              onSeekToSeconds(topic.startSeconds!);
                            }}
                            className="font-mono text-[11px] text-ink-black-4 bg-highlighter-yellow/80 px-2 py-0.5 rounded-[6px] hover:bg-highlighter-yellow transition-colors tabular-nums"
                          >
                            {formatTimestamp(topic.startSeconds)}
                          </button>
                        )}
                        <Badge variant="neutral">{topic.difficulty}</Badge>
                      </div>
                    </div>

                    {topic.description && (
                      <p className="text-[14px] leading-relaxed text-ink-black-3">
                        {topic.description}
                      </p>
                    )}

                    {topic.subtopics.length > 0 && (
                      <div className="pt-1">
                        <p className="text-[12px] font-medium text-ink-black mb-1">Key points</p>
                        <ul className="list-disc pl-5 space-y-1 text-[13px] text-ink-black-3">
                          {topic.subtopics.map((sub, i) => (
                            <li key={i}>{sub}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {topic.prerequisites.length > 0 && (
                      <p className="text-[12px] text-ink-black-3 pt-1 border-t border-border/70">
                        <strong className="font-medium text-ink-black">Prerequisites:</strong>{' '}
                        {topic.prerequisites.join(', ')}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        )}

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

        {activeTab === 'quiz' && (
          <div className="rounded-control border border-border bg-paper-white-5 p-6 text-center space-y-2.5">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-control bg-paper-white border border-border text-ink-black-4">
              <HelpCircle className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <h3 className="text-[16px] font-medium text-ink-black">
              {activeTopic ? `Quiz for "${activeTopic.title}"` : 'Topic quizzes'}
            </h3>
            <p className="text-[14px] text-ink-black-3 max-w-md mx-auto leading-relaxed">
              No quiz questions have been generated for this topic yet. Select a chapter to keep
              your place while quiz generation is connected.
            </p>
          </div>
        )}

        {activeTab === 'resources' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-border">
              <p className="text-[13px] font-medium text-ink-black">Study schedule & resources</p>
              {enrollment?.schedule && (
                <span className="font-mono text-[12px] text-ink-black-4 tabular-nums">
                  {enrollment.schedule.totalStudyDays} day
                  {enrollment.schedule.totalStudyDays !== 1 ? 's' : ''} ·{' '}
                  {enrollment.schedule.totalMinutes} min
                </span>
              )}
            </div>

            {enrollment?.schedule?.days?.length ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {enrollment.schedule.days.map((day) => (
                  <div
                    key={day.dayNumber}
                    className="rounded-control border border-border bg-paper-white-5 p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between text-[13px]">
                      <span className="font-medium text-ink-black">
                        Day {day.dayNumber} · {day.dayLabel}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-[12px] text-ink-black-4 tabular-nums">
                        <Clock className="h-3 w-3" />
                        {day.totalMinutes}m
                      </span>
                    </div>
                    <ul className="space-y-1">
                      {day.sessions.map((s) => (
                        <li key={s.topicId} className="text-[12px] text-ink-black-3">
                          {s.topicTitle} ({s.videoMinutes}m video
                          {s.practiceMinutes > 0 ? ` + ${s.practiceMinutes}m practice` : ''}
                          {s.assessmentMinutes > 0 ? ` + ${s.assessmentMinutes}m quiz` : ''})
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[13px] text-ink-black-3">
                No study schedule or generated resources are saved for this course yet.
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
