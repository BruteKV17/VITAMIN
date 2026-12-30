import * as React from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Youtube,
  Upload,
  CheckCircle2,
  AlertCircle,
  Loader2,
  FileText,
  Sparkles,
  Calendar,
  ExternalLink,
  RotateCcw,
  ChevronDown,
} from 'lucide-react';
import { Button } from '@/components/common/Button';
import { Input } from '@/components/common/Input';
import { Textarea } from '@/components/common/Textarea';
import { PageContainer } from '@/components/common/PageContainer';
import { cn } from '@/utils/cn';
import { fetchYouTubeVideoMetadata, parseYouTubeUrl } from '@/utils/youtube';
import { retrieveTranscript } from '@/services/transcript.service';
import { analyzeCourseTranscript } from '@/services/analysis.service';
import {
  formatStudyDuration,
  generateStudySchedule,
  MAX_DAILY_STUDY_MINUTES,
  MIN_DAILY_STUDY_MINUTES,
} from '@/services/schedule.service';
import {
  createProcessingJob,
  findExistingCourseForUser,
  saveCourseAndEnrollment,
  updateProcessingJob,
} from '@/services/course.service';
import { useAuth } from '@/hooks/useAuth';
import type {
  CourseDocument,
  ProcessingStage,
  SchedulingPreference,
  YouTubeVideoMetadata,
} from '@/types/course';

const ALL_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const DAILY_PRESETS = [
  { minutes: 30, label: '30m' },
  { minutes: 60, label: '1h' },
  { minutes: 120, label: '2h' },
  { minutes: 180, label: '3h' },
  { minutes: 300, label: '5h' },
];

const PIPELINE_STEPS: { stage: ProcessingStage; label: string }[] = [
  { stage: 'validating_url', label: 'Checking video' },
  { stage: 'retrieving_transcript', label: 'Accessing captions' },
  { stage: 'analyzing_topics', label: 'Organizing topics' },
  { stage: 'generating_schedule', label: 'Building schedule' },
  { stage: 'saving_course', label: 'Saving course' },
  { stage: 'completed', label: 'Ready' },
];

