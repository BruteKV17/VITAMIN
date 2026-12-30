import * as React from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Clock,
  ExternalLink,
  Calendar,
  BookOpen,
  AlertCircle,
  Plus,
} from 'lucide-react';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { ProgressBar } from '@/components/common/ProgressBar';
import { EmptyState } from '@/components/common/EmptyState';
import { Skeleton, SkeletonText } from '@/components/common/Skeleton';
import { PageContainer } from '@/components/common/PageContainer';
import { cn } from '@/utils/cn';
import { formatTimestamp } from '@/utils/youtube';
import {
  getCourseById,
  getEnrollmentForCourse,
  toggleTopicCompletion,
} from '@/services/course.service';
import { useAuth } from '@/hooks/useAuth';
import type { CourseDocument, EnrollmentDocument } from '@/types/course';

export const CourseDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();

  const [course, setCourse] = React.useState<CourseDocument | null>(null);
  const [enrollment, setEnrollment] = React.useState<EnrollmentDocument | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [updatingTopicId, setUpdatingTopicId] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    const load = async () => {
      if (!id || !user) {
        if (active) setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const [courseData, enrollmentData] = await Promise.all([
          getCourseById(id),
          getEnrollmentForCourse(user.uid, id),
        ]);
        if (!active) return;
        setCourse(courseData);
        setEnrollment(enrollmentData);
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
    };
  }, [id, user]);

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

  if (loading) {
    return (
      <PageContainer>
        <div className="space-y-6">
          <Skeleton width="180px" height="20px" />
          <Skeleton width="60%" height="36px" />
          <div className="card p-6 space-y-4">
            <SkeletonText lines={3} />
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
  const completedCount = completedIds.length;
  const totalTopics = course.topics.length;
  const progressPct = totalTopics > 0 ? Math.round((completedCount / totalTopics) * 100) : 0;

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

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <Badge variant="default">
                {course.analysisSource === 'ai_backend' ? 'AI analyzed' : 'Transcript structure'}
              </Badge>
              <Badge variant="neutral">
                {course.transcriptSource === 'user_upload'
                  ? 'Uploaded transcript'
                  : course.transcriptSource === 'user_paste'
                    ? 'Pasted transcript'
                    : 'Authorized captions'}
              </Badge>
              {enrollment?.status === 'completed' && <Badge variant="success">Completed</Badge>}
            </div>
            <h1 className="text-[28px] sm:text-[36px] font-normal tracking-[-0.025em] leading-[1.1] text-ink-black">
              {course.title}
            </h1>
            {course.description && (
              <p className="mt-2 text-[15px] text-ink-black-3 max-w-2xl leading-relaxed">
                {course.description}
              </p>
            )}
          </div>

          {course.sourceUrl && (
            <Button variant="secondary" size="sm" asChild className="self-start sm:self-auto">
              <a href={course.sourceUrl} target="_blank" rel="noopener noreferrer">
                Open on YouTube
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </Button>
          )}
        </div>
      </div>

      {/* Progress summary */}
      <div className="card p-6 mb-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4 text-[14px] text-ink-black-3">
          <span>
            {completedCount} of {totalTopics} topics completed
          </span>
          {enrollment?.schedule && (
            <span className="font-mono text-[13px] text-ink-black-4">
              {enrollment.schedule.totalStudyDays} study day
              {enrollment.schedule.totalStudyDays !== 1 ? 's' : ''} ·{' '}
              {enrollment.schedule.totalMinutes} min total
            </span>
          )}
        </div>
        <ProgressBar value={progressPct} label="Overall progress" size="md" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Topics list */}
        <section className="lg:col-span-2 space-y-4">
          <h2 className="text-[20px] font-medium tracking-[-0.02em] text-ink-black">
            Topics ({totalTopics})
          </h2>

          <div className="space-y-3">
            {course.topics.map((topic, index) => {
              const isDone = completedIds.includes(topic.id);
              const startLabel = formatTimestamp(topic.startSeconds);
              const endLabel = formatTimestamp(topic.endSeconds);
              const hasTimeRange = Boolean(startLabel);

              return (
                <div
                  key={topic.id}
                  className="card p-4 sm:p-5 flex items-start gap-3.5 transition-colors hover:border-border-strong"
                >
                  <button
                    type="button"
                    onClick={() => void handleToggleTopic(topic.id)}
                    disabled={!enrollment || updatingTopicId === topic.id}
                    aria-label={isDone ? `Mark "${topic.title}" incomplete` : `Mark "${topic.title}" complete`}
                    className={cn(
                      'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-colors',
                      isDone
                        ? 'bg-ink-black-4 border-ink-black-4 text-paper-white'
                        : 'bg-paper-white-5 border-border-strong text-transparent hover:border-ink-black-4',
                    )}
                  >
                    <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                  </button>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p
                        className={cn(
                          'text-[15px] font-medium',
                          isDone ? 'text-ink-black-3 line-through' : 'text-ink-black',
                        )}
                      >
                        <span className="font-mono text-[12px] text-ink-black-3 mr-2">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        {topic.title}
                      </p>
                      <Badge variant={topic.difficulty === 'advanced' ? 'warning' : 'neutral'}>
                        {topic.difficulty}
                      </Badge>
                    </div>

                    {topic.description && (
                      <p className="text-[13px] leading-relaxed text-ink-black-3">
                        {topic.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-3 text-[12px] text-ink-black-3 pt-0.5">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {topic.estimatedDurationMinutes} min
                      </span>
                      {hasTimeRange && (
                        <span className="font-mono text-ink-black-4">
                          {startLabel}
                          {endLabel ? ` – ${endLabel}` : ''}
                        </span>
                      )}
                    </div>

                    {topic.subtopics.length > 0 && (
                      <ul className="pt-1.5 space-y-1 text-[13px] text-ink-black-3">
                        {topic.subtopics.map((sub, i) => (
                          <li key={i} className="truncate">
                            · {sub}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Study Schedule */}
        <aside className="space-y-4">
          <div className="card p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-ink-black-4" strokeWidth={1.75} />
              <h2 className="text-[16px] font-medium text-ink-black">Study schedule</h2>
            </div>

            {enrollment?.schedule?.days?.length ? (
              <div className="space-y-2.5">
                {enrollment.schedule.days.map((day) => (
                  <div
                    key={day.dayNumber}
                    className="rounded-control border border-border bg-paper-white-5 p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-[13px]">
                      <span className="font-medium text-ink-black">
                        Day {day.dayNumber} · {day.dayLabel}
                      </span>
                      <span className="font-mono text-[12px] text-ink-black-4 tabular-nums">
                        {day.totalMinutes}m
                      </span>
                    </div>
                    <ul className="space-y-1">
                      {day.sessions.map((s) => (
                        <li key={s.topicId} className="text-[12px] text-ink-black-3 truncate">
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
              <p className="text-[13px] text-ink-black-3">No schedule generated for this course.</p>
            )}
          </div>

          <div className="card-muted p-5 space-y-2.5 text-[13px]">
            <h3 className="text-[14px] font-medium text-ink-black">Course details</h3>
            {course.instructorName && (
              <div className="flex justify-between gap-2">
                <span className="text-ink-black-3">Instructor</span>
                <span className="text-ink-black font-medium truncate">{course.instructorName}</span>
              </div>
            )}
            <div className="flex justify-between gap-2">
              <span className="text-ink-black-3">Video ID</span>
              <code className="font-mono text-ink-black">{course.videoId}</code>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-ink-black-3">Visibility</span>
              <span className="text-ink-black capitalize">{course.visibility}</span>
            </div>
          </div>
        </aside>
      </div>
    </PageContainer>
  );
};
