import type {
  CourseAnalysisResult,
  CourseTopic,
  TopicDifficulty,
  TranscriptResult,
} from '@/types/course';

const VALID_DIFFICULTIES: TopicDifficulty[] = ['beginner', 'intermediate', 'advanced'];

/**
 * Checks whether a secure server-side AI analysis endpoint is configured.
 * Private keys (e.g. GEMINI_API_KEY) must NEVER be placed in VITE_* env vars.
 */
export const hasConfiguredAnalysisBackend = (): boolean =>
  Boolean(import.meta.env.VITE_ANALYSIS_API_URL?.trim());

/**
 * Strictly validates structured course analysis payloads (from AI backend or local parser).
 * Rejects malformed responses rather than silently accepting corrupt data.
 */
export const validateCourseAnalysis = (raw: unknown): CourseAnalysisResult => {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Analysis response is not a valid JSON object.');
  }

  const obj = raw as Record<string, unknown>;

  if (typeof obj.title !== 'string' || !obj.title.trim()) {
    throw new Error('Analysis response is missing a valid course title.');
  }

  if (typeof obj.description !== 'string') {
    throw new Error('Analysis response is missing a valid course description.');
  }

  if (!Array.isArray(obj.topics) || obj.topics.length === 0) {
    throw new Error('Analysis response must contain at least one topic.');
  }

  const validatedTopics: CourseTopic[] = obj.topics.map((item, index) => {
    if (!item || typeof item !== 'object') {
      throw new Error(`Topic #${index + 1} is malformed.`);
    }
    const t = item as Record<string, unknown>;

    if (typeof t.title !== 'string' || !t.title.trim()) {
      throw new Error(`Topic #${index + 1} is missing a valid title.`);
    }

    const difficulty = VALID_DIFFICULTIES.includes(t.difficulty as TopicDifficulty)
      ? (t.difficulty as TopicDifficulty)
      : 'intermediate';

    const startSeconds =
      typeof t.startSeconds === 'number' && Number.isFinite(t.startSeconds) && t.startSeconds >= 0
        ? Math.floor(t.startSeconds)
        : undefined;

    const endSeconds =
      typeof t.endSeconds === 'number' && Number.isFinite(t.endSeconds) && t.endSeconds >= 0
        ? Math.floor(t.endSeconds)
        : undefined;

    if (startSeconds !== undefined && endSeconds !== undefined && endSeconds < startSeconds) {
      throw new Error(`Topic "${t.title}" has endSeconds (${endSeconds}) before startSeconds (${startSeconds}).`);
    }

    const duration =
      typeof t.estimatedDurationMinutes === 'number' &&
      Number.isFinite(t.estimatedDurationMinutes) &&
      t.estimatedDurationMinutes > 0
        ? Math.round(t.estimatedDurationMinutes)
        : startSeconds !== undefined && endSeconds !== undefined
          ? Math.max(1, Math.round((endSeconds - startSeconds) / 60))
          : 15;

    return {
      id: typeof t.id === 'string' && t.id.trim() ? t.id.trim() : `topic-${index + 1}`,
      title: t.title.trim(),
      description: typeof t.description === 'string' ? t.description.trim() : '',
      subtopics: Array.isArray(t.subtopics)
        ? t.subtopics.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).map((s) => s.trim())
        : [],
      ...(startSeconds !== undefined ? { startSeconds } : {}),
      ...(endSeconds !== undefined ? { endSeconds } : {}),
      estimatedDurationMinutes: duration,
      difficulty,
      prerequisites: Array.isArray(t.prerequisites)
        ? t.prerequisites.filter((p): p is string => typeof p === 'string' && p.trim().length > 0).map((p) => p.trim())
        : [],
      orderIndex: typeof t.orderIndex === 'number' ? t.orderIndex : index,
    };
  });

  const totalDurationSeconds =
    typeof obj.totalDurationSeconds === 'number' && Number.isFinite(obj.totalDurationSeconds) && obj.totalDurationSeconds > 0
      ? Math.round(obj.totalDurationSeconds)
      : undefined;

  return {
    title: obj.title.trim(),
    description: obj.description.trim(),
    ...(typeof obj.instructorName === 'string' && obj.instructorName.trim()
      ? { instructorName: obj.instructorName.trim() }
      : {}),
    ...(totalDurationSeconds !== undefined ? { totalDurationSeconds } : {}),
    topics: validatedTopics,
    analysisSource: obj.analysisSource === 'ai_backend' ? 'ai_backend' : 'transcript_structure',
  };
};

/**
 * Deterministic, transparent fallback when a real transcript is supplied
 * and no secure AI backend (`VITE_ANALYSIS_API_URL`) is configured yet.
 * Preserves actual source timestamps when present and never invents fake ones.
 */
