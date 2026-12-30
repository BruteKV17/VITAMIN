/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        // CourseIt Design System — exact 10-swatch palette
        'ink-black': '#0f1611',
        'ink-black-2': '#000000',
        'ink-black-3': '#4c4c3d',
        'ink-black-4': '#4b5e1e',
        'paper-white': '#ffffff',
        'paper-white-2': '#fcfcfa',
        'paper-white-3': '#f6f8ec',
        'paper-white-4': '#fafafa',
        'paper-white-5': '#f6f7f1',
        'highlighter-yellow': '#e4e9c6',

        // Semantic aliases mapped strictly to CourseIt tokens
        background: 'var(--surface-canvas)',
        surface: 'var(--color-paper-white)',
        'surface-secondary': 'var(--color-paper-white-5)',
        'surface-tint': 'var(--color-paper-white-3)',
        'surface-subtle': 'var(--color-paper-white-4)',
        border: 'var(--border-hairline)',
        'border-strong': 'var(--border-strong)',
        'secondary-text': 'var(--color-ink-black-3)',
        primary: {
          text: 'var(--color-ink-black)',
          secondary: 'var(--color-ink-black-3)',
          accent: 'var(--color-highlighter-yellow)',
          'accent-ink': 'var(--color-ink-black)',
          'accent-hover': '#dce3b8',
          'accent-muted': 'var(--color-paper-white-3)',
          olive: 'var(--color-ink-black-4)',
        },
        success: 'var(--color-ink-black-4)',
        warning: '#7a5c1d',
        error: '#8f2d27',
      },
      fontFamily: {
        sans: [
          '"Instrument Sans"',
          'Inter',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          'sans-serif',
        ],
        heading: [
          '"Instrument Sans"',
          'Inter',
          'ui-sans-serif',
          'system-ui',
          'sans-serif',
        ],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      fontSize: {
        caption: ['17px', { lineHeight: '1.55', letterSpacing: '0px' }],
        'body-sm': ['18px', { lineHeight: '1.4', letterSpacing: '-0.37px' }],
        subheading: ['22px', { lineHeight: '1.2', letterSpacing: '-0.43px' }],
        'heading-sm': ['30px', { lineHeight: '1.1', letterSpacing: '-0.61px' }],
        heading: ['45px', { lineHeight: '1.08', letterSpacing: '-0.9px' }],
      },
      maxWidth: {
        page: '1180px',
      },
      borderRadius: {
        control: '17px',
        card: '22px',
        nav: '22px',
        lg: '17px',
        xl: '22px',
        '2xl': '22px',
      },
      boxShadow: {
        none: 'none',
        hairline: '0 0 0 1px rgba(15, 22, 17, 0.09)',
        'hairline-inset': '0 0 0 1px rgba(15, 22, 17, 0.09) inset',
        popover: '0 0 0 1px rgba(0, 0, 0, 0.06), 0 18px 50px 0 rgba(0, 0, 0, 0.14)',
        modal: '0 0 0 1px rgba(0, 0, 0, 0.06), 0 18px 50px 0 rgba(0, 0, 0, 0.18)',
      },
      transitionDuration: {
        fast: '140ms',
        normal: '200ms',
        slow: '280ms',
      },
      animation: {
        'fade-in': 'fadeIn 180ms ease-out',
        'slide-up': 'slideUp 220ms cubic-bezier(0.16, 1, 0.3, 1)',
        'pulse-subtle': 'pulseSubtle 1800ms ease-in-out infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        pulseSubtle: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.55' },
        },
      },
    },
  },
  plugins: [],
};
