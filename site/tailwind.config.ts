import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#07090d',
        surface: '#0c1017',
        panel: '#10151f',
        'panel-2': '#151c29',
        text: '#eef2f7',
        muted: '#9aa6b8',
        faint: '#6b7788',
        accent: '#34d399',
        'accent-strong': '#10b981',
        green: '#4ade80',
        amber: '#fbbf24',
        red: '#f87171',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 60px rgba(16, 185, 129, 0.16)',
        card: '0 20px 50px rgba(0, 0, 0, 0.42)',
      },
    },
  },
  plugins: [],
} satisfies Config;
