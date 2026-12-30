import * as React from 'react';
import { Play } from 'lucide-react';
import { cn } from '@/utils/cn';
import { getYouTubeThumbnailUrl } from '@/utils/youtube';

export interface CourseThumbnailProps {
  videoId: string;
  title: string;
  thumbnailUrl?: string;
  className?: string;
}

/**
 * Displays the real YouTube thumbnail at an 8:5 aspect ratio with object-cover.
 * Falls back cleanly across YouTube thumbnail sizes, then to a minimal placeholder.
 */
export const CourseThumbnail: React.FC<CourseThumbnailProps> = ({
  videoId,
  title,
  thumbnailUrl,
  className,
}) => {
  const candidates = React.useMemo(() => {
    const list: string[] = [];
    if (thumbnailUrl?.trim()) list.push(thumbnailUrl.trim());
    const hq = getYouTubeThumbnailUrl(videoId, 'hqdefault');
    const mq = getYouTubeThumbnailUrl(videoId, 'mqdefault');
    if (hq && !list.includes(hq)) list.push(hq);
    if (mq && !list.includes(mq)) list.push(mq);
    return list;
  }, [videoId, thumbnailUrl]);

  const [index, setIndex] = React.useState(0);

  React.useEffect(() => {
    setIndex(0);
  }, [videoId, thumbnailUrl]);

  const activeSrc = candidates[index];

  return (
    <div
      className={cn(
        'relative w-full aspect-[8/5] overflow-hidden rounded-[14px] border border-border bg-paper-white-5 shrink-0',
        className,
      )}
    >
      {activeSrc ? (
        <img
          src={activeSrc}
          alt={title}
          loading="lazy"
          onError={() => setIndex((prev) => prev + 1)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-paper-white-3 text-ink-black-4">
          <Play className="h-6 w-6 ml-0.5" strokeWidth={1.75} />
        </div>
      )}
    </div>
  );
};
