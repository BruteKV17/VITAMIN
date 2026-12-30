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

export const MIN_DAILY_STUDY_MINUTES = 15;
export const MAX_DAILY_STUDY_MINUTES = 24 * 60; // 24 hours — no artificial 60-min cap

/**
 * Formats minutes cleanly into human-readable duration (e.g. "45m", "1h", "2h 30m").
 */
export const formatStudyDuration = (totalMinutes: number): string => {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safe / 60);
  const minutes = safe % 60;
  if (hours === 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
};

/**
 * Builds schedulable session units in strict original course order.
 * Keeps every topic complete whenever it fits within the student's daily availability.
 * Only splits an oversized topic at meaningful subtopic boundaries when it exceeds dailyBudget
 * and has at least 2 subtopics.
 */
const buildSessionUnits = (ordered: CourseTopic[], dailyBudget: number): ScheduleSessionItem[] => {
  const units: ScheduleSessionItem[] = [];
  let minutesSinceAssessment = 0;

  ordered.forEach((topic, idx) => {
    const videoMinutes = Math.max(1, Math.round(topic.estimatedDurationMinutes));
    const practiceMinutes = Math.max(
      2,
      Math.round(videoMinutes * DIFFICULTY_PRACTICE_RATIO[topic.difficulty]),
    );
    const revisionMinutes = idx > 0 && videoMinutes >= 5 ? REVISION_MINUTES_BASE : 0;
    minutesSinceAssessment += videoMinutes;
    const includesAssessment =
      minutesSinceAssessment >= 25 || idx === ordered.length - 1;
    const assessmentMinutes = includesAssessment ? ASSESSMENT_MINUTES_PER_UNIT : 0;
    if (includesAssessment) {
      minutesSinceAssessment = 0;
    }
    const totalMinutes = videoMinutes + practiceMinutes + revisionMinutes + assessmentMinutes;

    const shouldSplitAtSubtopics =
      totalMinutes > dailyBudget && Array.isArray(topic.subtopics) && topic.subtopics.length >= 2;

    if (!shouldSplitAtSubtopics) {
      units.push({
        topicId: topic.id,
        topicTitle: topic.title,
        orderIndex: topic.orderIndex,
        videoMinutes,
        practiceMinutes,
        revisionMinutes,
        assessmentMinutes,
        totalMinutes,
        difficulty: topic.difficulty,
        ...(topic.subtopics?.length ? { subtopics: topic.subtopics } : {}),
      });
      return;
    }

    // Split oversized topic into contiguous subtopic groups targeting <= dailyBudget.
    const subtopics = topic.subtopics;
    const partCount = Math.min(
      subtopics.length,
      Math.max(2, Math.ceil(totalMinutes / dailyBudget)),
    );
    const baseSize = Math.floor(subtopics.length / partCount);
    let remainder = subtopics.length % partCount;
    let cursor = 0;

    for (let p = 0; p < partCount; p++) {
      const take = baseSize + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder -= 1;
      const chunkSubs = subtopics.slice(cursor, cursor + take);
      cursor += take;

      const weight = chunkSubs.length / subtopics.length;
      const partVideo = Math.max(1, Math.round(videoMinutes * weight));
      const partPractice = Math.max(1, Math.round(practiceMinutes * weight));
      const partRevision = p === 0 ? revisionMinutes : 0;
      const partAssessment = p === partCount - 1 ? assessmentMinutes : 0;

      units.push({
        topicId: topic.id,
        topicTitle: `${topic.title} (Part ${p + 1}/${partCount})`,
        orderIndex: topic.orderIndex,
        videoMinutes: partVideo,
        practiceMinutes: partPractice,
        revisionMinutes: partRevision,
        assessmentMinutes: partAssessment,
        totalMinutes: partVideo + partPractice + partRevision + partAssessment,
        difficulty: topic.difficulty,
        subtopics: chunkSubs,
        partIndex: p + 1,
        partCount,
      });
    }
  });

  return units;
};

/**
 * Deterministic balanced contiguous partition using dynamic programming.
 * Splits `n` ordered session units into `k` non-empty consecutive days minimizing
 * squared deviation from the ideal daily duration (`total / k`), so we never produce
 * one overloaded day followed by a tiny trailing day.
 */
