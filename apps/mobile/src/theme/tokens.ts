// Yanında tasarım belirteçleri: yazı, boşluk, köşe ve hareket değerleri.
// Renkler `theme/colors.ts` içindedir (BNA UI ile ortak). Değerler mantıksal birimdir (pt/dp);
// React Native metinleri sistemin yazı büyütme ayarına göre varsayılan olarak ölçeklenir.

export const typography = {
  display: { fontSize: 36, lineHeight: 44, fontWeight: '700' },
  title: { fontSize: 28, lineHeight: 36, fontWeight: '700' },
  action: { fontSize: 22, lineHeight: 28, fontWeight: '600' }, // Ana işlem metinleri (20–24)
  body: { fontSize: 19, lineHeight: 27, fontWeight: '400' }, // Gövde metinleri (18–20)
  caption: { fontSize: 17, lineHeight: 24, fontWeight: '400' },
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const radius = {
  card: 20, // 16–24 aralığı
  control: 16,
  pill: 999,
} as const;

export const sizes = {
  minTouchTarget: 56, // Birincil butonlar en az 56
  maxContentWidth: 560,
} as const;

export const motion = {
  durationShort: 180,
  durationMedium: 260,
} as const;
