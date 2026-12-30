import type {
  CourseTopic,
  ScheduleDay,
  ScheduleSessionItem,
  StudyPreferences,
  StudySchedule,
  TopicDifficulty,
} from '@/types/course';

const DIFFICULTY_PRACTICE_RATIO: Record<TopicDifficulty, number> = {
  beginner: 0.25,
  intermediate: 0.4,
  advanced: 0.55,
};

const REVISION_MINUTES_BASE = 5;
const ASSESSMENT_MINUTES_PER_UNIT = 8;

const DEFAULT_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/**
 * Pure, deterministic learning schedule generator.
 * Completely independent from AI analysis.
 *
 * Design guarantees:
 * - Keeps every topic intact inside a single study day (never splits a topic arbitrarily).
 * - Accounts for video duration, complexity-weighted practice time, revision, and assessment time.
 * - Maps days sequentially onto the student's selected active study days.
 */
export const generateStudySchedule = (
  topics: CourseTopic[],
  preferences: StudyPreferences,
): StudySchedule => {
  const ordered = [...topics].sort((a, b) => a.orderIndex - b.orderIndex);
  const dailyBudget = Math.max(15, Math.round(preferences.dailyStudyMinutes));

  const activeDays =
    preferences.studyDays.length > 0
      ? preferences.studyDays
      : DEFAULT_DAYS.slice(0, Math.min(Math.max(1, preferences.studyDaysPerWeek), 7));

  const days: ScheduleDay[] = [];
  let currentSessions: ScheduleSessionItem[] = [];
  let currentTotal = 0;

  const flushDay = () => {
    if (currentSessions.length === 0) return;
    const dayNumber = days.length + 1;
    const dayLabel =
      preferences.schedulingPreference === 'fixed'
        ? activeDays[(dayNumber - 1) % activeDays.length]
        : 'Flexible';

    days.push({
      dayNumber,
      dayLabel,
      sessions: currentSessions,
      totalMinutes: currentTotal,
      includesAssessment: currentSessions.some((s) => s.assessmentMinutes > 0),
      exceedsDailyBudget: currentTotal > dailyBudget,
    });

    currentSessions = [];
    currentTotal = 0;
  };

  ordered.forEach((topic, idx) => {
    const videoMinutes = Math.max(1, Math.round(topic.estimatedDurationMinutes));
    const practiceMinutes = Math.max(
      3,
      Math.round(videoMinutes * DIFFICULTY_PRACTICE_RATIO[topic.difficulty]),
    );
    const revisionMinutes = idx > 0 ? REVISION_MINUTES_BASE : 0;
    const includesAssessment = (idx + 1) % 2 === 0 || idx === ordered.length - 1;
    const assessmentMinutes = includesAssessment ? ASSESSMENT_MINUTES_PER_UNIT : 0;
    const totalMinutes = videoMinutes + practiceMinutes + revisionMinutes + assessmentMinutes;

    const item: ScheduleSessionItem = {
      topicId: topic.id,
      topicTitle: topic.title,
      orderIndex: topic.orderIndex,
      videoMinutes,
      practiceMinutes,
      revisionMinutes,
      assessmentMinutes,
      totalMinutes,
      difficulty: topic.difficulty,
    };

    // Keep topics intact: if adding this topic exceeds the daily budget and the day
    // already has at least one topic, roll it over to the next study day.
    if (currentSessions.length > 0 && currentTotal + totalMinutes > dailyBudget) {
      flushDay();
    }

    currentSessions.push(item);
    currentTotal += totalMinutes;
  });

  flushDay();

  const totalMinutes = days.reduce((sum, d) => sum + d.totalMinutes, 0);
  const daysPerWeek = Math.max(1, activeDays.length);
  const estimatedWeeks = days.length > 0 ? Math.max(1, Math.ceil(days.length / daysPerWeek)) : 0;

  return {
    days,
    totalStudyDays: days.length,
    totalMinutes,
    estimatedWeeks,
    preferences: {
      ...preferences,
      dailyStudyMinutes: dailyBudget,
      studyDaysPerWeek: daysPerWeek,
      studyDays: activeDays,
    },
    generatedAt: new Date().toISOString(),
  };
};