const partitionBalancedDays = (units: ScheduleSessionItem[], numDays: number): ScheduleSessionItem[][] => {
  const n = units.length;
  const k = Math.min(Math.max(1, numDays), n);
  if (k === 1) return [units];
  if (k === n) return units.map((u) => [u]);

  const prefix: number[] = new Array(n + 1).fill(0);
  for (let i = 0; i < n; i++) {
    prefix[i + 1] = prefix[i] + units[i].totalMinutes;
  }

  const totalMinutes = prefix[n];
  const ideal = totalMinutes / k;

  // dp[d][i] = minimum cost to partition first i units into d days
  const dp: number[][] = Array.from({ length: k + 1 }, () => new Array(n + 1).fill(Infinity));
  const parent: number[][] = Array.from({ length: k + 1 }, () => new Array(n + 1).fill(0));
  dp[0][0] = 0;

  for (let d = 1; d <= k; d++) {
    for (let i = d; i <= n - (k - d); i++) {
      for (let j = d - 1; j < i; j++) {
        if (dp[d - 1][j] === Infinity) continue;
        const daySum = prefix[i] - prefix[j];
        const diff = daySum - ideal;
        const cost = dp[d - 1][j] + diff * diff;
        if (cost < dp[d][i]) {
          dp[d][i] = cost;
          parent[d][i] = j;
        }
      }
    }
  }

  const result: ScheduleSessionItem[][] = [];
  let end = n;
  for (let d = k; d >= 1; d--) {
    const start = parent[d][end];
    result.unshift(units.slice(start, end));
    end = start;
  }
  return result;
};

/**
 * Pure, deterministic learning schedule generator.
 * Completely independent from AI analysis.
 *
 * Guarantees:
 * - Preserves strict original course order (`orderIndex`).
 * - Never skips or duplicates any topic or subtopic.
 * - Supports any positive daily availability (no 60-minute cap).
 * - Balances daily loads deterministically across days to avoid tiny tail days.
 */
export const generateStudySchedule = (
  topics: CourseTopic[],
  preferences: StudyPreferences,
): StudySchedule => {
  const ordered = [...topics].sort((a, b) => a.orderIndex - b.orderIndex);
  const rawDaily = Math.round(preferences.dailyStudyMinutes);
  const dailyBudget = Math.min(
    MAX_DAILY_STUDY_MINUTES,
    Math.max(MIN_DAILY_STUDY_MINUTES, Number.isFinite(rawDaily) ? rawDaily : 60),
  );

  const activeDays =
    preferences.studyDays.length > 0
      ? preferences.studyDays
      : DEFAULT_DAYS.slice(0, Math.min(Math.max(1, preferences.studyDaysPerWeek), 7));

  if (ordered.length === 0) {
    return {
      days: [],
      totalStudyDays: 0,
      totalMinutes: 0,
      estimatedWeeks: 0,
      preferences: {
        ...preferences,
        dailyStudyMinutes: dailyBudget,
        studyDaysPerWeek: Math.max(1, activeDays.length),
        studyDays: activeDays,
      },
      generatedAt: new Date().toISOString(),
    };
  }

  const units = buildSessionUnits(ordered, dailyBudget);
  const totalCourseMinutes = units.reduce((sum, u) => sum + u.totalMinutes, 0);

  // Determine the number of days based on duration and daily availability.
  // If targetCompletionDays is provided and greater than minimum budget days, honor it.
  const minDaysByBudget = Math.max(1, Math.ceil(totalCourseMinutes / dailyBudget));
  const requestedDays =
    typeof preferences.targetCompletionDays === 'number' &&
    Number.isFinite(preferences.targetCompletionDays) &&
    preferences.targetCompletionDays > 0
      ? Math.round(preferences.targetCompletionDays)
      : minDaysByBudget;

  const targetDays = Math.min(units.length, Math.max(minDaysByBudget, requestedDays));
  const groups = partitionBalancedDays(units, targetDays);

  const days: ScheduleDay[] = groups.map((sessions, idx) => {
    const dayNumber = idx + 1;
    const dayTotal = sessions.reduce((sum, s) => sum + s.totalMinutes, 0);
    const dayLabel =
      preferences.schedulingPreference === 'fixed'
        ? activeDays[(dayNumber - 1) % activeDays.length]
        : 'Flexible';

    return {
      dayNumber,
      dayLabel,
      sessions,
      segmentCount: sessions.length,
      totalMinutes: dayTotal,
      includesAssessment: sessions.some((s) => s.assessmentMinutes > 0),
      exceedsDailyBudget: dayTotal > dailyBudget,
    };
  });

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
