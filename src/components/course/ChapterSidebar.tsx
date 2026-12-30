import * as React from 'react';
import { Check, Clock, Play } from 'lucide-react';
import { Badge } from '@/components/common/Badge';
import { cn } from '@/utils/cn';
import { formatTimestamp } from '@/utils/youtube';
import { formatStudyDuration } from '@/services/schedule.service';
import { parseTimestampToSeconds } from '@/services/transcript.service';
import type {
  CourseTopic,
  ScheduleSessionItem,
  StudySchedule,
  TranscriptSegment,
} from '@/types/course';

export interface ChapterSidebarProps {
  topics: CourseTopic[];
  schedule?: StudySchedule | null;
  completedTopicIds: string[];
  activeTopicId: string | null;
  transcriptSegments: TranscriptSegment[];
  updatingTopicId: string | null;
  canToggleCompletion: boolean;
  onSelectTopic: (topic: CourseTopic) => void;
  onSeekToSeconds: (seconds: number, topicId: string) => void;
  onToggleCompletion: (topicId: string) => void;
}

const isValidTimestamp = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

/**
 * Resolves a real timestamp for a subtopic if present:
 * 1. Explicit leading timestamp inside the subtopic string (e.g. "05:12 Core concept").
 * 2. Matching real transcript segment inside the parent topic's time range.
 * Returns undefined if no reliable timestamp exists (never fakes or defaults to 0).
 */
export const resolveSubtopicTimestamp = (
  subtopic: string,
  topic: CourseTopic,
  transcriptSegments: TranscriptSegment[],
): number | undefined => {
  const leading = subtopic.trim().match(/^[\[(]?(\d{1,2}:\d{2}(?::\d{2})?)[\])]?\b/);
  if (leading) {
    const parsed = parseTimestampToSeconds(leading[1]);
    if (isValidTimestamp(parsed)) return parsed;
  }

  if (!transcriptSegments.length) return undefined;

  const cleanNeedle = subtopic
    .replace(/…$/, '')
    .trim()
    .toLowerCase();
  if (cleanNeedle.length < 4) return undefined;

  const match = transcriptSegments.find((seg) => {
    if (!isValidTimestamp(seg.startSeconds)) return false;
    if (isValidTimestamp(topic.startSeconds) && seg.startSeconds < topic.startSeconds - 2) {
      return false;
    }
    if (isValidTimestamp(topic.endSeconds) && seg.startSeconds > topic.endSeconds + 2) {
      return false;
    }
    return seg.text.toLowerCase().includes(cleanNeedle.slice(0, 28));
  });

  return match?.startSeconds;
};

interface GroupedDay {
  dayNumber: number;
  dayLabel: string;
  totalMinutes: number;
  items: Array<{
    topic: CourseTopic;
    session?: ScheduleSessionItem;
    key: string;
    displayTitle: string;
    subtopics: string[];
    displayIndex: number;
  }>;
}

