export type Theme = 'light' | 'dark';

export interface User {
  id: string;
  email: string;
  full_name?: string;
  avatar_url?: string;
  created_at: string;
}

export interface Course {
  id: string;
  user_id: string;
  title: string;
  description?: string;
  youtube_url?: string;
  total_topics?: number;
  current_topic_index?: number;
  is_completed?: boolean;
  created_at: string;
  updated_at: string;
}

export interface Topic {
  id: string;
  course_id: string;
  title: string;
  description?: string;
  order_index: number;
  duration_minutes?: number;
  is_completed?: boolean;
  created_at: string;
}

export interface LearningSession {
  id: string;
  user_id: string;
  course_id: string;
  topic_id?: string;
  started_at: string;
  completed_at?: string;
  duration_minutes?: number;
  assessment_score?: number;
}

export interface AuthState {
  user: User | null;
  loading: boolean;
  authenticated: boolean;
}

export interface PaginationParams {
  page?: number;
  limit?: number;
}

export interface ApiResponse<T> {
  data: T | null;
  error: string | null;
  success: boolean;
}