export const analyzeTranscriptStructure = (params: {
  transcript: TranscriptResult;
  titleHint?: string;
  descriptionHint?: string;
  instructorHint?: string;
}): CourseAnalysisResult => {
  const { transcript, titleHint, descriptionHint, instructorHint } = params;
  const segments = transcript.segments;

  if (!segments.length) {
    throw new Error('Cannot analyze an empty transcript.');
  }

  // Group by explicit heading-like markers if present (e.g. "Chapter 1:", "Module 2:", "## ..."),
  // otherwise group segments into coherent sections based on reading length (~180 words per topic).
  const headingRegex = /^(?:#{1,3}\s+|(?:chapter|module|section|part|unit|lesson)\s+\d+[:.\-\s]*)/i;
  const groups: typeof segments[] = [];
  let currentGroup: typeof segments = [];
  let currentWords = 0;

  for (const seg of segments) {
    const words = seg.text.split(/\s+/).filter(Boolean).length;
    const isHeading = headingRegex.test(seg.text) && currentGroup.length > 0;
    const reachedTargetSize = currentWords >= 180 && currentGroup.length >= 2;

    if (isHeading || (!transcript.segments.some((s) => headingRegex.test(s.text)) && reachedTargetSize)) {
      groups.push(currentGroup);
      currentGroup = [];
      currentWords = 0;
    }

    currentGroup.push(seg);
    currentWords += words;
  }
  if (currentGroup.length > 0) {
    groups.push(currentGroup);
  }

  const topics: CourseTopic[] = groups.map((group, idx) => {
    const first = group[0];
    const last = group[group.length - 1];
    const combinedText = group.map((s) => s.text).join(' ').trim();
    const wordCount = combinedText.split(/\s+/).filter(Boolean).length;

    const firstLine = first.text.replace(/^#{1,3}\s+/, '').trim();
    const title = firstLine.length > 72 ? `${firstLine.slice(0, 69).trim()}…` : firstLine;
    const description =
      combinedText.length > 180 ? `${combinedText.slice(0, 177).trim()}…` : combinedText;

    const startSeconds = typeof first.startSeconds === 'number' ? Math.floor(first.startSeconds) : undefined;
    const endSeconds =
      typeof last.endSeconds === 'number'
        ? Math.floor(last.endSeconds)
        : typeof last.startSeconds === 'number' && last.startSeconds > (startSeconds ?? 0)
          ? Math.floor(last.startSeconds)
          : undefined;

    const estimatedDurationMinutes =
      startSeconds !== undefined && endSeconds !== undefined && endSeconds > startSeconds
        ? Math.max(5, Math.round((endSeconds - startSeconds) / 60))
        : Math.max(5, Math.round(wordCount / 140)); // ~140 wpm spoken pace estimate

    return {
      id: `topic-${idx + 1}`,
      title: title || `Section ${idx + 1}`,
      description,
      subtopics: group
        .slice(1, 4)
        .map((s) => (s.text.length > 64 ? `${s.text.slice(0, 61).trim()}…` : s.text)),
      ...(startSeconds !== undefined ? { startSeconds } : {}),
      ...(endSeconds !== undefined ? { endSeconds } : {}),
      estimatedDurationMinutes,
      difficulty: idx === 0 ? 'beginner' : 'intermediate',
      prerequisites: idx > 0 ? [`Section ${idx}`] : [],
      orderIndex: idx,
    };
  });

  const lastEnd = topics[topics.length - 1]?.endSeconds;
  const firstStart = topics[0]?.startSeconds;
  const totalDurationSeconds =
    firstStart !== undefined && lastEnd !== undefined && lastEnd > firstStart
      ? lastEnd - firstStart
      : undefined;

  return validateCourseAnalysis({
    title: titleHint?.trim() || topics[0]?.title || 'Untitled Course',
    description:
      descriptionHint?.trim() ||
      `Structured from ${transcript.source === 'user_upload' ? 'an uploaded transcript' : 'a pasted transcript'} into ${topics.length} sequential topics.`,
    ...(instructorHint?.trim() ? { instructorName: instructorHint.trim() } : {}),
    ...(totalDurationSeconds !== undefined ? { totalDurationSeconds } : {}),
    topics,
    analysisSource: 'transcript_structure',
  });
};

/**
 * Calls the configured secure AI analysis backend (with Firebase ID token),
 * or falls back cleanly to deterministic transcript structure parsing when
 * no backend URL is configured.
 */
export const analyzeCourseTranscript = async (params: {
  videoId: string;
  sourceUrl: string;
  transcript: TranscriptResult;
  titleHint?: string;
  descriptionHint?: string;
  instructorHint?: string;
  idToken?: string | null;
}): Promise<CourseAnalysisResult> => {
  const endpoint = import.meta.env.VITE_ANALYSIS_API_URL?.trim();

  if (endpoint) {
    const response = await fetch(`${endpoint.replace(/\/$/, '')}/analyze`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(params.idToken ? { Authorization: `Bearer ${params.idToken}` } : {}),
      },
      body: JSON.stringify({
        videoId: params.videoId,
        sourceUrl: params.sourceUrl,
        transcript: params.transcript,
        titleHint: params.titleHint,
        descriptionHint: params.descriptionHint,
        instructorHint: params.instructorHint,
      }),
    });

    if (!response.ok) {
      const message =
        response.status === 429
          ? 'AI analysis quota limit reached. Please retry in a moment.'
          : `AI analysis backend returned HTTP ${response.status}.`;
      throw new Error(message);
    }

    const payload = await response.json();
    return validateCourseAnalysis({ ...payload, analysisSource: 'ai_backend' });
  }

  return analyzeTranscriptStructure(params);
};
