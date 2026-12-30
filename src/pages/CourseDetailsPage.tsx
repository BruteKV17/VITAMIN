import * as React from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink, BookOpen, AlertCircle, Plus } from 'lucide-react';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { ProgressBar } from '@/components/common/ProgressBar';
import { EmptyState } from '@/components/common/EmptyState';
import { Skeleton, SkeletonText } from '@/components/common/Skeleton';
import { PageContainer } from '@/components/common/PageContainer';
import { YouTubePlayer, type YouTubePlayerHandle } from '@/components/course/YouTubePlayer';
import { ChapterSidebar } from '@/components/course/ChapterSidebar';
import { LearningTabs } from '@/components/course/LearningTabs';
import {
  getCourseById,
  getEnrollmentForCourse,
  toggleTopicCompletion,
  updateEnrollmentSchedule,
} from '@/services/course.service';
import { generateStudySchedule } from '@/services/schedule.service';
import { retrieveTranscript } from '@/services/transcript.service';
import { useAuth } from '@/hooks/useAuth';
import type {
  CourseDocument,
  CourseTopic,
  EnrollmentDocument,
  TranscriptSegment,
} from '@/types/course';

const findActiveTopicByTime = (topics: CourseTopic[], currentTime: number): CourseTopic | null => {
  if (!topics.length) return null;
  let candidate: CourseTopic | null = null;
  for (const topic of topics) {
    if (typeof topic.startSeconds !== 'number' || !Number.isFinite(topic.startSeconds)) {
      continue;
    }
    if (
      typeof topic.endSeconds === 'number' &&
      Number.isFinite(topic.endSeconds) &&
      currentTime >= topic.startSeconds &&
      currentTime < topic.endSeconds
    ) {
      return topic;
    }
    if (currentTime >= topic.startSeconds) {
      candidate = topic;
    }
  }
  return candidate;
};

