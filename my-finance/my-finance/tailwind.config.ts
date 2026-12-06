import type { Config } from 'tailwindcss'

export default {
  content: ['./src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        navy: { 950: '#070b14', 900: '#0b1220', 800: '#111a2e', 700: '#1a2640' },
        gain: '#10b981',
        loss: '#f87171',
      },
    },
  },
} satisfies Config