export const CourseCreatePage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();

  const [youtubeUrl, setYoutubeUrl] = React.useState(searchParams.get('url') || '');
  const [title, setTitle] = React.useState('');
  const [instructorName, setInstructorName] = React.useState('');
  const [description, setDescription] = React.useState('');

  // Secondary manual transcript fallback (collapsed by default)
  const [showFallback, setShowFallback] = React.useState(false);
  const [transcriptText, setTranscriptText] = React.useState('');
  const [uploadedFileName, setUploadedFileName] = React.useState<string | null>(null);

  const [dailyHours, setDailyHours] = React.useState('1');
  const [dailyMins, setDailyMins] = React.useState('0');
  const [availabilityError, setAvailabilityError] = React.useState<string | null>(null);
  const [targetDays, setTargetDays] = React.useState('');

  const totalDailyMinutes = React.useMemo(() => {
    const h = Number(dailyHours);
    const m = Number(dailyMins);
    const safeH = Number.isFinite(h) && h >= 0 ? Math.floor(h) : 0;
    const safeM = Number.isFinite(m) && m >= 0 ? Math.floor(m) : 0;
    return safeH * 60 + safeM;
  }, [dailyHours, dailyMins]);
  const [studyDays, setStudyDays] = React.useState<string[]>(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
  const [schedulingPreference, setSchedulingPreference] =
    React.useState<SchedulingPreference>('fixed');

  const [stage, setStage] = React.useState<ProcessingStage>('idle');
  const [videoMetadata, setVideoMetadata] = React.useState<YouTubeVideoMetadata | null>(null);
  const [urlError, setUrlError] = React.useState<string | null>(null);
  const [transcriptError, setTranscriptError] = React.useState<string | null>(null);
  const [processError, setProcessError] = React.useState<string | null>(null);
  const [existingCourse, setExistingCourse] = React.useState<CourseDocument | null>(null);
  const [jobId, setJobId] = React.useState<string | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const urlCheck = React.useMemo(() => {
    if (!youtubeUrl.trim()) return null;
    return parseYouTubeUrl(youtubeUrl);
  }, [youtubeUrl]);

  // Fetch permitted public metadata via YouTube oEmbed when a valid URL is entered.
  React.useEffect(() => {
    if (!urlCheck?.valid) {
      setVideoMetadata(null);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      const meta = await fetchYouTubeVideoMetadata(urlCheck.canonicalUrl);
      if (!active || !meta) return;
      setVideoMetadata(meta);
    }, 350);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [urlCheck]);

  const isProcessing =
    stage !== 'idle' && stage !== 'completed' && stage !== 'failed';

  const handleToggleDay = (day: string) => {
    setStudyDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setTranscriptError(null);
    setProcessError(null);

    if (file.size > 2 * 1024 * 1024) {
      setTranscriptError('Transcript file must be smaller than 2 MB.');
      return;
    }

    try {
      const content = await file.text();
      if (!content.trim()) {
        setTranscriptError('The selected file appears to be empty.');
        return;
      }
      setTranscriptText(content);
      setUploadedFileName(file.name);
      setShowFallback(true);
    } catch {
      setTranscriptError('Could not read the selected file. Please try another file.');
    }
  };

  const runPipeline = async () => {
    if (!user) {
      setProcessError('Please sign in to create a learning plan.');
      return;
    }

    setUrlError(null);
    setTranscriptError(null);
    setAvailabilityError(null);
    setProcessError(null);
    setExistingCourse(null);

    if (totalDailyMinutes < MIN_DAILY_STUDY_MINUTES) {
      setAvailabilityError(`Please enter at least ${MIN_DAILY_STUDY_MINUTES} minutes of daily availability.`);
      return;
    }
    if (totalDailyMinutes > MAX_DAILY_STUDY_MINUTES) {
      setAvailabilityError('Daily availability cannot exceed 24 hours.');
      return;
    }

    // 1. Validate URL
    setStage('validating_url');
    const parsedUrl = parseYouTubeUrl(youtubeUrl);
    if (!parsedUrl.valid) {
      setUrlError(parsedUrl.error);
      setStage('idle');
      return;
    }

    // 2. Check duplicate course for this user & video ID
    try {
      const duplicate = await findExistingCourseForUser(user.uid, parsedUrl.videoId);
      if (duplicate) {
        setExistingCourse(duplicate);
        setStage('idle');
        return;
      }
    } catch {
      setProcessError('We could not check your existing courses right now. Please try again.');
      setStage('failed');
      return;
    }

    // 3. Create persistent processing job
    let activeJobId: string | null = jobId;
    try {
      if (!activeJobId) {
        activeJobId = await createProcessingJob(user.uid, parsedUrl.videoId, 'retrieving_transcript');
        setJobId(activeJobId);
      } else {
        await updateProcessingJob(activeJobId, {
          status: 'running',
          stage: 'retrieving_transcript',
          error: null,
        });
      }
    } catch {
      setProcessError('Could not start processing right now. Please check your connection and retry.');
      setStage('failed');
      return;
    }

    const failJob = async (message: string) => {
      setProcessError(message);
      setStage('failed');
      if (activeJobId) {
        try {
          await updateProcessingJob(activeJobId, { status: 'failed', stage: 'failed', error: message });
        } catch {
          // Non-fatal: UI already displays the friendly message
        }
      }
    };

    try {
      const [idToken, fetchedMeta] = await Promise.all([
        user.getIdToken().catch(() => null),
        videoMetadata
          ? Promise.resolve(videoMetadata)
          : fetchYouTubeVideoMetadata(parsedUrl.canonicalUrl),
      ]);

      // 4. Retrieve transcript automatically via configured providers (or user fallback)
      setStage('retrieving_transcript');
      const transcript = await retrieveTranscript({
        videoId: parsedUrl.videoId,
        canonicalUrl: parsedUrl.canonicalUrl,
        userProvidedText: transcriptText,
        uploadedFileName: uploadedFileName ?? undefined,
        idToken,
      });

      if (!transcript.available) {
        const friendlyMessage =
          transcript.reason || "Vitamin couldn't access captions for this video.";
        setTranscriptError(friendlyMessage);
        setShowFallback(true);
        await failJob(friendlyMessage);
        return;
      }

      // 5. Analyze topics
      setStage('analyzing_topics');
      await updateProcessingJob(activeJobId, { stage: 'analyzing_topics' });

      const analysis = await analyzeCourseTranscript({
        videoId: parsedUrl.videoId,
        sourceUrl: parsedUrl.canonicalUrl,
        transcript,
        titleHint: title.trim() || fetchedMeta?.title,
        descriptionHint: description,
        instructorHint: instructorName.trim() || fetchedMeta?.authorName,
        idToken,
      });

      // 6. Generate deterministic study schedule
      setStage('generating_schedule');
      await updateProcessingJob(activeJobId, { stage: 'generating_schedule' });

      const parsedTargetDays = Number(targetDays);
      const schedule = generateStudySchedule(analysis.topics, {
        dailyStudyMinutes: totalDailyMinutes,
        studyDaysPerWeek: Math.max(1, studyDays.length),
        studyDays: studyDays.length > 0 ? studyDays : ALL_DAYS.slice(0, 5),
        schedulingPreference,
        ...(Number.isFinite(parsedTargetDays) && parsedTargetDays > 0
          ? { targetCompletionDays: Math.round(parsedTargetDays) }
          : {}),
      });

      // 7. Save course and private enrollment atomically
      setStage('saving_course');
      await updateProcessingJob(activeJobId, { stage: 'saving_course' });

      const { courseId } = await saveCourseAndEnrollment({
        uid: user.uid,
        sourceUrl: parsedUrl.canonicalUrl,
        videoId: parsedUrl.videoId,
        ...(fetchedMeta?.thumbnailUrl ? { thumbnailUrl: fetchedMeta.thumbnailUrl } : {}),
        analysis,
        transcriptSource: transcript.source,
        schedule,
      });

      await updateProcessingJob(activeJobId, {
        status: 'completed',
        stage: 'completed',
        courseId,
      });

      setStage('completed');
      navigate(`/courses/${courseId}`, { replace: true });
    } catch {
      await failJob(
        'Something went wrong while building your learning plan. Please try again in a moment.',
      );
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runPipeline();
  };

  const stageIndex = PIPELINE_STEPS.findIndex((s) => s.stage === stage);

  return (
    <PageContainer maxWidth="lg">
      <div className="mb-8">
        <Link
          to="/courses"
          className="inline-flex items-center gap-1.5 text-[14px] font-medium text-ink-black-3 hover:text-ink-black transition-colors mb-4"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to courses
        </Link>
        <h1 className="text-[30px] sm:text-[36px] font-normal tracking-[-0.025em] leading-[1.1] text-ink-black">
          Create a learning plan
        </h1>
        <p className="mt-1.5 text-[15px] text-ink-black-3">
          Paste a YouTube course link and choose your pace. Vitamin will handle the rest automatically.
        </p>
      </div>

      {/* Duplicate course banner */}
      {existingCourse && (
        <div
          role="status"
          className="mb-6 card-callout p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="text-[14px]">
            <p className="font-medium text-ink-black">You already have a learning plan for this video</p>
            <p className="text-ink-black-3 mt-0.5">{existingCourse.title}</p>
          </div>
          <Button variant="ink" size="sm" asChild className="self-start sm:self-auto">
            <Link to={`/courses/${existingCourse.id}`}>
              Open course
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        <form onSubmit={handleSubmit} className="lg:col-span-2 card p-6 sm:p-7 space-y-6">
          {/* Primary YouTube URL input */}
          <div className="space-y-3">
            <Input
              id="youtubeUrl"
              label="YouTube video URL"
              type="url"
              value={youtubeUrl}
              onChange={(e) => {
                setYoutubeUrl(e.target.value);
                if (urlError) setUrlError(null);
                if (existingCourse) setExistingCourse(null);
                if (processError) setProcessError(null);
              }}
              error={urlError || undefined}
              placeholder="https://www.youtube.com/watch?v=..."
              leftIcon={<Youtube className="h-4 w-4" />}
              disabled={isProcessing}
              required
            />

            {urlCheck?.valid && videoMetadata && (
              <div className="flex items-center gap-3 rounded-control border border-border bg-paper-white-5 p-3">
                {videoMetadata.thumbnailUrl && (
                  <img
                    src={videoMetadata.thumbnailUrl}
                    alt=""
                    className="h-12 w-20 rounded-[10px] object-cover border border-border shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <p className="text-[14px] font-medium text-ink-black truncate">
                    {videoMetadata.title}
                  </p>
                  {videoMetadata.authorName && (
                    <p className="text-[12px] text-ink-black-3 truncate">
                      {videoMetadata.authorName}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Study preferences */}
          <div className="space-y-4 pt-4 border-t border-border">
            <h2 className="text-[16px] font-medium text-ink-black">Your study pace</h2>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="label-base mb-0">Daily study availability</span>
                <span className="font-mono text-[12px] text-ink-black-4">
                  {formatStudyDuration(totalDailyMinutes)} / day
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {DAILY_PRESETS.map((preset) => {
                  const selected = totalDailyMinutes === preset.minutes;
                  return (
                    <button
                      key={preset.minutes}
                      type="button"
                      aria-pressed={selected}
                      disabled={isProcessing}
                      onClick={() => {
                        setDailyHours(String(Math.floor(preset.minutes / 60)));
                        setDailyMins(String(preset.minutes % 60));
                        setAvailabilityError(null);
                      }}
                      className={cn(
                        'h-9 rounded-control border px-3.5 text-[13px] font-medium transition-colors duration-150',
                        selected
                          ? 'bg-highlighter-yellow border-ink-black-4/30 text-ink-black'
                          : 'bg-paper-white border-border text-ink-black-3 hover:bg-paper-white-5 hover:text-ink-black',
                      )}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-3 max-w-xs">
                <Input
                  id="dailyHours"
                  label="Hours"
                  type="number"
                  min={0}
                  max={24}
                  value={dailyHours}
                  disabled={isProcessing}
                  onChange={(e) => {
                    setDailyHours(e.target.value);
                    if (availabilityError) setAvailabilityError(null);
                  }}
                />
                <Input
                  id="dailyMins"
                  label="Minutes"
                  type="number"
                  min={0}
                  max={59}
                  value={dailyMins}
                  disabled={isProcessing}
                  onChange={(e) => {
                    setDailyMins(e.target.value);
                    if (availabilityError) setAvailabilityError(null);
                  }}
                />
              </div>

              {availabilityError ? (
                <p className="text-[13px] text-error">{availabilityError}</p>
              ) : (
                <p className="text-[12px] text-ink-black-3">
                  This is your available study time — not a strict target. You can take breaks or change it anytime.
                </p>
              )}
            </div>

            <div>
              <span className="label-base">Active study days ({studyDays.length} days/week)</span>
              <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                {ALL_DAYS.map((day) => {
                  const active = studyDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      aria-pressed={active}
                      disabled={isProcessing}
                      onClick={() => handleToggleDay(day)}
                      className={cn(
                        'h-10 rounded-[12px] text-[13px] font-medium border transition-colors duration-150',
                        active
                          ? 'bg-highlighter-yellow border-ink-black-4/30 text-ink-black'
                          : 'bg-paper-white border-border text-ink-black-3 hover:bg-paper-white-5 hover:text-ink-black',
                      )}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="schedulingPreference" className="label-base">
                  Scheduling style
                </label>
                <select
                  id="schedulingPreference"
                  className="input-base h-11 py-0"
                  value={schedulingPreference}
                  disabled={isProcessing}
                  onChange={(e) => setSchedulingPreference(e.target.value as SchedulingPreference)}
                >
                  <option value="fixed">Fixed days of the week</option>
                  <option value="flexible">Flexible sequence</option>
                </select>
              </div>
              <Input
                id="targetDays"
                label="Target completion days (optional)"
                type="number"
                min={1}
                max={365}
                value={targetDays}
                onChange={(e) => setTargetDays(e.target.value)}
                placeholder="e.g. 14"
                disabled={isProcessing}
              />
            </div>
          </div>

          {/* Error banner (friendly, no env vars or stack traces) */}
          {processError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-control border border-error/25 bg-[#faf0ef] p-4 text-[14px] text-error"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="flex-1 space-y-2.5">
                <p className="font-medium text-ink-black">{processError}</p>
                <p className="text-[13px] text-ink-black-3">
                  You can retry automatic processing, or add a transcript below under “Having trouble processing this video?”.
                </p>
                {stage === 'failed' && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                    onClick={() => void runPipeline()}
                  >
                    Try again
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* Primary action */}
          <div className="pt-4 border-t border-border flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5">
            <Button
              type="button"
              variant="ghost"
              disabled={isProcessing}
              onClick={() => navigate('/courses')}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="lg"
              isLoading={isProcessing}
              disabled={isProcessing}
            >
              {isProcessing ? 'Creating learning plan…' : 'Create learning plan'}
            </Button>
          </div>

          {/* Secondary collapsible fallback section */}
          <div className="pt-2 border-t border-border">
            <button
              type="button"
              onClick={() => setShowFallback((prev) => !prev)}
              aria-expanded={showFallback}
              className="flex w-full items-center justify-between py-2 text-left text-[14px] font-medium text-ink-black-3 hover:text-ink-black transition-colors"
            >
              <span>Having trouble processing this video?</span>
              <ChevronDown
                className={cn(
                  'h-4 w-4 transition-transform duration-150',
                  showFallback && 'rotate-180',
                )}
              />
            </button>

            {showFallback && (
              <div className="mt-3 space-y-4 rounded-control border border-border bg-paper-white-5 p-4">
                <p className="text-[13px] leading-relaxed text-ink-black-3">
                  If captions aren't accessible for this video, you can supply a transcript file
                  (<code className="font-mono text-[12px]">.srt</code>,{' '}
                  <code className="font-mono text-[12px]">.vtt</code>, or{' '}
                  <code className="font-mono text-[12px]">.txt</code>) or paste the text here.
                  You can also customize the course title and details.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    id="title"
                    label="Course title (optional)"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={videoMetadata?.title || 'Auto-detected from video'}
                    disabled={isProcessing}
                  />
                  <Input
                    id="instructorName"
                    label="Instructor (optional)"
                    type="text"
                    value={instructorName}
                    onChange={(e) => setInstructorName(e.target.value)}
                    placeholder={videoMetadata?.authorName || 'Auto-detected from channel'}
                    disabled={isProcessing}
                  />
                </div>

                <Textarea
                  id="description"
                  label="Learning goal (optional)"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What do you want to learn from this course?"
                  disabled={isProcessing}
                />

                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".txt,.srt,.vtt,text/plain,text/vtt"
                      onChange={handleFileUpload}
                      className="hidden"
                      disabled={isProcessing}
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      leftIcon={<Upload className="h-4 w-4" />}
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isProcessing}
                    >
                      Upload transcript file
                    </Button>
                    {uploadedFileName && (
                      <span className="inline-flex items-center gap-1.5 text-[13px] text-ink-black-4 bg-paper-white-3 border border-ink-black-4/15 rounded-full px-3 py-1">
                        <FileText className="h-3.5 w-3.5" />
                        {uploadedFileName}
                        <button
                          type="button"
                          onClick={() => {
                            setUploadedFileName(null);
                            setTranscriptText('');
                            if (fileInputRef.current) fileInputRef.current.value = '';
                          }}
                          className="ml-1 text-ink-black-3 hover:text-ink-black"
                          aria-label="Remove uploaded file"
                        >
                          ×
                        </button>
                      </span>
                    )}
                  </div>

                  <Textarea
                    id="transcriptText"
                    rows={4}
                    value={transcriptText}
                    onChange={(e) => {
                      setTranscriptText(e.target.value);
                      if (transcriptError) setTranscriptError(null);
                    }}
                    error={transcriptError || undefined}
                    placeholder={'Paste transcript text here (optional)…\nExample:\n00:00 Introduction\n05:12 Core concepts'}
                    disabled={isProcessing}
                  />
                </div>
              </div>
            )}
          </div>
        </form>

        {/* Live processing steps sidebar */}
        <aside className="space-y-4">
          <div className="card-muted p-5 space-y-4">
            <h2 className="text-[15px] font-medium text-ink-black">What happens next</h2>
            <ol className="space-y-3">
              {PIPELINE_STEPS.map((step, idx) => {
                const isActive = step.stage === stage;
                const isDone =
                  stage === 'completed' || (stageIndex !== -1 && idx < stageIndex);

                return (
                  <li key={step.stage} className="flex items-center gap-2.5 text-[14px]">
                    {isDone ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-ink-black-4" />
                    ) : isActive && isProcessing ? (
                      <Loader2 className="h-4 w-4 shrink-0 text-ink-black animate-spin" />
                    ) : (
                      <span className="h-4 w-4 shrink-0 rounded-full border border-border-strong inline-block" />
                    )}
                    <span
                      className={cn(
                        isDone
                          ? 'text-ink-black-4 font-medium'
                          : isActive
                            ? 'text-ink-black font-medium'
                            : 'text-ink-black-3',
                      )}
                    >
                      {step.label}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>

          <div className="card p-5 space-y-3 text-[13px] text-ink-black-3">
            <div className="flex items-start gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-ink-black-4 mt-0.5" />
              <span>Topics are structured around actual concepts and timestamps whenever captions are available.</span>
            </div>
            <div className="flex items-start gap-2">
              <Calendar className="h-4 w-4 shrink-0 text-ink-black-4 mt-0.5" />
              <span>Your schedule balances lesson time, practice, and review without splitting topics mid-way.</span>
            </div>
          </div>
        </aside>
      </div>
    </PageContainer>
  );
};
