export type TopicDifficulty = 'beginner' | 'intermediate' | 'advanced';

export type TranscriptSourceType =
  | 'user_upload'
  | 'user_paste'
  | 'authorized_provider'
  | 'speech_to_text'
  | 'unavailable';

export type TranscriptErrorCode =
  | 'TRANSCRIPT_UNAVAILABLE'
  | 'PROVIDER_UNAVAILABLE'
  | 'PROVIDER_TIMEOUT'
  | 'INVALID_TRANSCRIPT'
  | 'UNAUTHORIZED';

export interface YouTubeVideoMetadata {
  title: string;
  authorName?: string;
  thumbnailUrl?: string;
}

export type AnalysisSourceType = 'ai_backend' | 'transcript_structure';

export type ProcessingStage =
  | 'idle'
  | 'validating_url'
  | 'retrieving_transcript'
  | 'analyzing_topics'
  | 'generating_schedule'
  | 'saving_course'
  | 'completed'
  | 'failed';

export type CourseVisibility = 'private' | 'public';

export type EnrollmentStatus = 'active' | 'completed' | 'paused';

export type SchedulingPreference = 'fixed' | 'flexible';

export interface TranscriptSegment {
  text: string;
  startSeconds?: number;
  endSeconds?: number;
}

export interface TranscriptResult {
  available: boolean;
  source: TranscriptSourceType;
  segments: TranscriptSegment[];
  rawText: string;
  hasTimestamps: boolean;
  language?: string;
  errorCode?: TranscriptErrorCode;
  reason?: string;
  providerId?: string;
}

export interface TranscriptProviderContext {
  videoId: string;
  canonicalUrl?: string;
  userProvidedText?: string;
  uploadedFileName?: string;
  idToken?: string | null;
  timeoutMs?: number;
  pollTimeoutMs?: number;
  pollIntervalMs?: number;
  signal?: AbortSignal;
}

export interface TranscriptProvider {
  id: string;
  label: string;
  isConfigured: (ctx: TranscriptProviderContext) => boolean;
  fetch: (ctx: TranscriptProviderContext, signal: AbortSignal) => Promise<TranscriptResult>;
}

export interface CourseTopic {
  id: string;
  title: string;
  description: string;
  subtopics: string[];
  startSeconds?: number;
  endSeconds?: number;
  estimatedDurationMinutes: number;
  difficulty: TopicDifficulty;
  prerequisites: string[];
  orderIndex: number;
}

export interface CourseAnalysisResult {
  title: string;
  description: string;
  instructorName?: string;
  totalDurationSeconds?: number;
  topics: CourseTopic[];
  analysisSource: AnalysisSourceType;
}

export interface StudyPreferences {
  targetCompletionDays?: number;
  dailyStudyMinutes: number;
  studyDaysPerWeek: number;
  studyDays: string[]; // ['Mon', 'Tue', ...]
  schedulingPreference: SchedulingPreference;
}

export interface ScheduleSessionItem {
  topicId: string;
  topicTitle: string;
  orderIndex: number;
  videoMinutes: number;
  practiceMinutes: number;
  revisionMinutes: number;
  assessmentMinutes: number;
  totalMinutes: number;
  difficulty: TopicDifficulty;
  subtopics?: string[];
  partIndex?: number;
  partCount?: number;
}

export interface ScheduleDay {
  dayNumber: number;
  dayLabel: string; // e.g. 'Mon', or 'Flexible'
  sessions: ScheduleSessionItem[];
  segmentCount?: number;
  totalMinutes: number;
  includesAssessment: boolean;
  exceedsDailyBudget: boolean;
}

export interface StudySchedule {
  days: ScheduleDay[];
  totalStudyDays: number;
  totalMinutes: number;
  estimatedWeeks: number;
  preferences: StudyPreferences;
  generatedAt: string;
}

export interface CourseDocument {
  id: string;
  title: string;
  description: string;
  instructorName?: string;
  thumbnailUrl?: string;
  sourceUrl: string;
  videoId: string;
  durationSeconds?: number;
  topics: CourseTopic[];
  transcriptSource: TranscriptSourceType;
  analysisSource: AnalysisSourceType;
  processingStatus: 'processing' | 'ready' | 'failed';
  visibility: CourseVisibility;
  isDeleted?: boolean;
  createdBy: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface EnrollmentDocument {
  id: string;
  courseId: string;
  courseTitle: string;
  videoId: string;
  schedule: StudySchedule;
  completedTopicIds: string[];
  currentDay: number;
  status: EnrollmentStatus;
  startedAt: string | null;
  updatedAt: string | null;
}

export interface ProcessingJobDocument {
  id: string;
  uid: string;
  courseId?: string;
  videoId: string;
  status: 'running' | 'completed' | 'failed';
  stage: ProcessingStage;
  error?: string;
  createdAt: string | null;
  updatedAt: string | null;
}
