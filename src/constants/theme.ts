/** App colors. The in-game chart uses the paper palette (black ink on white). */
export const Colors = {
  light: {
    text: '#1a1a1a',
    textSecondary: '#60646C',
    background: '#ffffff',
    backgroundElement: '#F0F0F3',
    backgroundSelected: '#E0E1E6',
    border: '#d0d0d4',
    accent: '#1f5fbf',
    danger: '#c62828',
  },
} as const;

export const Paper = {
  ink: '#1a1a1a',
  line: '#555',
  faint: '#9a9a9a',
  field: '#c4c4c4',
  label: '#777',
  shade: '#e9e9e9',
  rowShade: '#f4f4f4',
  pen: '#1f4fa8', // charted marks, like a blue pen on the paper sheet
  highlight: '#ffe08a',
} as const;

export const Spacing = { one: 4, two: 8, three: 16, four: 24, five: 32 } as const;
