export const SITE = {
  name: 'OnDiv',
  url: (import.meta.env.PUBLIC_SITE_URL || 'https://ondiv-tools.pages.dev').replace(/\/$/, ''),
  title: 'OnDiv — Free Photo & PDF Resizer, Compressor & Photo Sheet',
  description:
    'Resize and compress photos or PDFs for government forms. Exact dimensions, target file sizes, batch mode, printable photo sheets. Free, no uploads, no account.',
  locale: 'en',
  ogImage: '/og.png',
  twitter: '',
} as const;

export const NAV = [
  { href: '/photo/', label: 'Photo' },
  { href: '/pdf/', label: 'PDF' },
  { href: '/photo-sheet/', label: 'Photo sheet' },
  { href: '/guides/', label: 'Guides' },
] as const;

export const PHOTO_PRESETS = [
  {
    id: 'passport',
    name: 'Passport',
    w: 35,
    h: 45,
    unit: 'mm' as const,
    dpi: 300,
    maxKB: 100,
    format: 'image/jpeg',
    note: '35 × 45 mm · common in India, UK, Schengen',
  },
  {
    id: 'us',
    name: 'US passport / visa',
    w: 2,
    h: 2,
    unit: 'in' as const,
    dpi: 300,
    maxKB: 240,
    format: 'image/jpeg',
    note: '2 × 2 in · 600 × 600 px at 300 DPI',
  },
  {
    id: 'schengen',
    name: 'Schengen visa',
    w: 35,
    h: 45,
    unit: 'mm' as const,
    dpi: 300,
    maxKB: 100,
    format: 'image/jpeg',
    note: '35 × 45 mm · white background',
  },
  {
    id: 'uk',
    name: 'UK passport',
    w: 35,
    h: 45,
    unit: 'mm' as const,
    dpi: 300,
    maxKB: 100,
    format: 'image/jpeg',
    note: '35 × 45 mm · plain background',
  },
  {
    id: 'canada',
    name: 'Canada passport',
    w: 50,
    h: 70,
    unit: 'mm' as const,
    dpi: 300,
    maxKB: 240,
    format: 'image/jpeg',
    note: '50 × 70 mm · 300 DPI',
  },
  {
    id: 'china',
    name: 'China visa',
    w: 33,
    h: 48,
    unit: 'mm' as const,
    dpi: 300,
    maxKB: 100,
    format: 'image/jpeg',
    note: '33 × 48 mm · white background',
  },
  {
    id: 'id',
    name: 'ID card photo',
    w: 25,
    h: 35,
    unit: 'mm' as const,
    dpi: 300,
    maxKB: 100,
    format: 'image/jpeg',
    note: '25 × 35 mm · common form size',
  },
] as const;

export type PhotoPreset = (typeof PHOTO_PRESETS)[number];

export const PAGE_SIZES = {
  a4: { name: 'A4', w: 210, h: 297, unit: 'mm' },
  letter: { name: 'Letter', w: 215.9, h: 279.4, unit: 'mm' },
  a5: { name: 'A5', w: 148, h: 210, unit: 'mm' },
  legal: { name: 'Legal', w: 215.9, h: 355.6, unit: 'mm' },
  photo4x6: { name: '4 × 6 in', w: 101.6, h: 152.4, unit: 'mm' },
  photo5x7: { name: '5 × 7 in', w: 127, h: 177.8, unit: 'mm' },
} as const;

export type PageSizeKey = keyof typeof PAGE_SIZES;

export const GUIDES = [
  {
    href: '/guides/passport-photo-size/',
    kicker: 'Photo specs',
    title: 'Passport photo sizes by country',
    description: '35 × 45 mm, 2 × 2 in, and the pixel sizes that actually matter.',
  },
  {
    href: '/guides/resize-image-to-100kb/',
    kicker: 'Compression',
    title: 'Resize an image to 100 KB',
    description: 'Hit a government upload limit without turning the photo to mush.',
  },
  {
    href: '/guides/compress-pdf-to-200kb/',
    kicker: 'PDF limits',
    title: 'Compress a PDF to 200 KB',
    description: 'What to do when the portal rejects your file for being too large.',
  },
] as const;
