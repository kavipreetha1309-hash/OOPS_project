/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    './index.html',
    './js/**/*.js',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Space Grotesk', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'Consolas', 'monospace'],
      },
      colors: {
        cyber: {
          void: '#050814',
          base: '#080D1C',
          surface: '#0D1528',
          card: '#101A33',
          border: 'rgba(148, 163, 184, 0.14)',
        },
        student: {
          DEFAULT: '#00D4FF',
          bright: '#38E8FF',
          deep: '#0284C7',
          glow: 'rgba(0, 212, 255, 0.35)',
        },
        staff: {
          DEFAULT: '#10B981',
          bright: '#34D399',
          deep: '#047857',
          glow: 'rgba(16, 185, 129, 0.35)',
        },
        xp: {
          purple: '#A855F7',
          indigo: '#6366F1',
        },
        verdict: {
          ac: '#10B981',
          wa: '#F43F5E',
          tle: '#F59E0B',
          ce: '#A855F7',
          re: '#FB923C',
        },
      },
      boxShadow: {
        'neon-blue': '0 0 0 1px rgba(0,212,255,0.28), 0 0 28px rgba(0,212,255,0.18)',
        'neon-blue-lg': '0 0 0 1px rgba(0,212,255,0.45), 0 0 42px rgba(0,212,255,0.28)',
        'neon-emerald': '0 0 0 1px rgba(16,185,129,0.28), 0 0 28px rgba(16,185,129,0.18)',
        'neon-emerald-lg': '0 0 0 1px rgba(16,185,129,0.45), 0 0 42px rgba(16,185,129,0.28)',
        'glass': '0 18px 45px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.08)',
      },
      backgroundImage: {
        'cyber-grid-blue':
          'linear-gradient(to right, rgba(0, 212, 255, 0.055) 1px, transparent 1px), linear-gradient(to bottom, rgba(0, 212, 255, 0.055) 1px, transparent 1px)',
        'cyber-grid-emerald':
          'linear-gradient(to right, rgba(16, 185, 129, 0.055) 1px, transparent 1px), linear-gradient(to bottom, rgba(16, 185, 129, 0.055) 1px, transparent 1px)',
      },
      animation: {
        'pulse-slow': 'pulse 3.5s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'float': 'float 6s ease-in-out infinite',
        'shimmer': 'shimmer 2.4s linear infinite',
        'scan': 'scan 8s linear infinite',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-8px)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        scan: {
          '0%': { transform: 'translateY(-100%)' },
          '100%': { transform: 'translateY(100vh)' },
        },
      },
    },
  },
  plugins: [],
};
