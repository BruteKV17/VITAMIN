import {
  addDoc,
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type Firestore,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firestore';
import type {
  CourseAnalysisResult,
  CourseDocument,
  EnrollmentDocument,
  ProcessingJobDocument,
  ProcessingStage,
  StudySchedule,
  TranscriptSourceType,
} from '@/types/course';

const requireDb = (): Firestore => {
  if (!db) {
    throw new Error('Firestore is not configured. Check your Firebase environment variables.');
  }
  return db;
};

const toIsoString = (value: unknown): string | null => {
  if (!value) return null;
  if (typeof value === 'string') return value;
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof (value as { toDate?: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return null;
};

const mapCourseDoc = (id: string, data: DocumentData): CourseDocument => ({
  id,
  title: data.title ?? 'Untitled course',
  description: data.description ?? '',
  ...(data.instructorName ? { instructorName: data.instructorName } : {}),
  sourceUrl: data.sourceUrl ?? '',
  videoId: data.videoId ?? '',
  ...(typeof data.durationSeconds === 'number' ? { durationSeconds: data.durationSeconds } : {}),
  topics: Array.isArray(data.topics) ? data.topics : [],
  transcriptSource: data.transcriptSource ?? 'unavailable',
  analysisSource: data.analysisSource ?? 'transcript_structure',
  processingStatus: data.processingStatus ?? 'ready',
  visibility: data.visibility ?? 'private',
  createdBy: data.createdBy ?? '',
  createdAt: toIsoString(data.createdAt),
  updatedAt: toIsoString(data.updatedAt),
});

const mapEnrollmentDoc = (id: string, data: DocumentData): EnrollmentDocument => ({
  id,
  courseId: data.courseId ?? id,
  courseTitle: data.courseTitle ?? 'Untitled course',
  videoId: data.videoId ?? '',
  schedule: data.schedule,
  completedTopicIds: Array.isArray(data.completedTopicIds) ? data.completedTopicIds : [],
  currentDay: typeof data.currentDay === 'number' ? data.currentDay : 1,
  status: data.status ?? 'active',
  startedAt: toIsoString(data.startedAt),
  updatedAt: toIsoString(data.updatedAt),
});

const mapJobDoc = (id: string, data: DocumentData): ProcessingJobDocument => ({
  id,
  uid: data.uid ?? '',
  ...(data.courseId ? { courseId: data.courseId } : {}),
  videoId: data.videoId ?? '',
  status: data.status ?? 'running',
  stage: data.stage ?? 'validating_url',
  ...(data.error ? { error: data.error } : {}),
  createdAt: toIsoString(data.createdAt),
  updatedAt: toIsoString(data.updatedAt),
});

/**
 * Checks if the authenticated user already created a course for the same YouTube video ID
 * to prevent duplicate processing and duplicate documents.
 */
export const findExistingCourseForUser = async (
  uid: string,
  videoId: string,
): Promise<CourseDocument | null> => {
  const database = requireDb();
  const q = query(
    collection(database, 'courses'),
    where('createdBy', '==', uid),
    where('videoId', '==', videoId),
  );
  const snapshot = await getDocs(q);
  if (snapshot.empty) return null;
  const first = snapshot.docs[0];
  return mapCourseDoc(first.id, first.data());
};

/**
 * Creates a persistent processing job document in `processingJobs/{jobId}`.
 */
export const createProcessingJob = async (
  uid: string,
  videoId: string,
  stage: ProcessingStage = 'validating_url',
): Promise<string> => {
  const database = requireDb();
  const ref = await addDoc(collection(database, 'processingJobs'), {
    uid,
    videoId,
    status: 'running',
    stage,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
};

/**
 * Updates a processing job document with the real current stage, error, or courseId.
 */
export const updateProcessingJob = async (
  jobId: string,
  updates: Partial<{
    status: 'running' | 'completed' | 'failed';
    stage: ProcessingStage;
    courseId: string;
    error: string | null;
  }>,
): Promise<void> => {
  const database = requireDb();
  const payload: Record<string, unknown> = {
    ...updates,
    updatedAt: serverTimestamp(),
  };
  if (updates.error === null) {
    payload.error = deleteField();
  }
  await updateDoc(doc(database, 'processingJobs', jobId), payload);
};

export const getProcessingJob = async (jobId: string): Promise<ProcessingJobDocument | null> => {
  const database = requireDb();
  const snap = await getDoc(doc(database, 'processingJobs', jobId));
  if (!snap.exists()) return null;
  return mapJobDoc(snap.id, snap.data());
};

/**
 * Saves the course document in `courses/{courseId}` and creates the user's private
 * enrollment in `users/{uid}/enrollments/{courseId}` (deterministic ID avoids duplicates).
 */
export const saveCourseAndEnrollment = async (params: {
  uid: string;
  sourceUrl: string;
  videoId: string;
  analysis: CourseAnalysisResult;
  transcriptSource: TranscriptSourceType;
  schedule: StudySchedule;
}): Promise<{ courseId: string; course: CourseDocument; enrollment: EnrollmentDocument }> => {
  const database = requireDb();
  const { uid, sourceUrl, videoId, analysis, transcriptSource, schedule } = params;

  const coursePayload = {
    title: analysis.title,
    description: analysis.description,
    ...(analysis.instructorName ? { instructorName: analysis.instructorName } : {}),
    sourceUrl,
    videoId,
    ...(typeof analysis.totalDurationSeconds === 'number'
      ? { durationSeconds: analysis.totalDurationSeconds }
      : {}),
    topics: analysis.topics,
    transcriptSource,
    analysisSource: analysis.analysisSource,
    processingStatus: 'ready' as const,
    visibility: 'private' as const,
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const courseRef = doc(collection(database, 'courses'));
  const courseId = courseRef.id;
  const enrollmentRef = doc(database, 'users', uid, 'enrollments', courseId);

  // Atomic batch write ensures a course and its private enrollment are never left
  // half-created if the network drops mid-save.
  const batch = writeBatch(database);
  batch.set(courseRef, coursePayload);
  batch.set(enrollmentRef, {
    courseId,
    courseTitle: analysis.title,
    videoId,
    schedule,
    completedTopicIds: [],
    currentDay: 1,
    status: 'active',
    startedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();

  const [courseSnap, enrollmentSnap] = await Promise.all([
    getDoc(courseRef),
    getDoc(enrollmentRef),
  ]);

  return {
    courseId,
    course: mapCourseDoc(courseId, courseSnap.data() ?? coursePayload),
    enrollment: mapEnrollmentDoc(courseId, enrollmentSnap.data() ?? {}),
  };
};

export const getCourseById = async (courseId: string): Promise<CourseDocument | null> => {
  const database = requireDb();
  const snap = await getDoc(doc(database, 'courses', courseId));
  if (!snap.exists()) return null;
  return mapCourseDoc(snap.id, snap.data());
};

export const getUserCourses = async (uid: string): Promise<CourseDocument[]> => {
  const database = requireDb();
  const q = query(collection(database, 'courses'), where('createdBy', '==', uid));
  const snapshot = await getDocs(q);
  const courses = snapshot.docs.map((d) => mapCourseDoc(d.id, d.data()));
  return courses.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
};

export const getUserEnrollments = async (uid: string): Promise<EnrollmentDocument[]> => {
  const database = requireDb();
  const snapshot = await getDocs(collection(database, 'users', uid, 'enrollments'));
  return snapshot.docs.map((d) => mapEnrollmentDoc(d.id, d.data()));
};

export const getEnrollmentForCourse = async (
  uid: string,
  courseId: string,
): Promise<EnrollmentDocument | null> => {
  const database = requireDb();
  const snap = await getDoc(doc(database, 'users', uid, 'enrollments', courseId));
  if (!snap.exists()) return null;
  return mapEnrollmentDoc(snap.id, snap.data());
};

export const toggleTopicCompletion = async (params: {
  uid: string;
  enrollmentId: string;
  completedTopicIds: string[];
  topicId: string;
  validTopicIds: string[];
}): Promise<EnrollmentDocument> => {
  const database = requireDb();
  const { uid, enrollmentId, completedTopicIds, topicId, validTopicIds } = params;
  if (!validTopicIds.includes(topicId)) {
    throw new Error(`Topic "${topicId}" does not belong to this course.`);
  }
  const validSet = new Set(validTopicIds);
  const sanitizedExisting = completedTopicIds.filter((id) => validSet.has(id));
  const exists = sanitizedExisting.includes(topicId);
  const nextCompleted = exists
    ? sanitizedExisting.filter((id) => id !== topicId)
    : [...sanitizedExisting, topicId];

  const status = validTopicIds.length > 0 && nextCompleted.length >= validTopicIds.length
    ? 'completed'
    : 'active';
  const ref = doc(database, 'users', uid, 'enrollments', enrollmentId);

  await updateDoc(ref, {
    completedTopicIds: nextCompleted,
    status,
    updatedAt: serverTimestamp(),
  });

  const updated = await getDoc(ref);
  return mapEnrollmentDoc(updated.id, updated.data() ?? {});
};

/**
 * Updates the student's study schedule inside their private enrollment document
 * when they change their daily study availability or preferences.
 */
export const updateEnrollmentSchedule = async (params: {
  uid: string;
  enrollmentId: string;
  schedule: StudySchedule;
}): Promise<EnrollmentDocument> => {
  const database = requireDb();
  const { uid, enrollmentId, schedule } = params;
  const ref = doc(database, 'users', uid, 'enrollments', enrollmentId);

  await updateDoc(ref, {
    schedule,
    updatedAt: serverTimestamp(),
  });

  const updated = await getDoc(ref);
  return mapEnrollmentDoc(updated.id, updated.data() ?? {});
};
