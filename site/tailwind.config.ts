import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#0a0a0b',
        panel: '#111113',
        'panel-2': '#17171a',
        text: '#ededed',
        muted: '#a1a1aa',
        faint: '#71717a',
        accent: '#7dd3fc',
        green: '#4ade80',
        amber: '#fbbf24',
        red: '#f87171',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 42px rgba(125, 211, 252, 0.16)',
      },
    },
  },
  plugins: [],
} satisfies Config;
