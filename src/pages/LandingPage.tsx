import * as React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import './landing.css';

// Vitamin pixel-icon palette (on-palette: forest ink, olive, highlighter yellow, soft cream, white)
const PAL: Record<string, string> = {
  k: '#0f1611',
  b: '#4b5e1e',
  w: '#ffffff',
  p: '#e4e9c6',
  l: '#93a078',
};

const ICONS: string[][] = [
  ['...kkk...', '..kbwbk..', '.kbwbwbk.', 'kbwbwbwbk', 'kwbwbwbwk', '.kbwbwbk.', '..kbbbk..', '...kkk...', '.........'],
  ['.........', '.kkkkkkk.', 'kpppppppk', 'kpkkkkkpk', 'kpkkwkkpk', 'kpkkkkkpk', 'kpppppppk', '.kkkkkkk.', '.........'],
  ['...kkk...', '..kbbbk..', '...kwk...', '...kbk...', '...kwk...', '...kbk...', '..kwwwk..', '..kbbbk..', '.kkkkkkk.'],
  ['.........', '...kkk..k', '..kbbbkkk', '.kbwbbbbk', 'kbbbbbkkk', '.kbbbbk.k', '..kkkk...', '.........', '.........'],
  ['....p....', '.p..k..p.', '...kpk...', '..kpppk..', 'pkpppppkp', '..kpppk..', '...kpk...', '.p..k..p.', '....p....'],
  ['.........', '.kkkkkkk.', 'kwwwwwwwk', 'kwkkkkkwk', 'kwwwwwwwk', 'kwkkkwkwk', 'kwwwwwwwk', '.kkkkkkk.', '.........'],
  ['....k....', '...kbk...', '..kbbbk..', '.kbwwwbk.', 'kbbwwwbbk', '..kbbbk..', '...kbk...', '....k....', '.........'],
];

const svgIcon = (rows: string[]): string => {
  let rects = '';
  rows.forEach((row, y) => {
    [...row].forEach((c, x) => {
      if (PAL[c]) {
        rects += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${PAL[c]}"/>`;
      }
    });
  });
  return `<svg viewBox="0 0 9 9" aria-hidden="true">${rects}</svg>`;
};

const HEADLINE_TEXT = 'Learn in Motion';

const GRID_PATHS = {
  A: '/landing/cards-a.jpg',
  B: '/landing/cards-b.jpg',
  C: '/landing/cards-c.jpg',
} as const;

// 12 editorial cards mapped across the 3 generated 2x2 Vitamin aesthetic grids
const CARD_ART: Array<[keyof typeof GRID_PATHS, number]> = [
  ['B', 3], ['A', 1], ['A', 2], ['A', 3],
  ['B', 0], ['B', 1], ['C', 1], ['C', 0],
  ['B', 2], ['A', 0], ['C', 2], ['C', 3],
];

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const inv = (a: number, b: number, v: number) => clamp((v - a) / (b - a), 0, 1);
const eOut = (t: number) => 1 - Math.pow(1 - t, 3);
const eInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const eBack = (t: number) => {
  const c = 1.15;
  const c3 = c + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
};
const eGlide = (t: number) => {
  let x = t;
  let a = 0;
  let b = 1;
  for (let i = 0; i < 18; i++) {
    x = (a + b) / 2;
    const bx = 3 * (1 - x) * (1 - x) * x * 0.25 + 3 * (1 - x) * x * x * 0.2 + x * x * x;
    if (bx < t) a = x;
    else b = x;
  }
  return 3 * (1 - x) * (1 - x) * x * 0.75 + 3 * (1 - x) * x * x * 1 + x * x * x;
};

const CARD_START = [0.5, 0.58, 0.62, 0.68, 0.76, 0.82];
const CARD_ORDER = [5, 2, 0, 1, 3, 4];
const STEP = 0.16;
const MORPH0 = 1.05;
const CARD_GAP = 1.05;

const SCAT = [
  [0.08, 0.46, -20], [0.2, 0.86, -12], [0.8, 0.84, 14], [0.38, 1.04, -8],
  [0.92, 0.42, 16], [0.62, 1.04, 9], [0.97, 0.15, 24], [0.03, 0.12, -28],
  [0.85, 0.86, 12], [0.2, 1.1, -8], [0.5, 1.15, 4], [0.8, 1.15, 10],
];
const SCAT_M = [
  [0.06, 0.6, -20], [0.45, 0.66, 12], [0.94, 0.6, 16],
  [0.22, 0.93, -14], [0.72, 0.96, 9], [0.5, 1.3, 0],
];