export const ChapterSidebar: React.FC<ChapterSidebarProps> = ({
  topics,
  schedule,
  completedTopicIds,
  activeTopicId,
  transcriptSegments,
  updatingTopicId,
  canToggleCompletion,
  onSelectTopic,
  onSeekToSeconds,
  onToggleCompletion,
}) => {
  const [noTimestampNotice, setNoTimestampNotice] = React.useState<string | null>(null);

  const groupedDays = React.useMemo<GroupedDay[]>(() => {
    const topicById = new Map(topics.map((t) => [t.id, t]));
    const usedTopicIds = new Set<string>();

    if (schedule?.days?.length) {
      const days: GroupedDay[] = [];
      let runningIdx = 0;

      for (const day of schedule.days) {
        const items: GroupedDay['items'] = [];
        for (const s of day.sessions) {
          const topic = topicById.get(s.topicId);
          if (!topic) continue;
          usedTopicIds.add(topic.id);
          runningIdx += 1;
          items.push({
            topic,
            session: s,
            key: s.partIndex ? `${s.topicId}-p${s.partIndex}` : s.topicId,
            displayTitle: s.partIndex ? s.topicTitle : topic.title,
            subtopics: s.subtopics ?? topic.subtopics,
            displayIndex: runningIdx,
          });
        }
        if (items.length > 0) {
          days.push({
            dayNumber: day.dayNumber,
            dayLabel: day.dayLabel,
            totalMinutes: day.totalMinutes,
            items,
          });
        }
      }

      // Backward safety: append any unscheduled topics without dropping them.
      const unscheduled = topics.filter((t) => !usedTopicIds.has(t.id));
      if (unscheduled.length > 0) {
        days.push({
          dayNumber: days.length + 1,
          dayLabel: 'Additional',
          totalMinutes: unscheduled.reduce((sum, t) => sum + t.estimatedDurationMinutes, 0),
          items: unscheduled.map((topic) => {
            runningIdx += 1;
            return {
              topic,
              key: topic.id,
              displayTitle: topic.title,
              subtopics: topic.subtopics,
              displayIndex: runningIdx,
            };
          }),
        });
      }

      if (days.length > 0) return days;
    }

    // Fallback when an older enrollment has no saved schedule.
    return [
      {
        dayNumber: 1,
        dayLabel: 'Course outline',
        totalMinutes: topics.reduce((sum, t) => sum + t.estimatedDurationMinutes, 0),
        items: topics.map((topic, idx) => ({
          topic,
          key: topic.id,
          displayTitle: topic.title,
          subtopics: topic.subtopics,
          displayIndex: idx + 1,
        })),
      },
    ];
  }, [topics, schedule]);

  const handleTopicClick = (topic: CourseTopic) => {
    setNoTimestampNotice(null);
    onSelectTopic(topic);
    if (isValidTimestamp(topic.startSeconds)) {
      onSeekToSeconds(topic.startSeconds, topic.id);
    } else {
      setNoTimestampNotice(`"${topic.title}" does not have a source timestamp yet.`);
    }
  };

  const handleSubtopicClick = (subtopic: string, topic: CourseTopic) => {
    setNoTimestampNotice(null);
    onSelectTopic(topic);
    const ts = resolveSubtopicTimestamp(subtopic, topic, transcriptSegments);
    if (isValidTimestamp(ts)) {
      onSeekToSeconds(ts, topic.id);
    } else {
      setNoTimestampNotice(`No exact timestamp available for "${subtopic}".`);
    }
  };

  return (
    <aside
      aria-label="Course chapters and study plan"
      className="card flex flex-col overflow-hidden lg:max-h-[calc(100vh-120px)]"
    >
      <div className="flex items-center justify-between gap-2 px-4 py-3.5 border-b border-border bg-paper-white shrink-0">
        <div className="min-w-0">
          <h2 className="text-[15px] font-medium text-ink-black">Study plan & chapters</h2>
          <p className="text-[12px] text-ink-black-3">
            {completedTopicIds.length} of {topics.length} completed · {groupedDays.length} day
            {groupedDays.length !== 1 ? 's' : ''}
          </p>
        </div>
        <span className="font-mono text-[12px] text-ink-black-4 tabular-nums">
          {topics.length > 0 ? Math.round((completedTopicIds.length / topics.length) * 100) : 0}%
        </span>
      </div>

      {noTimestampNotice && (
        <div
          role="status"
          className="px-4 py-2 text-[12px] text-ink-black-3 bg-paper-white-3 border-b border-border flex items-center justify-between gap-2 shrink-0"
        >
          <span className="truncate">{noTimestampNotice}</span>
          <button
            type="button"
            onClick={() => setNoTimestampNotice(null)}
            className="text-ink-black hover:text-ink-black-4 shrink-0"
            aria-label="Dismiss notice"
          >
            ×
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto">
        {groupedDays.map((day) => {
          const uniqueDayTopicIds = Array.from(new Set(day.items.map((i) => i.topic.id)));
          const dayDoneCount = uniqueDayTopicIds.filter((id) => completedTopicIds.includes(id)).length;
          const dayComplete = uniqueDayTopicIds.length > 0 && dayDoneCount === uniqueDayTopicIds.length;

          return (
            <div key={day.dayNumber} className="border-b border-border last:border-b-0">
              {/* Day header */}
              <div className="sticky top-0 z-10 flex items-center justify-between gap-2 px-4 py-2.5 bg-paper-white-5 border-b border-border/80">
                <div className="min-w-0 flex items-center gap-2">
                  <span className="text-[12px] font-medium text-ink-black">
                    Day {day.dayNumber}
                  </span>
                  <span className="text-[12px] text-ink-black-3 truncate">· {day.dayLabel}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0 text-[11px]">
                  <span className="font-mono text-ink-black-3 tabular-nums">
                    {day.items.length} seg{day.items.length !== 1 ? 's' : ''}
                  </span>
                  <span className="font-mono text-ink-black-4 tabular-nums">
                    {formatStudyDuration(day.totalMinutes)}
                  </span>
                  <Badge variant={dayComplete ? 'success' : 'neutral'} className="text-[10px] px-2 py-0">
                    {dayComplete ? 'Done' : `${dayDoneCount}/${uniqueDayTopicIds.length}`}
                  </Badge>
                </div>
              </div>

              {/* Day segments */}
              <div className="divide-y divide-border/70">
                {day.items.map(({ topic, key, displayTitle, subtopics, displayIndex }) => {
                  const isActive = activeTopicId === topic.id;
                  const isDone = completedTopicIds.includes(topic.id);
                  const hasStart = isValidTimestamp(topic.startSeconds);
                  const startLabel = hasStart ? formatTimestamp(topic.startSeconds) : '';
                  const endLabel = isValidTimestamp(topic.endSeconds) ? formatTimestamp(topic.endSeconds) : '';

                  return (
                    <div
                      key={key}
                      className={cn(
                        'transition-colors duration-150',
                        isActive ? 'bg-paper-white-3' : 'bg-paper-white hover:bg-paper-white-5',
                      )}
                    >
                      <div className="flex items-start gap-2.5 p-3.5">
                        <button
                          type="button"
                          onClick={() => onToggleCompletion(topic.id)}
                          disabled={!canToggleCompletion || updatingTopicId === topic.id}
                          aria-label={isDone ? `Mark "${topic.title}" incomplete` : `Mark "${topic.title}" complete`}
                          className={cn(
                            'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors',
                            isDone
                              ? 'bg-ink-black-4 border-ink-black-4 text-paper-white'
                              : 'bg-paper-white border-border-strong text-transparent hover:border-ink-black-4',
                            !canToggleCompletion && 'opacity-50 cursor-not-allowed',
                          )}
                        >
                          <Check className="h-3 w-3" strokeWidth={2.5} />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleTopicClick(topic)}
                          className="flex-1 min-w-0 text-left group"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-ink-black-3">
                              {isActive && <Play className="h-3 w-3 text-ink-black-4 fill-ink-black-4" />}
                              {String(displayIndex).padStart(2, '0')}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {hasStart ? (
                                <span className="font-mono text-[11px] text-ink-black-4 bg-highlighter-yellow/70 px-1.5 py-0.5 rounded-[6px] tabular-nums">
                                  {startLabel}
                                  {endLabel ? `–${endLabel}` : ''}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[11px] text-ink-black-3">
                                  <Clock className="h-3 w-3" />
                                  {topic.estimatedDurationMinutes}m
                                </span>
                              )}
                            </div>
                          </div>

                          <p
                            className={cn(
                              'mt-1 text-[14px] leading-snug',
                              isActive ? 'font-medium text-ink-black' : 'font-normal text-ink-black group-hover:text-ink-black-4',
                              isDone && !isActive && 'text-ink-black-3 line-through',
                            )}
                          >
                            {displayTitle}
                          </p>
                        </button>
                      </div>

                      {subtopics.length > 0 && (
                        <ul className="pl-12 pr-3.5 pb-3 space-y-1">
                          {subtopics.map((sub, subIdx) => {
                            const subTs = resolveSubtopicTimestamp(sub, topic, transcriptSegments);
                            const hasSubTs = isValidTimestamp(subTs);

                            return (
                              <li key={subIdx}>
                                <button
                                  type="button"
                                  onClick={() => handleSubtopicClick(sub, topic)}
                                  className="w-full flex items-center justify-between gap-2 rounded-[10px] px-2.5 py-1.5 text-left text-[12px] text-ink-black-3 hover:bg-paper-white hover:text-ink-black transition-colors"
                                >
                                  <span className="truncate">{sub}</span>
                                  {hasSubTs ? (
                                    <span className="font-mono text-[11px] text-ink-black-4 shrink-0 tabular-nums">
                                      {formatTimestamp(subTs)}
                                    </span>
                                  ) : (
                                    <span className="text-[11px] text-ink-black-3/60 shrink-0">—</span>
                                  )}
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
};
