// Yanında marka paleti. Değerler tek kaynaktan (`brand`) türetilir.
// Kontrast (WCAG): beyaz/petrol 7.0:1, füme/kırık beyaz 11.9:1, ikincil metin/kırık beyaz 5.3:1,
// füme/mercan 4.65:1. Mercan zemin üzerinde BEYAZ metin kullanılmaz (2.7:1 — AA altı).
export const brand = {
  petrol: '#00636B', // Ana marka rengi
  coral: '#FF705B', // Vurgu rengi (zemin/ikon; metin için coralText)
  coralText: '#A8382A', // Açık zeminde mercan tonlu metin (6.1:1)
  cream: '#FAF8F5', // Ana arka plan
  white: '#FFFFFF', // Kart ve yüzeyler
  petrolSoft: '#E8F3F2', // İkincil yüzeyler
  ink: '#243638', // Ana metin
  inkMuted: '#596B6D', // İkincil metin
  line: '#DCE6E4', // Kenarlık ve ayırıcılar
  success: '#1E7A45', // Beyazla 5.3:1
  danger: '#B42318', // Hata — mercandan ayrı (beyazla 6.6:1)
  warning: '#8A5A00',
} as const;

const lightColors = {
  // Base colors
  background: brand.cream,
  foreground: brand.ink,

  // Card colors
  card: brand.white,
  cardForeground: brand.ink,

  // Popover colors
  popover: brand.white,
  popoverForeground: brand.ink,

  // Primary colors
  primary: brand.petrol,
  primaryForeground: brand.white,

  // Secondary colors
  secondary: brand.petrolSoft,
  secondaryForeground: brand.petrol,

  // Muted colors
  muted: brand.petrolSoft,
  mutedForeground: brand.inkMuted,

  // Accent colors (mercan: ölçülü vurgu; üzerindeki metin koyu füme)
  accent: brand.coral,
  accentForeground: brand.ink,

  // Destructive colors
  destructive: brand.danger,
  destructiveForeground: brand.white,

  // Border and input
  border: brand.line,
  input: brand.line,
  ring: brand.petrol,

  // Text colors
  text: brand.ink,
  textMuted: brand.inkMuted,

  // Legacy support for existing components
  tint: brand.petrol,
  icon: brand.inkMuted,
  tabIconDefault: brand.inkMuted,
  tabIconSelected: brand.petrol,

  // BNA UI bileşenlerinin kullandığı sistem renkleri (marka ile hizalandı)
  blue: brand.petrol,
  green: brand.success,
  red: brand.danger,
  orange: brand.coral,
  yellow: '#FFCC00',
  pink: '#FF2D92',
  purple: '#AF52DE',
  teal: brand.petrol,
  indigo: '#5856D6',

  // Semantic states
  success: brand.success,
  successForeground: brand.white,
  warning: brand.warning,
  warningForeground: brand.white,
  info: brand.petrol,
  infoForeground: brand.white,
  error: brand.danger,
  errorForeground: brand.white,
};

// Not: Uygulama şimdilik yalnızca açık temayı kullanır (app.json: userInterfaceStyle "light").
// Koyu tema marka renkleriyle ileride ayrıca tasarlanacak.
const darkColors = {
  // Base colors
  background: '#000000',
  foreground: '#FFFFFF',

  // Card colors
  card: '#1C1C1E',
  cardForeground: '#FFFFFF',

  // Popover colors
  popover: '#18181b',
  popoverForeground: '#FFFFFF',

  // Primary colors
  primary: '#e4e4e7',
  primaryForeground: '#18181b',

  // Secondary colors
  secondary: '#1C1C1E',
  secondaryForeground: '#FFFFFF',

  // Muted colors
  muted: '#78788033',
  mutedForeground: '#a1a1aa',

  // Accent colors
  accent: '#1C1C1E',
  accentForeground: '#FFFFFF',

  // Destructive colors
  destructive: '#dc2626',
  destructiveForeground: '#FFFFFF',

  // Border and input - using alpha values for better blending
  border: '#38383A',
  input: 'rgba(255, 255, 255, 0.15)',
  ring: '#71717a',

  // Text colors
  text: '#FFFFFF',
  textMuted: '#a1a1aa',

  // Legacy support for existing components
  tint: '#FFFFFF',
  icon: '#a1a1aa',
  tabIconDefault: '#a1a1aa',
  tabIconSelected: '#FFFFFF',

  // Default buttons, links, Send button, selected tabs
  blue: '#0A84FF',

  // Success states, FaceTime buttons, completed tasks
  green: '#30D158',

  // Delete buttons, error states, critical alerts
  red: '#FF453A',

  // VoiceOver highlights, warning states
  orange: '#FF9F0A',

  // Notes app accent, Reminders highlights
  yellow: '#FFD60A',

  // Pink accent color for various UI elements
  pink: '#FF375F',

  // Purple accent for creative apps and features
  purple: '#BF5AF2',

  // Teal accent for communication features
  teal: '#64D2FF',

  // Indigo accent for system features
  indigo: '#5E5CE6',

  // Semantic states
  success: '#16a34a',
  successForeground: '#ffffff',
  warning: '#d97706',
  warningForeground: '#ffffff',
  info: '#2563eb',
  infoForeground: '#ffffff',
  error: '#dc2626',
  errorForeground: '#ffffff',
};

export const Colors = {
  light: lightColors,
  dark: darkColors,
};

// Export individual color schemes for easier access
export { darkColors, lightColors };

// Utility type for color keys
export type ColorKeys = keyof typeof lightColors;

// Helper function to get color with opacity (useful for React Native)
export const withOpacity = (color: string, opacity: number) => {
  // Handle rgba colors
  if (color.startsWith('rgba')) {
    return color;
  }

  // Handle hex colors
  if (color.startsWith('#')) {
    const hex = color.replace('#', '');
    const r = parseInt(hex.substr(0, 2), 16);
    const g = parseInt(hex.substr(2, 2), 16);
    const b = parseInt(hex.substr(4, 2), 16);
    return `rgba(${r}, ${g}, ${b}, ${opacity})`;
  }

  return color;
};
