import * as React from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Calendar,
  TrendingUp,
  Plus,
  ArrowRight,
  Clock,
  AlertCircle,
} from 'lucide-react';
import { CourseThumbnail } from '@/components/course/CourseThumbnail';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { ProgressBar } from '@/components/common/ProgressBar';
import { Skeleton } from '@/components/common/Skeleton';
import { EmptyState, EmptyCoursesState } from '@/components/common/EmptyState';
import { PageContainer } from '@/components/common/PageContainer';
import { getUserCourses, getUserEnrollments } from '@/services/course.service';
import { useAuth } from '@/hooks/useAuth';
import type { CourseDocument, EnrollmentDocument } from '@/types/course';

export const DashboardPage: React.FC = () => {
  const { user, userProfile } = useAuth();
  const fullName = userProfile?.displayName || user?.displayName || '';
  const firstName = fullName.trim().split(/\s+/)[0];

  const [courses, setCourses] = React.useState<CourseDocument[]>([]);
  const [enrollments, setEnrollments] = React.useState<EnrollmentDocument[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    const load = async () => {
      if (!user) {
        if (active) setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const [userCourses, userEnrollments] = await Promise.all([
          getUserCourses(user.uid),
          getUserEnrollments(user.uid),
        ]);
        if (!active) return;
        setCourses(userCourses);
        setEnrollments(userEnrollments);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load dashboard data.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [user]);

  const enrollmentByCourseId = React.useMemo(() => {
    const map: Record<string, EnrollmentDocument> = {};
    for (const e of enrollments) {
      map[e.courseId] = e;
    }
    return map;
  }, [enrollments]);

  const totalCompletedTopics = enrollments.reduce(
    (sum, e) => sum + e.completedTopicIds.length,
    0,
  );
  const activeCoursesCount = courses.length;
  const totalScheduledDays = enrollments.reduce(
    (sum, e) => sum + (e.schedule?.totalStudyDays ?? 0),
    0,
  );

  return (
    <PageContainer>
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-[13px] font-medium text-ink-black-4 mb-1">Overview</p>
          <h1 className="text-[30px] sm:text-[36px] font-normal tracking-[-0.025em] leading-[1.1] text-ink-black">
            {firstName ? `Welcome back, ${firstName}` : 'Welcome back'}
          </h1>
          <p className="mt-1.5 text-[15px] text-ink-black-3">
            Your active courses and daily learning progress from Firestore.
          </p>
        </div>
        <Button variant="primary" asChild className="self-start sm:self-auto">
          <Link to="/courses/create">
            <Plus className="h-4 w-4" />
            New course
          </Link>
        </Button>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-2.5 rounded-control border border-error/25 bg-[#faf0ef] p-4 text-[14px] text-error"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Summary Stats — live Firestore counts */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mb-10">
        <div className="card p-5 flex items-center justify-between gap-4">
          <div>
            <p className="text-[13px] font-medium text-ink-black-3">Active courses</p>
            <p className="mt-1 text-[28px] font-normal tracking-[-0.02em] text-ink-black tabular-nums">
              {loading ? '…' : activeCoursesCount}
            </p>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-paper-white-3 text-ink-black-4">
            <BookOpen className="h-5 w-5" strokeWidth={1.75} />
          </div>
        </div>

        <div className="card p-5 flex items-center justify-between gap-4">
          <div>
            <p className="text-[13px] font-medium text-ink-black-3">Topics completed</p>
            <p className="mt-1 text-[28px] font-normal tracking-[-0.02em] text-ink-black tabular-nums">
              {loading ? '…' : totalCompletedTopics}
            </p>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-paper-white-3 text-ink-black-4">
            <TrendingUp className="h-5 w-5" strokeWidth={1.75} />
          </div>
        </div>

        <div className="card p-5 flex items-center justify-between gap-4">
          <div>
            <p className="text-[13px] font-medium text-ink-black-3">Scheduled study days</p>
            <p className="mt-1 text-[28px] font-normal tracking-[-0.02em] text-ink-black tabular-nums">
              {loading ? '…' : totalScheduledDays}
            </p>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-paper-white-3 text-ink-black-4">
            <Calendar className="h-5 w-5" strokeWidth={1.75} />
          </div>
        </div>
      </div>

      {/* Enrolled Courses */}
      <section className="mb-10">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-[20px] font-medium tracking-[-0.02em] text-ink-black">
            Today's plan
          </h2>
          <Link
            to="/courses"
            className="inline-flex items-center gap-1 text-[14px] font-medium text-ink-black-3 hover:text-ink-black transition-colors"
          >
            All courses
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {loading ? (
          <div className="space-y-3">
            <Skeleton width="100%" height="96px" />
            <Skeleton width="100%" height="96px" />
          </div>
        ) : courses.length === 0 ? (
          <EmptyCoursesState
            title="No courses created yet"
            description="Create your first course from a YouTube video URL to build a daily study plan."
          />
        ) : (
          <div className="space-y-3">
            {courses.slice(0, 4).map((course) => {
              const enrollment = enrollmentByCourseId[course.id];
              const totalTopics = course.topics.length;
              const completed = enrollment?.completedTopicIds.length ?? 0;
              const pct = totalTopics > 0 ? Math.round((completed / totalTopics) * 100) : 0;

              return (
                <Link
                  key={course.id}
                  to={`/courses/${course.id}`}
                  className="card-hover flex flex-col sm:flex-row sm:items-center gap-4 p-4"
                >
                  <div className="w-full sm:w-40 shrink-0">
                    <CourseThumbnail
                      videoId={course.videoId}
                      title={course.title}
                      thumbnailUrl={course.thumbnailUrl}
                    />
                  </div>
                  <div className="flex-1 min-w-0 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-[16px] font-medium text-ink-black truncate">
                          {course.title}
                        </h3>
                        <p className="text-[13px] text-ink-black-3">
                          {completed}/{totalTopics} segments completed
                          {enrollment?.schedule
                            ? ` · ${enrollment.schedule.totalStudyDays} day plan`
                            : ''}
                        </p>
                      </div>
                      <Badge
                        variant={enrollment?.status === 'completed' ? 'success' : 'default'}
                        className="shrink-0"
                      >
                        {enrollment?.status === 'completed' ? 'Completed' : 'In progress'}
                      </Badge>
                    </div>
                    <ProgressBar value={pct} label="Course progress" showLabel size="sm" />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Recent Activity */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-[20px] font-medium tracking-[-0.02em] text-ink-black">
            Recent activity
          </h2>
          <Link
            to="/analytics"
            className="text-[14px] font-medium text-ink-black-3 hover:text-ink-black transition-colors"
          >
            View analytics
          </Link>
        </div>

        <EmptyState
          icon={<Clock className="h-5 w-5" strokeWidth={1.75} />}
          title={
            totalCompletedTopics > 0
              ? `${totalCompletedTopics} topic${totalCompletedTopics !== 1 ? 's' : ''} completed across ${activeCoursesCount} course${activeCoursesCount !== 1 ? 's' : ''}`
              : 'No completed sessions yet'
          }
          description="Detailed session logs and quiz scores will appear here once assessments are connected."
        />
      </section>
    </PageContainer>
  );
};
