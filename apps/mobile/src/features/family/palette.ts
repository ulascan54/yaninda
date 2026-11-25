import { brand } from '@/theme/colors';

// Durum rozetleri için açık zeminler. Metin renkleri `brand` paletinden; hepsi bu zeminlerde
// AA kontrastını sağlar (success 4.65:1, warning 5.2:1, danger 5.65:1, ink 11.2:1).
export const tint = {
  success: '#E6F2EA',
  warning: '#FBF0DA',
  danger: '#FBEAE8',
  neutral: '#EEF2F1',
  info: brand.petrolSoft,
} as const;
