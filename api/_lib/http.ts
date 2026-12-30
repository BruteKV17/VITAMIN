export interface ApiRequestLike {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
}

export interface ApiResponseLike {
  status: (code: number) => ApiResponseLike;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
  end: () => void;
}

export const getHeader = (req: ApiRequestLike, name: string): string | undefined => {
  const lower = name.toLowerCase();
  const value = req.headers[lower] ?? req.headers[name];
  if (Array.isArray(value)) return value[0];
  return value;
};

export const getQueryParam = (req: ApiRequestLike, name: string): string => {
  const value = req.query?.[name];
  if (Array.isArray(value)) return (value[0] ?? '').trim();
  return typeof value === 'string' ? value.trim() : '';
};

const getAllowedOrigins = (): string[] => {
  const raw = process.env.ALLOWED_ORIGINS?.trim();
  if (raw) {
    return raw
      .split(',')
      .map((o) => o.trim().replace(/\/$/, ''))
      .filter(Boolean);
  }
  return ['http://localhost:5173', 'http://127.0.0.1:5173'];
};

/**
 * Applies strict CORS headers using ALLOWED_ORIGINS allowlist.
 * Returns true if the request was an OPTIONS preflight that has been answered.
 */
export const applyCors = (req: ApiRequestLike, res: ApiResponseLike): boolean => {
  const origin = getHeader(req, 'origin')?.replace(/\/$/, '');
  const allowedOrigins = getAllowedOrigins();

  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Accept');

  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return true;
  }

  return false;
};