export const CourseDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const playerRef = React.useRef<YouTubePlayerHandle>(null);

  const [course, setCourse] = React.useState<CourseDocument | null>(null);
  const [enrollment, setEnrollment] = React.useState<EnrollmentDocument | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [updatingTopicId, setUpdatingTopicId] = React.useState<string | null>(null);

  // Playback & active topic state (does not recreate the YouTube player)
  const [currentTime, setCurrentTime] = React.useState(0);
  const [selectedTopicId, setSelectedTopicId] = React.useState<string | null>(null);

  // Cached transcript segments fetched on demand when opening the Transcript tab
  const [transcriptSegments, setTranscriptSegments] = React.useState<TranscriptSegment[]>([]);
  const [transcriptLoading, setTranscriptLoading] = React.useState(false);
  const [transcriptError, setTranscriptError] = React.useState<string | null>(null);
  const transcriptAbortRef = React.useRef<AbortController | null>(null);

  React.useEffect(() => {
    let active = true;
    const load = async () => {
      if (!id || !user) {
        if (active) setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      setTranscriptSegments([]);
      setTranscriptError(null);
      setCurrentTime(0);
      try {
        const [courseData, enrollmentData] = await Promise.all([
          getCourseById(id),
          getEnrollmentForCourse(user.uid, id),
        ]);
        if (!active) return;
        setCourse(courseData);
        setEnrollment(enrollmentData);
        setSelectedTopicId(courseData?.topics[0]?.id ?? null);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : 'Failed to load course details from Firestore.',
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
      transcriptAbortRef.current?.abort();
    };
  }, [id, user]);

  const handleTimeUpdate = React.useCallback(
    (seconds: number) => {
      setCurrentTime(seconds);
      if (course?.topics.length) {
        const matched = findActiveTopicByTime(course.topics, seconds);
        if (matched) {
          setSelectedTopicId((prev) => (prev === matched.id ? prev : matched.id));
        }
      }
    },
    [course],
  );

  const handleSeekToSeconds = React.useCallback((seconds: number, topicId?: string) => {
    if (topicId) setSelectedTopicId(topicId);
    playerRef.current?.seekTo(seconds, true);
  }, []);

  const handleSelectTopic = React.useCallback((topic: CourseTopic) => {
    setSelectedTopicId(topic.id);
  }, []);

  const handleToggleTopic = async (topicId: string) => {
    if (!user || !course || !enrollment) return;
    setUpdatingTopicId(topicId);
    try {
      const updated = await toggleTopicCompletion({
        uid: user.uid,
        enrollmentId: enrollment.id,
        completedTopicIds: enrollment.completedTopicIds,
        topicId,
        validTopicIds: course.topics.map((t) => t.id),
      });
      setEnrollment(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update topic progress.');
    } finally {
      setUpdatingTopicId(null);
    }
  };

  const handleRecalculateSchedule = React.useCallback(
    async (dailyStudyMinutes: number) => {
      if (!user || !course || !enrollment) return;
      const prevPrefs = enrollment.schedule?.preferences;
      const newSchedule = generateStudySchedule(course.topics, {
        dailyStudyMinutes,
        studyDaysPerWeek: prevPrefs?.studyDaysPerWeek ?? 5,
        studyDays: prevPrefs?.studyDays?.length
          ? prevPrefs.studyDays
          : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
        schedulingPreference: prevPrefs?.schedulingPreference ?? 'fixed',
        ...(prevPrefs?.targetCompletionDays
          ? { targetCompletionDays: prevPrefs.targetCompletionDays }
          : {}),
      });
      const updated = await updateEnrollmentSchedule({
        uid: user.uid,
        enrollmentId: enrollment.id,
        schedule: newSchedule,
      });
      setEnrollment(updated);
    },
    [user, course, enrollment],
  );

  const handleRequestTranscript = React.useCallback(async () => {
    if (!course || !user || transcriptLoading) return;
    transcriptAbortRef.current?.abort();
    const controller = new AbortController();
    transcriptAbortRef.current = controller;

    setTranscriptLoading(true);
    setTranscriptError(null);
    try {
      const idToken = await user.getIdToken().catch(() => null);
      const res = await retrieveTranscript({
        videoId: course.videoId,
        canonicalUrl: course.sourceUrl,
        idToken,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (res.available && res.segments.length > 0) {
        setTranscriptSegments(res.segments);
      } else {
        setTranscriptError(res.reason || "Vitamin couldn't load the transcript for this video.");
      }
    } catch {
      if (!controller.signal.aborted) {
        setTranscriptError("Vitamin couldn't load the transcript for this video.");
      }
    } finally {
      if (!controller.signal.aborted) {
        setTranscriptLoading(false);
      }
    }
  }, [course, user, transcriptLoading]);

  if (loading) {
    return (
      <PageContainer>
        <div className="space-y-5">
          <Skeleton width="160px" height="18px" />
          <Skeleton width="55%" height="32px" />
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.55fr)_minmax(310px,1fr)] gap-5">
            <Skeleton width="100%" height="360px" />
            <div className="card p-5 space-y-4">
              <SkeletonText lines={5} />
            </div>
          </div>
        </div>
      </PageContainer>
    );
  }

  if (error) {
    return (
      <PageContainer>
        <Link
          to="/courses"
          className="inline-flex items-center gap-1.5 text-[14px] font-medium text-ink-black-3 hover:text-ink-black transition-colors mb-6"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to courses
        </Link>
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-control border border-error/25 bg-[#faf0ef] p-4 text-[14px] text-error"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      </PageContainer>
    );
  }

  if (!course) {
    return (
      <PageContainer>
        <div className="mb-8">
          <Link
            to="/courses"
            className="inline-flex items-center gap-1.5 text-[14px] font-medium text-ink-black-3 hover:text-ink-black transition-colors mb-4"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to courses
          </Link>
          <h1 className="text-[30px] sm:text-[36px] font-normal tracking-[-0.025em] leading-[1.1] text-ink-black">
            Course not found
          </h1>
        </div>
        <EmptyState
          icon={<BookOpen className="h-5 w-5" strokeWidth={1.75} />}
          title="We could not find this course"
          description="It may have been deleted or belongs to another account."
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
  }

  const completedIds = enrollment?.completedTopicIds ?? [];
  const totalTopics = course.topics.length;
  const progressPct = totalTopics > 0 ? Math.round((completedIds.length / totalTopics) * 100) : 0;
  const activeTopic =
    course.topics.find((t) => t.id === selectedTopicId) ?? course.topics[0] ?? null;

  const externalVideoUrl =
    course.sourceUrl || (course.videoId ? `https://www.youtube.com/watch?v=${course.videoId}` : '');

  return (
    <PageContainer className="py-5 sm:py-6">
      {/* Compact Header */}
      <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <Link
            to="/courses"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-black-3 hover:text-ink-black transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to courses
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[22px] sm:text-[26px] font-medium tracking-[-0.02em] leading-[1.2] text-ink-black truncate">
              {course.title}
            </h1>
            {enrollment?.status === 'completed' && <Badge variant="success">Completed</Badge>}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-ink-black-3">
            {course.instructorName && <span>{course.instructorName}</span>}
            {course.instructorName && activeTopic && <span>·</span>}
            {activeTopic && (
              <span className="truncate">
                Playing: <strong className="font-medium text-ink-black">{activeTopic.title}</strong>
              </span>
            )}
          </div>
        </div>

        <div className="w-full sm:w-48 shrink-0">
          <ProgressBar
            value={progressPct}
            label={`${completedIds.length}/${totalTopics} completed`}
            size="sm"
          />
        </div>
      </div>

      {/* Video-First Workspace: ~60% Player + ~40% Chapters on Desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.55fr)_minmax(310px,1fr)] gap-5 items-start">
        {/* Left Column: Persistent Player + External Link + Learning Tabs */}
        <div className="min-w-0 space-y-4">
          <div className="space-y-2">
            <YouTubePlayer
              ref={playerRef}
              videoId={course.videoId}
              title={course.title}
              sourceUrl={externalVideoUrl}
              onTimeUpdate={handleTimeUpdate}
            />

            {externalVideoUrl && (
              <div className="flex items-center justify-between gap-2 px-1">
                <a
                  href={externalVideoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[13px] text-ink-black-3 hover:text-ink-black transition-colors"
                >
                  <span>Watch original video on YouTube</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <span className="font-mono text-[11px] text-ink-black-3/80 hidden sm:inline">
                  {course.videoId}
                </span>
              </div>
            )}
          </div>

          {/* Mobile Chapter Navigation (between player and tabs) */}
          <div className="lg:hidden">
            <ChapterSidebar
              topics={course.topics}
              schedule={enrollment?.schedule}
              completedTopicIds={completedIds}
              activeTopicId={activeTopic?.id ?? null}
              transcriptSegments={transcriptSegments}
              updatingTopicId={updatingTopicId}
              canToggleCompletion={Boolean(enrollment)}
              onSelectTopic={handleSelectTopic}
              onSeekToSeconds={handleSeekToSeconds}
              onToggleCompletion={(topicId) => void handleToggleTopic(topicId)}
            />
          </div>

          {/* Learning Material Tabs (switching tabs never recreates the player) */}
          <LearningTabs
            course={course}
            enrollment={enrollment}
            activeTopic={activeTopic}
            currentTime={currentTime}
            transcriptSegments={transcriptSegments}
            transcriptLoading={transcriptLoading}
            transcriptError={transcriptError}
            onRequestTranscript={() => void handleRequestTranscript()}
            onSeekToSeconds={(seconds) => handleSeekToSeconds(seconds)}
            onRecalculateSchedule={handleRecalculateSchedule}
          />
        </div>

        {/* Right Column (Desktop): Sticky Chapter Navigation */}
        <div className="hidden lg:block lg:sticky lg:top-20">
          <ChapterSidebar
            topics={course.topics}
            schedule={enrollment?.schedule}
            completedTopicIds={completedIds}
            activeTopicId={activeTopic?.id ?? null}
            transcriptSegments={transcriptSegments}
            updatingTopicId={updatingTopicId}
            canToggleCompletion={Boolean(enrollment)}
            onSelectTopic={handleSelectTopic}
            onSeekToSeconds={handleSeekToSeconds}
            onToggleCompletion={(topicId) => void handleToggleTopic(topicId)}
          />
        </div>
      </div>
    </PageContainer>
  );
};
