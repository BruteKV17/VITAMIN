import * as React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Search, Clock, AlertCircle, Trash2 } from 'lucide-react';
import { Input } from '@/components/common/Input';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { ProgressBar } from '@/components/common/ProgressBar';
import { Skeleton, SkeletonText } from '@/components/common/Skeleton';
import { ConfirmationDialog } from '@/components/common/ConfirmationDialog';
import { EmptyCoursesState } from '@/components/common/EmptyState';
import { PageContainer } from '@/components/common/PageContainer';
import { CourseThumbnail } from '@/components/course/CourseThumbnail';
import {
  deleteCourseAndData,
  getUserCourses,
  getUserEnrollments,
} from '@/services/course.service';
import { useAuth } from '@/hooks/useAuth';
import type { CourseDocument, EnrollmentDocument } from '@/types/course';

export const CoursesPage: React.FC = () => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') || '';
  const [query, setQuery] = React.useState(initialQuery);
  const [courses, setCourses] = React.useState<CourseDocument[]>([]);
  const [enrollmentMap, setEnrollmentMap] = React.useState<Record<string, EnrollmentDocument>>({});
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [courseToDelete, setCourseToDelete] = React.useState<CourseDocument | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  React.useEffect(() => {
    setQuery(searchParams.get('q') || '');
  }, [searchParams]);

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
        const map: Record<string, EnrollmentDocument> = {};
        for (const e of userEnrollments) {
          map[e.courseId] = e;
        }
        setCourses(userCourses);
        setEnrollmentMap(map);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load courses from Firestore.');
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

  const handleQueryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = e.target.value;
    setQuery(next);
    if (next.trim()) {
      setSearchParams({ q: next }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  const handleConfirmDelete = async () => {
    if (!user || !courseToDelete || deleting) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteCourseAndData({ uid: user.uid, courseId: courseToDelete.id });
      setCourses((prev) => prev.filter((c) => c.id !== courseToDelete.id));
      setEnrollmentMap((prev) => {
        const next = { ...prev };
        delete next[courseToDelete.id];
        return next;
      });
      setCourseToDelete(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete course.');
      setCourseToDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  const normalizedQuery = query.trim().toLowerCase();
  const filteredCourses = normalizedQuery
    ? courses.filter(
        (c) =>
          c.title.toLowerCase().includes(normalizedQuery) ||
          c.description.toLowerCase().includes(normalizedQuery) ||
          c.videoId.toLowerCase().includes(normalizedQuery),
      )
    : courses;

  return (
    <PageContainer>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <h1 className="text-[30px] sm:text-[36px] font-normal tracking-[-0.025em] leading-[1.1] text-ink-black">
            Your courses
          </h1>
          <p className="mt-1.5 text-[15px] text-ink-black-3">
            Manage your active and scheduled learning journeys.
          </p>
        </div>
        <Button variant="primary" asChild className="self-start sm:self-auto">
          <Link to="/courses/create">
            <Plus className="h-4 w-4" />
            Create course
          </Link>
        </Button>
      </div>

      <div className="mb-6 max-w-md">
        <Input
          type="search"
          value={query}
          onChange={handleQueryChange}
          placeholder="Search your courses…"
          aria-label="Search your courses"
          leftIcon={<Search className="h-4 w-4" />}
        />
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

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="card p-4 space-y-4">
              <Skeleton width="100%" height="160px" />
              <Skeleton width="70%" height="20px" />
              <SkeletonText lines={2} />
            </div>
          ))}
        </div>
      ) : filteredCourses.length === 0 ? (
        <EmptyCoursesState
          title={query.trim() ? `No courses matching "${query.trim()}"` : 'No courses yet'}
          description={
            query.trim()
              ? 'Try a different search term or create a new course from a YouTube URL.'
              : 'Paste a YouTube video URL to build your first daily study plan.'
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCourses.map((course) => {
            const enrollment = enrollmentMap[course.id];
            const totalTopics = course.topics.length;
            const completedCount = enrollment?.completedTopicIds.length ?? 0;
            const pct = totalTopics > 0 ? Math.round((completedCount / totalTopics) * 100) : 0;
            const isOwner = Boolean(user && course.createdBy === user.uid);

            return (
              <div key={course.id} className="card-hover p-4 flex flex-col gap-3.5">
                <Link to={`/courses/${course.id}`} className="block space-y-3 flex-1 min-w-0">
                  <CourseThumbnail
                    videoId={course.videoId}
                    title={course.title}
                    thumbnailUrl={course.thumbnailUrl}
                  />

                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-[16px] font-medium text-ink-black leading-snug line-clamp-2">
                        {course.title}
                      </h2>
                      <Badge variant={enrollment?.status === 'completed' ? 'success' : 'neutral'}>
                        {enrollment?.status === 'completed' ? 'Done' : 'Active'}
                      </Badge>
                    </div>
                    {course.description && (
                      <p className="text-[13px] text-ink-black-3 line-clamp-2 leading-relaxed">
                        {course.description}
                      </p>
                    )}
                  </div>
                </Link>

                <div className="space-y-2.5 pt-2.5 border-t border-border">
                  <div className="flex items-center justify-between gap-2 text-[12px] text-ink-black-3">
                    <span>
                      {completedCount}/{totalTopics} segments
                    </span>
                    <div className="flex items-center gap-2">
                      {enrollment?.schedule && (
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Clock className="h-3 w-3" />
                          {enrollment.schedule.totalStudyDays}d plan
                        </span>
                      )}
                      {isOwner && (
                        <button
                          type="button"
                          onClick={() => setCourseToDelete(course)}
                          aria-label={`Delete course ${course.title}`}
                          title="Delete course"
                          className="rounded-lg p-1 text-ink-black-3 hover:text-error hover:bg-[#faf0ef] transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <ProgressBar value={pct} size="sm" showLabel={false} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmationDialog
        isOpen={Boolean(courseToDelete)}
        title="Delete course?"
        description={
          courseToDelete
            ? `This will permanently remove "${courseToDelete.title}" and your private progress/schedule for it. This action cannot be undone.`
            : undefined
        }
        confirmLabel={deleting ? 'Deleting…' : 'Delete course'}
        cancelLabel="Cancel"
        confirmVariant="danger"
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!deleting) setCourseToDelete(null);
        }}
      />
    </PageContainer>
  );
};