const ArrowIcon: React.FC = () => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 8h10M9 4l4 4-4 4" />
  </svg>
);

export const LandingPage: React.FC = () => {
  const { isAuthenticated } = useAuth();
  const rootRef = React.useRef<HTMLDivElement>(null);
  const storyRef = React.useRef<HTMLElement>(null);
  const heroHRef = React.useRef<HTMLDivElement>(null);
  const wordRef = React.useRef<HTMLDivElement>(null);
  const iconsRef = React.useRef<HTMLDivElement>(null);
  const procRef = React.useRef<HTMLDivElement>(null);
  const procPRef = React.useRef<HTMLParagraphElement>(null);
  const procCtaRef = React.useRef<HTMLAnchorElement>(null);
  const cardsRef = React.useRef<HTMLDivElement>(null);
  const skyRef = React.useRef<HTMLDivElement>(null);
  const plateRef = React.useRef<HTMLDivElement>(null);
  const camRef = React.useRef<HTMLDivElement>(null);
  const blackoutRef = React.useRef<HTMLDivElement>(null);
  const manRef = React.useRef<HTMLElement>(null);
  const trackRef = React.useRef<HTMLDivElement>(null);
  const navLogoRef = React.useRef<HTMLAnchorElement>(null);
  const navCtaRef = React.useRef<HTMLAnchorElement>(null);
  const linksRef = React.useRef<HTMLDivElement>(null);

  const primaryHref = isAuthenticated ? '/dashboard' : '/signup';
  const primaryLabel = isAuthenticated ? 'Open dashboard' : 'Get started';

  React.useEffect(() => {
    const root = rootRef.current;
    const story = storyRef.current;
    const heroH = heroHRef.current;
    const word = wordRef.current;
    const iconsEl = iconsRef.current;
    const proc = procRef.current;
    const procP = procPRef.current;
    const procCta = procCtaRef.current;
    const cardsEl = cardsRef.current;
    const sky = skyRef.current;
    const plate = plateRef.current;
    const cam = camRef.current;
    const blackout = blackoutRef.current;
    const man = manRef.current;
    const track = trackRef.current;

    if (
      !root || !story || !heroH || !word || !iconsEl || !proc || !procP ||
      !procCta || !cardsEl || !sky || !plate || !cam || !blackout || !man || !track
    ) {
      return;
    }

    const RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const smooth = !RM && window.matchMedia('(pointer: fine)').matches;

    // Build headline chars & pixel icons once
    word.innerHTML = '';
    iconsEl.innerHTML = '';
    const chars = [...HEADLINE_TEXT].map((c) => {
      const s = document.createElement('span');
      s.className = 'vl-ch';
      s.textContent = c === ' ' ? '\u00a0' : c;
      word.appendChild(s);
      return s;
    });
    const icEls = ICONS.map((m) => {
      const d = document.createElement('div');
      d.className = 'vl-ic';
      d.innerHTML = svgIcon(m);
      d.style.opacity = '0';
      iconsEl.appendChild(d);
      return d;
    });
    const NL = chars.filter((_, i) => HEADLINE_TEXT[i] !== ' ').length;

    // Build 12 editorial cards
    cardsEl.innerHTML = '';
    const cards = CARD_ART.map(([g, cell]) => {
      const d = document.createElement('div');
      d.className = 'vl-card';
      d.style.backgroundImage = `url("${GRID_PATHS[g]}")`;
      d.style.backgroundPosition = `${cell % 2 ? 100 : 0}% ${cell > 1 ? 100 : 0}%`;
      cardsEl.appendChild(d);
      return d as HTMLDivElement & { _p?: number[] };
    });

    // Build horizontal Manifesto track
    track.innerHTML = '';
    const T: Array<{ el: HTMLElement; type: 'w' | 's'; t?: number }> = [];

    const addWords = (str: string, grey = false) => {
      str.split(' ').forEach((w) => {
        const s = document.createElement('span');
        s.className = 'vl-mw' + (grey ? ' g' : '');
        [...w].forEach((c) => {
          const ch = document.createElement('span');
          ch.className = 'vl-mch';
          ch.textContent = c;
          s.appendChild(ch);
        });
        track.appendChild(s);
        T.push({ el: s, type: 'w' });
      });
    };

    const makeSticker = (txt: string, bg: string, rot: number, small = false) => {
      const s = document.createElement('span');
      s.className = 'vl-sticker' + (small ? ' sm' : '');
      s.style.background = bg;
      s.textContent = txt;
      s.dataset.rot = String(rot);
      return s;
    };

    const makeSpark = () => {
      const s = document.createElement('span');
      s.className = 'vl-spark';
      s.innerHTML =
        '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 0c.8 5.6 3.6 8.6 10 10-6.4 1.4-9.2 4.4-10 10-.8-5.6-3.6-8.6-10-10 6.4-1.4 9.2-4.4 10-10z" fill="currentColor"/></svg>';
      s.dataset.rot = '0';
      return s;
    };

    const put = (el: HTMLElement, type: 'w' | 's') => {
      track.appendChild(el);
      T.push({ el, type });
    };

    // Intro two-line block
    const introB = document.createElement('div');
    introB.className = 'vl-intro-block';
    const l1 = document.createElement('div');
    l1.className = 'vl-intro-row';
    const l2 = document.createElement('div');
    l2.className = 'vl-intro-row';
    const mk = (parent: HTMLElement, str: string, grey = false) => {
      const s = document.createElement('span');
      s.className = 'vl-mw' + (grey ? ' g' : '');
      [...str].forEach((c) => {
        const ch = document.createElement('span');
        ch.className = 'vl-mch';
        ch.textContent = c;
        s.appendChild(ch);
      });
      parent.appendChild(s);
      return s;
    };
    const iw = [
      mk(l1, 'Turning', true),
      mk(l1, 'lectures'),
      mk(l2, 'into'),
      mk(l2, 'daily'),
      mk(l2, 'habits.', true),
    ];
    introB.append(l1, l2);
    const s1 = makeSticker('structured', '#e4e9c6', -6, true);
    s1.classList.add('abs');
    s1.style.left = '0';
    s1.style.top = '-0.95em';
    const s2 = makeSticker('zero overwhelm', '#f6f8ec', 4, true);
    s2.classList.add('abs');
    s2.style.left = '3.6em';
    s2.style.top = '-1.1em';
    const s3 = makeSticker('your own pace', '#e4e9c6', -3, true);
    s3.classList.add('abs');
    s3.style.left = '0.6em';
    s3.style.bottom = '-1em';
    introB.append(s1, s2, s3);
    track.appendChild(introB);
    iw.forEach((el) => T.push({ el, type: 'w' }));
    [s1, s2, s3].forEach((el) => T.push({ el, type: 's' }));

    addWords('Crafting', true);
    const stk = document.createElement('span');
    stk.className = 'vl-stack';
    const a1 = makeSticker('focused', '#e4e9c6', -6);
    const a2 = makeSticker('day by day', '#f6f8ec', 5, true);
    stk.append(a1, a2);
    track.appendChild(stk);
    T.push({ el: a1, type: 's' }, { el: a2, type: 's' });
    addWords('learning', true);
    addWords('journeys.');
    put(makeSpark(), 's');
    addWords('Vitamin');
    addWords('—', true);
    addWords('a calm', true);
    put(makeSticker('YouTube', '#e4e9c6', -5), 's');
    addWords('study workspace', false);
    addWords('that breaks', true);
    addWords('long videos into', false);
    put(makeSticker('real chapters', '#f6f8ec', 4), 's');
    addWords('so you actually', true);
    addWords('finish what you start.', false);

    const endPad = document.createElement('span');
    endPad.className = 'vl-endpad';
    track.appendChild(endPad);

    const procWords = [...proc.querySelectorAll<HTMLElement>('.vl-w')];
    const skyWords = [...sky.querySelectorAll<HTMLElement>('.vl-t .vl-w')];
    const navEls = linksRef.current ? [...linksRef.current.children] as HTMLElement[] : [];

    // Layout & measurement
    let W = window.innerWidth;
    let Hh = window.innerHeight;
    let u = 1;
    let n = 1;
    let cw = 200;
    let mob = false;
    let L: Array<{ l: number; r: number }> = [];
    let fullW = 0;
    let icw = 56;
    let gap = 12;

    const measure = () => {
      chars.forEach((c) => {
        c.style.transform = '';
      });
      const wr = word.getBoundingClientRect();
      L = chars.map((c) => {
        const r = c.getBoundingClientRect();
        return { l: r.left - wr.left, r: r.right - wr.left };
      });
      fullW = wr.width;
      icw = parseFloat(getComputedStyle(root).getPropertyValue('--ic')) || 56;
      gap = icw * 0.2;
    };

    const size = () => {
      W = window.innerWidth;
      Hh = window.innerHeight;
      mob = W < 820 && W < Hh * 1.1;
      u = Math.min(W / 1440, Hh / 800);
      n = mob ? Math.min(1, W / 560) : Math.max(0.68, Math.min(W / 1440, 1.2));
      root.style.setProperty('--u', `${u}px`);
      root.style.setProperty('--n', `${n}px`);
      const hfs = mob ? Math.min(W * 0.115, Hh * 0.085) : Math.min(W * 0.072, Hh * 0.13);
      root.style.setProperty('--hfs', `${hfs}px`);
      root.style.setProperty('--ic', `${hfs * 0.6}px`);
      root.style.setProperty('--pfs', `${mob ? Math.min(W * 0.082, 38) : Math.min(W * 0.034, Hh * 0.062)}px`);
      root.style.setProperty('--sfs', `${mob ? Math.min(W * 0.088, 42) : Math.min(W * 0.042, Hh * 0.078)}px`);
      root.style.setProperty('--mfs', `${mob ? Math.min(W * 0.105, Hh * 0.072) : Math.min(W * 0.05, Hh * 0.098)}px`);
      root.style.setProperty('--camw', `${mob ? Math.min(W * 0.6, Hh * 0.34) : Math.min(W * 0.21, Hh * 0.38)}px`);
      cw = mob ? Math.min(W * 0.3, Hh * 0.2) : Math.min(W / 1440, Hh / 780) * 218;
      cardsEl.style.setProperty('--cw', String(cw));
      measure();
    };

    const iconsLeft = (k: number) => {
      let c = 0;
      for (let i = 0; i < k; i++) if (HEADLINE_TEXT[i] !== ' ') c++;
      return Math.ceil((ICONS.length * (NL - c)) / NL);
    };

    const groupLayout = (k: number) => {
      const m = iconsLeft(k);
      const lw = k && L[k - 1] ? L[k - 1].r : 0;
      const iw = m ? m * icw + (m - 1) * gap : 0;
      const gw = lw + (k && m ? gap * 1.5 : 0) + iw;
      const start = (W - gw) / 2;
      const icx: number[] = [];
      for (let j = 0; j < m; j++) {
        icx.push(start + lw + (k && m ? gap * 1.5 : 0) + j * (icw + gap));
      }
      return { shift: start - (W - fullW) / 2, icx, m };
    };

    const gapStep = (R: number) => (2 * Math.asin(Math.min(1, (cw * CARD_GAP) / (2 * R))) * 180) / Math.PI;
    const fanPose = (i: number): number[] => {
      if (mob) {
        const R = W * 1.35;
        const ang = (i - 2.5) * gapStep(R);
        const cx = W * 0.5;
        const cy = Hh * 0.86 + R;
        const a = (ang * Math.PI) / 180;
        return [cx + R * Math.sin(a), cy - R * Math.cos(a) + cw * 0.2, ang, 1, 1];
      }
      const R = (1250 * W) / 1440;
      const ang = ((i - 2.5) * gapStep(R) * Math.PI) / 180;
      const cx = W * 0.52;
      const cy = Hh * 0.86 + R;
      return [cx + R * Math.sin(ang) - W * 0.02, cy - R * Math.cos(ang), (ang * 180) / Math.PI, 1, 1];
    };
    const scatPose = (i: number): number[] => {
      const s = (mob && i < 6 ? SCAT_M : SCAT)[i];
      return [s[0] * W, (s[1] - (Hh < 500 && s[1] < 0.1 ? 0.08 : 0)) * Hh, s[2], 1, i < 6 ? 1 : 0];
    };
    const pilePose = (i: number): number[] => [
      W * 0.5 + ((i % 3) - 1) * cw * 0.08,
      Hh * 0.62 + (((i * 7) % 5) - 2) * cw * 0.04,
      (i % 2 ? 1 : -1) * (4 + i * 1.3),
      1,
      1,
    ];
    const arcPose = (i: number, rot: number): number[] => {
      const N = 12;
      const slot = (((i + rot) % N) + N) % N - 5.5;
      const R = mob ? W * 1.2 : (900 * W) / 1440;
      const cx = W * 0.5;
      const cy = Hh * (mob ? 0.76 : 0.82) + R;
      const ang = slot * gapStep(R);
      const a = (ang * Math.PI) / 180;
      const vis = Math.abs(ang) < 62 ? 1 : 0;
      return [cx + R * Math.sin(a), cy - R * Math.cos(a), ang, 1, vis];
    };
    const mix = (A: number[], B: number[], t: number) => A.map((v, i) => lerp(v, B[i], t));

    const t0 = performance.now();
    let sy = window.scrollY;
    let ty = window.scrollY;
    let lastWheel = 0;
    let lastTime = 0;
    let FDT = 16.67;
    let rafId = 0;
    let procShown = false;
    let procT = 0;
    let skyShown = false;
    let skyT = 0;
    let skyP = 0;

    const intro = (time: number) => {
      const t = RM ? 99 : (time - t0) / 1000;
      navEls.forEach((a, i) => {
        const p = eOut(inv(0.15 + i * 0.03, 0.38 + i * 0.03, t));
        a.style.opacity = String(p);
        a.style.transform = `translateY(${(1 - p) * 6}px)`;
      });
      if (navCtaRef.current) {
        const cp = eOut(inv(0.18, 0.4, t));
        navCtaRef.current.style.clipPath = `inset(0 0 0 ${(1 - cp) * 100}% round 17px)`;
      }
      if (navLogoRef.current) {
        navLogoRef.current.style.opacity = String(eOut(inv(0.1, 0.32, t)));
      }

      const k = t < MORPH0 ? 0 : Math.min(chars.length, Math.floor((t - MORPH0) / STEP) + 1);
      const target = groupLayout(k);
      const morphDone = t >= MORPH0 + STEP * chars.length;
      const stVal = t < MORPH0 ? 0 : morphDone ? 1 : ((t - MORPH0) % STEP) / STEP;
      const prevL = groupLayout(Math.max(0, k - 1));
      const sp = k === 0 ? 1 : eGlide(clamp(stVal / 0.75, 0, 1));
      const shift = lerp(prevL.shift, target.shift, k >= chars.length && morphDone ? 1 : sp);

      chars.forEach((c, i) => {
        if (i < k - 1 || t > MORPH0 + STEP * chars.length + 0.15) {
          c.style.opacity = '1';
          c.style.clipPath = 'none';
        } else if (i === k - 1) {
          const q = clamp((t - MORPH0 - i * STEP) / STEP, 0, 1);
          const r = eOut(inv(0.28, 0.88, q));
          c.style.opacity = r > 0 ? '1' : '0';
          c.style.clipPath = `inset(0 ${(1 - r) * 100}% 0 0)`;
        } else {
          c.style.opacity = '0';
        }
        c.style.transform = `translateX(${shift}px)`;
      });

      const consumedNow = ICONS.length - target.m;
      const consumedPrev = ICONS.length - prevL.m;
      icEls.forEach((el, j) => {
        let op = 0;
        let tr = '';
        const landT = 0.35 + j * 0.06;
        if (t >= landT && j >= consumedPrev) {
          const idx = j - consumedPrev;
          const fromX = prevL.icx[idx] ?? prevL.icx[prevL.icx.length - 1] ?? 0;
          if (j < consumedNow) {
            const q = clamp(stVal / 0.62, 0, 1);
            const sY = lerp(1, 0.16, eOut(clamp(q / 0.45, 0, 1)));
            const sX = lerp(1, 1.25, eOut(clamp(q / 0.45, 0, 1)));
            const rot = lerp(0, -28, eOut(clamp(q / 0.45, 0, 1))) + lerp(0, -56, eInOut(clamp((q - 0.45) / 0.55, 0, 1)));
            op = 1 - eOut(clamp((q - 0.55) / 0.45, 0, 1));
            tr = `translate(${fromX}px,0) rotate(${rot}deg) scale(${sX},${sY})`;
          } else {
            const toX = target.icx[j - consumedNow] ?? fromX;
            const x = lerp(fromX, toX, k === 0 ? 1 : sp);
            const pop = eBack(clamp((t - landT) / 0.32, 0, 1));
            op = clamp((t - landT) / 0.15, 0, 1);
            tr = `translate(${x}px,0) scale(${pop})`;
          }
        }
        if (t > MORPH0 + STEP * chars.length + 0.25) op = 0;
        el.style.opacity = String(op);
        el.style.transform = tr;
      });
      return t;
    };

    const render = (time: number) => {
      const t = intro(time);
      const y = sy;
      const sTop = story.offsetTop;
      const sLen = Math.max(1, story.offsetHeight - Hh);
      const p = clamp((y - sTop) / sLen, 0, 1);

      const pScat = eInOut(inv(0.004, 0.085, p));
      const pPile = eInOut(inv(0.21, 0.31, p));
      const pArc = eGlide(inv(0.31, 0.41, p));
      const pRot = eInOut(inv(0.41, 0.57, p));
      const pSkyRaw = eInOut(inv(0.62, 0.74, p));
      const pCam = inv(0.74, 0.88, p);
      const pZoomRaw = Math.pow(inv(0.88, 0.97, p), 1.6);

      const hr = heroH.getBoundingClientRect().top;
      const navB = 78 * n;
      const hf = parseFloat(getComputedStyle(heroH).fontSize) || 72;
      heroH.style.opacity = String(inv(navB + hf * 0.5, navB + hf * 1.8, hr));

      if (p > 0.078 && !procShown) {
        procShown = true;
        procT = time;
      }
      if (p < 0.05 && procShown) procShown = false;
      proc.style.opacity = String(inv(0.05, 0.075, p));
      const pt = procShown ? (time - procT) / 1000 : -1;
      procWords.forEach((w, i) => {
        const q = eOut(inv(i * 0.1, i * 0.1 + 0.5, pt));
        w.style.opacity = String(q);
        w.style.transform = `translateY(${(1 - q) * 0.35}em)`;
        w.style.filter = `blur(${(1 - q) * 6}px)`;
      });
      const qp = eOut(inv(0.65, 1.15, pt));
      const qc = eOut(inv(0.8, 1.3, pt));
      procP.style.opacity = String(qp);
      procP.style.transform = `translateY(${(1 - qp) * 8}px)`;
      procCta.style.opacity = String(qc);
      procCta.style.transform = `translateY(${(1 - qc) * 8}px)`;
      proc.style.visibility = p < 0.02 && !procShown ? 'hidden' : 'visible';

      const rotSteps = -pRot * 3;
      let cardLag = 0;
      cards.forEach((c, i) => {
        const isHero = i < 6;
        let fan = isHero ? fanPose(i) : [W * 0.5, Hh * 1.4, 0, 1, 0];
        if (isHero) {
          const ord = CARD_ORDER.indexOf(i);
          const q = clamp((t - CARD_START[ord]) / 0.7, 0, 1);
          const e = eBack(q);
          fan = [fan[0], lerp(Hh + cw * 1.2, fan[1], e), fan[2] + (1 - e) * 8, 1, q > 0 ? 1 : 0];
        }
        let pose = mix(fan, scatPose(i), pScat);
        if (pPile > 0) pose = mix(pose, pilePose(i), pPile);
        if (pArc > 0) {
          const A = arcPose(i, rotSteps);
          pose = mix(pose, A, pArc);
          pose[4] = pArc >= 1 ? A[4] : lerp(pose[4], 1, pArc);
        }
        if (pPile > 0 && i >= 8) pose[4] = Math.max(pose[4], pPile);

        if (c._p) {
          cardLag = Math.max(
            cardLag,
            Math.hypot(c._p[0] - pose[0], c._p[1] - pose[1]),
            Math.abs(c._p[2] - pose[2]) * 3,
          );
        }
        if (!c._p || p < 0.0005 || RM) {
          c._p = pose.slice();
        } else {
          const k = 1 - Math.pow(1 - (0.058 + (i % 4) * 0.008), FDT / 16.67);
          c._p = c._p.map((v, j) => v + (pose[j] - v) * k);
        }
        pose = c._p;
        c.style.opacity = String(pose[4]);
        c.style.transform = `translate(${pose[0]}px,${pose[1]}px) rotate(${pose[2]}deg) scale(${pose[3]})`;
      });

      const arcDone = pRot >= 1 && cardLag < 3;
      const skyTarget = arcDone || RM ? pSkyRaw : 0;
      skyP += (skyTarget - skyP) * (Math.abs(skyTarget - skyP) < 0.002 ? 1 : 1 - Math.pow(1 - 0.09, FDT / 16.67));
      const pSky = skyP;

      if (pSky > 0) {
        sky.style.visibility = 'visible';
        const w0 = mob ? 0.42 : 0.17;
        const h0 = mob ? 0.16 : 0.2;
        const cyo = mob ? -0.06 : -0.12;
        const ww = lerp(w0, 1, pSky);
        const hh = lerp(h0, 1, pSky);
        const oy = lerp(cyo, 0, pSky);
        const insX = ((1 - ww) / 2) * 100;
        const insT = ((1 - hh) / 2 + oy) * 100;
        const insB = ((1 - hh) / 2 - oy) * 100;
        sky.style.clipPath = `inset(${insT}% ${insX}% ${insB}% ${insX}% round ${lerp(22, 0, pSky)}px)`;
        sky.style.transform = 'translate(-50%,-50%)';
        plate.style.transform = `scale(${lerp(1.18, 1, pSky)})`;
      } else {
        sky.style.visibility = 'hidden';
      }

      if (pSky >= 1 && !skyShown) {
        skyShown = true;
        skyT = time;
      }
      const tt = skyShown ? (time - skyT) / 1000 : -1;
      skyWords.forEach((w, i) => {
        const d = i < 3 ? i * 0.12 : 0.42 + (i - 3) * 0.12;
        const q = eOut(inv(d, d + 0.55, tt));
        w.style.opacity = String(q);
        w.style.transform = `translateY(${(1 - q) * 0.3}em)`;
        w.style.filter = `blur(${(1 - q) * 6}px)`;
      });

      const bob = Math.sin((time / 1000) * 1.6) * 6 * n;
      const pZoom = pZoomRaw * inv(0.9, 1, skyP);
      const yaw = lerp(-10, 10, eInOut(pCam));
      const zs = 1 + pZoom * pZoom * 26;
      cam.style.transformOrigin = '50% 42%';
      cam.style.transform = `translate(-50%,-50%) translateY(${bob * (1 - pZoom)}px) perspective(900px) rotateY(${yaw}deg) scale(${zs * lerp(0.5, 1, pSky)})`;
      blackout.style.opacity = String(inv(0.45, 0.85, pZoom));

      root.classList.toggle('dark-nav', p > 0.985 || y > man.offsetTop - Hh * 0.5);

      const mTop = man.offsetTop;
      const mLen = Math.max(1, man.offsetHeight - Hh);
      const mp = clamp((y - mTop) / mLen, 0, 1);
      const tw = track.scrollWidth;
      const startX = mob ? W * 0.08 : W * 0.06;
      const endX = -(tw - W * 0.88);
      const tx = lerp(startX, endX, mp);
      track.style.transform = `translate(${tx}px,-50%)`;

      const enter = y > mTop - Hh * 0.2;
      T.forEach((o) => {
        const r = o.el.getBoundingClientRect();
        const vis = enter && r.left < W * (mob ? 0.92 : 0.86);
        if (o.type === 'w') {
          if (vis && !o.t) o.t = time;
          const wt = o.t ? (time - o.t) / 1000 : -1;
          [...o.el.children].forEach((ch, ci) => {
            const el = ch as HTMLElement;
            const q = eOut(inv(ci * 0.032, ci * 0.032 + 0.45, wt));
            el.style.opacity = String(q);
            el.style.transform = `translateY(${(1 - q) * 0.5}em) rotate(${(1 - q) * 12}deg)`;
          });
        } else {
          if (vis && !o.t) o.t = time + 100;
          const stTime = o.t ? (time - o.t) / 1000 : -1;
          const q = stTime < 0 ? 0 : eBack(clamp(stTime / 0.45, 0, 1));
          const rot = Number(o.el.dataset.rot || 0);
          o.el.style.transform = `scale(${q}) rotate(${rot * q + (1 - q) * -12}deg)`;
        }
      });
    };

    const loop = (time: number) => {
      if (performance.now() - lastWheel > 250 && Math.abs(window.scrollY - ty) > 2) {
        ty = window.scrollY;
      }
      const dt = Math.min(1000, time - (lastTime || time));
      lastTime = time;
      sy += (ty - sy) * (Math.abs(ty - sy) < 0.5 ? 1 : 1 - Math.pow(1 - 0.07, dt / 16.67));
      if (!smooth) sy = window.scrollY;
      FDT = dt;
      render(time);
      rafId = requestAnimationFrame(loop);
    };

    const onWheel = (e: WheelEvent) => {
      if (!smooth || e.ctrlKey) return;
      lastWheel = performance.now();
      e.preventDefault();
      ty = clamp(
        ty + e.deltaY * 0.78 * (e.deltaMode === 1 ? 32 : 1),
        0,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      window.scrollTo(0, ty);
    };
    const onScroll = () => {
      if (Math.abs(window.scrollY - ty) > 2) ty = window.scrollY;
    };
    const onKeyDown = () => {
      ty = window.scrollY;
    };

    const anchorHandler = (e: Event) => {
      const a = e.currentTarget as HTMLAnchorElement;
      const id = a.getAttribute('href')?.slice(1);
      if (!id) return;
      let y = 0;
      if (id === 'process') y = story.offsetTop + (story.offsetHeight - window.innerHeight) * 0.16;
      else if (id === 'product') y = story.offsetTop + (story.offsetHeight - window.innerHeight) * 0.75;
      else if (id === 'manifesto') y = man.offsetTop;
      e.preventDefault();
      ty = y;
      if (!smooth) window.scrollTo({ top: y, behavior: RM ? 'auto' : 'smooth' });
      else window.scrollTo(0, y);
      sy = window.scrollY;
    };

    const anchors = [...root.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')];
    anchors.forEach((a) => a.addEventListener('click', anchorHandler));
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('keydown', onKeyDown, { passive: true });
    window.addEventListener('resize', size);

    const start = () => {
      size();
      rafId = requestAnimationFrame(loop);
    };
    if (document.fonts?.ready) {
      document.fonts.ready.then(start).catch(start);
    } else {
      start();
    }

    return () => {
      cancelAnimationFrame(rafId);
      anchors.forEach((a) => a.removeEventListener('click', anchorHandler));
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', size);
    };
  }, []);

  return (
    <div ref={rootRef} className="vit-landing" id="top">
      <nav className="vl-nav" aria-label="Primary navigation">
        <a ref={navLogoRef} href="#top" className="vl-logo-link" aria-label="Vitamin home">
          <img src="/vitamin-logo.jpg" alt="Vitamin" className="vl-logo-img" />
        </a>

        <div ref={linksRef} className="vl-links">
          <a className="on" href="#top">Home</a>
          <a href="#process">How it works</a>
          <a href="#product">Workspace</a>
          <a href="#manifesto">Manifesto</a>
        </div>

        <div className="vl-nav-actions">
          {!isAuthenticated && (
            <Link to="/login" className="vl-ghost-link">
              Sign in
            </Link>
          )}
          <Link ref={navCtaRef} to={primaryHref} className="vl-cta">
            {primaryLabel}
            <ArrowIcon />
          </Link>
        </div>
      </nav>

      <main>
        <section ref={storyRef} className="vl-story" id="story">
          <header className="vl-hero">
            <div
              ref={heroHRef}
              className="vl-hero-h"
              role="heading"
              aria-level={1}
              aria-label={HEADLINE_TEXT}
            >
              <div ref={wordRef} className="vl-word" aria-hidden="true" />
              <div ref={iconsRef} className="vl-icons" aria-hidden="true" />
            </div>
          </header>

          <div className="vl-stage">
            <div ref={procRef} className="vl-proc" id="process">
              <h2>
                <span className="vl-w g">From</span>{' '}
                <span className="vl-w">YouTube</span>{' '}
                <span className="vl-w">
                  <span
                    className="vl-chip"
                    style={{ backgroundImage: `url("${GRID_PATHS.C}")` }}
                  />
                </span>{' '}
                <span className="vl-w g">to</span>{' '}
                <span className="vl-w">mastery</span>
                <br />
                <span className="vl-w">paced</span>{' '}
                <span className="vl-w g">into</span>{' '}
                <span className="vl-w">daily</span>{' '}
                <span className="vl-w">chapters</span>
              </h2>
              <p ref={procPRef}>
                Turn long educational videos into focused, day-by-day learning plans.
              </p>
              <Link ref={procCtaRef} to={primaryHref} className="vl-cta">
                {isAuthenticated ? 'Go to dashboard' : 'Start your first course'}
                <ArrowIcon />
              </Link>
            </div>

            <div ref={cardsRef} className="vl-cards" aria-hidden="true" />

            <div ref={skyRef} className="vl-sky" id="product">
              <div
                ref={plateRef}
                className="vl-plate"
                style={{ backgroundImage: 'url("/landing/sky-plate.jpg")' }}
              />
              <div ref={camRef} className="vl-obj-wrap" role="img" aria-label="Vitamin study player">
                <img
                  src="/landing/focus-object.jpg"
                  alt=""
                  className="vl-obj-img"
                />
              </div>
              <div className="vl-t vl-t1">
                <span className="vl-w g">Not</span>{' '}
                <span className="vl-w g">just</span>{' '}
                <span className="vl-w">bookmarks</span>
              </div>
              <div className="vl-t vl-t2">
                <span className="vl-w g">Courses</span>{' '}
                <span className="vl-w">you</span>{' '}
                <span className="vl-w g">actually</span>{' '}
                <span className="vl-w">finish</span>
              </div>
            </div>

            <div ref={blackoutRef} className="vl-blackout" />
          </div>
        </section>

        <section
          ref={manRef}
          className="vl-manifesto"
          id="manifesto"
          aria-label="Turning lectures into daily habits. Crafting focused learning journeys. Vitamin is a calm YouTube study workspace that breaks long videos into real chapters so you actually finish what you start."
        >
          <div className="vl-mstage">
            <div ref={trackRef} className="vl-track" />
          </div>
        </section>
      </main>
    </div>
  );
};
