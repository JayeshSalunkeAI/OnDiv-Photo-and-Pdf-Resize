export const SITE = {
  name: 'OnDiv',
  url: (import.meta.env.PUBLIC_SITE_URL || 'https://ondiv-tools.pages.dev').replace(/\/$/, ''),
  title: 'OnDiv — Photo & PDF Resizer for Indian Exams & Forms',
  description:
    'Resize photos for MPSC, GATE, UPSC, IBPS, Aadhaar, PAN, Voter ID and driving licence, compress PDFs, and print photo sheets. Free, browser-only, no uploads.',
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

export type PhotoPresetKind = 'photo' | 'signature';
export type PhotoPresetGroup = 'exams' | 'ids' | 'passport';
export type PhotoPresetUnit = 'mm' | 'in' | 'px';

export interface PhotoPresetSource {
  label: string;
  url: string;
}

export interface PhotoPreset {
  id: string;
  name: string;
  group: PhotoPresetGroup;
  kind: PhotoPresetKind;
  w: number;
  h: number;
  unit: PhotoPresetUnit;
  dpi: number;
  minKB?: number;
  maxKB: number;
  format: 'image/jpeg';
  note: string;
  official: boolean;
  source?: PhotoPresetSource;
  /** Keep the source scan's own dimensions and only enforce the KB range. */
  preserveDimensions?: boolean;
}

export const PHOTO_PRESET_GROUPS = [
  {
    id: 'exams',
    label: 'Indian exams',
    description: 'MPSC, GATE, UPSC, SSC, NTA, IBPS/SBI',
  },
  {
    id: 'ids',
    label: 'Indian IDs',
    description: 'Aadhaar, PAN, Voter ID, driving licence',
  },
  {
    id: 'passport',
    label: 'Passport & visa',
    description: 'India and international passport photos',
  },
] as const satisfies readonly {
  id: PhotoPresetGroup;
  label: string;
  description: string;
}[];

export const PHOTO_PRESETS: readonly PhotoPreset[] = [
  {
    id: 'passport',
    name: 'Passport',
    group: 'passport',
    kind: 'photo',
    w: 35,
    h: 45,
    unit: 'mm',
    dpi: 300,
    maxKB: 100,
    format: 'image/jpeg',
    note: '35 × 45 mm · common in India, UK and Schengen',
    official: false,
  },
  {
    id: 'us',
    name: 'US passport / visa',
    group: 'passport',
    kind: 'photo',
    w: 2,
    h: 2,
    unit: 'in',
    dpi: 300,
    maxKB: 240,
    format: 'image/jpeg',
    note: '2 × 2 in · 600 × 600 px at 300 DPI',
    official: true,
    source: {
      label: 'US State Department photo rules',
      url: 'https://travel.state.gov/content/travel/en/passports/how-apply/photos.html',
    },
  },
  {
    id: 'schengen',
    name: 'Schengen visa',
    group: 'passport',
    kind: 'photo',
    w: 35,
    h: 45,
    unit: 'mm',
    dpi: 300,
    maxKB: 100,
    format: 'image/jpeg',
    note: '35 × 45 mm · plain light background',
    official: false,
  },
  {
    id: 'uk',
    name: 'UK passport',
    group: 'passport',
    kind: 'photo',
    w: 35,
    h: 45,
    unit: 'mm',
    dpi: 300,
    maxKB: 100,
    format: 'image/jpeg',
    note: '35 × 45 mm · plain light background',
    official: true,
    source: {
      label: 'GOV.UK passport photo rules',
      url: 'https://www.gov.uk/photos-for-passports',
    },
  },
  {
    id: 'canada',
    name: 'Canada passport',
    group: 'passport',
    kind: 'photo',
    w: 50,
    h: 70,
    unit: 'mm',
    dpi: 300,
    maxKB: 240,
    format: 'image/jpeg',
    note: '50 × 70 mm · 300 DPI',
    official: true,
    source: {
      label: 'Canada passport photo rules',
      url: 'https://www.canada.ca/en/immigration-refugees-citizenship/services/canadian-passports/photos.html',
    },
  },
  {
    id: 'china',
    name: 'China visa',
    group: 'passport',
    kind: 'photo',
    w: 33,
    h: 48,
    unit: 'mm',
    dpi: 300,
    maxKB: 100,
    format: 'image/jpeg',
    note: '33 × 48 mm · white background',
    official: false,
  },
  {
    id: 'id',
    name: 'ID card photo',
    group: 'passport',
    kind: 'photo',
    w: 25,
    h: 35,
    unit: 'mm',
    dpi: 300,
    maxKB: 100,
    format: 'image/jpeg',
    note: '25 × 35 mm · common form size',
    official: false,
  },
  {
    id: 'mpsc-photo',
    name: 'MPSC photo',
    group: 'exams',
    kind: 'photo',
    w: 35,
    h: 45,
    unit: 'mm',
    dpi: 300,
    maxKB: 50,
    format: 'image/jpeg',
    note: '3.5 × 4.5 cm · solid blue, green or red background preferred · max 50 KB',
    official: true,
    source: {
      label: 'MPSC application instructions',
      url: 'https://mpsconline.gov.in/Guidelines/Instructions_for_Filling_the_Application_Form.pdf',
    },
  },
  {
    id: 'mpsc-signature',
    name: 'MPSC signature',
    group: 'exams',
    kind: 'signature',
    w: 35,
    h: 15,
    unit: 'mm',
    dpi: 300,
    maxKB: 50,
    format: 'image/jpeg',
    note: '3.5 × 1.5 cm · black ink on white paper · max 50 KB',
    official: true,
    source: {
      label: 'MPSC application instructions',
      url: 'https://mpsconline.gov.in/Guidelines/Instructions_for_Filling_the_Application_Form.pdf',
    },
  },
  {
    id: 'gate-photo',
    name: 'GATE 2026 photo',
    group: 'exams',
    kind: 'photo',
    w: 35,
    h: 45,
    unit: 'mm',
    dpi: 300,
    minKB: 5,
    maxKB: 600,
    format: 'image/jpeg',
    note: '3.5 × 4.5 cm · white background · face 60–70% · 5–600 KB · 200×260–530×690 px',
    official: true,
    source: {
      label: 'GATE 2026 photograph & signature',
      url: 'https://gate2026.iitg.ac.in/photograph-and-signature.html',
    },
  },
  {
    id: 'gate-signature',
    name: 'GATE 2026 signature',
    group: 'exams',
    kind: 'signature',
    w: 500,
    h: 160,
    unit: 'px',
    dpi: 300,
    minKB: 3,
    maxKB: 300,
    format: 'image/jpeg',
    note: '500 × 160 px (within 250×80–580×180) · black or dark blue ink · 3–300 KB',
    official: true,
    source: {
      label: 'GATE 2026 photograph & signature',
      url: 'https://gate2026.iitg.ac.in/photograph-and-signature.html',
    },
  },
  {
    id: 'upsc-photo',
    name: 'UPSC photo',
    group: 'exams',
    kind: 'photo',
    w: 35,
    h: 45,
    unit: 'mm',
    dpi: 300,
    minKB: 20,
    maxKB: 200,
    format: 'image/jpeg',
    note: 'Passport-size crop · plain white background · face at least 75% · 20–200 KB; UPSC does not publish pixels',
    official: true,
    source: {
      label: 'UPSC photo & signature instructions',
      url: 'https://upsconline.nic.in/caf/assets/PDF/instruction-photo-signature-upload-upsc.pdf',
    },
  },
  {
    id: 'upsc-signature',
    name: 'UPSC triple signature',
    group: 'exams',
    kind: 'signature',
    w: 500,
    h: 500,
    unit: 'px',
    dpi: 300,
    minKB: 20,
    maxKB: 100,
    format: 'image/jpeg',
    note: 'Three signatures stacked vertically · 350–500 px · black ink · 20–100 KB',
    official: true,
    source: {
      label: 'UPSC photo & signature instructions',
      url: 'https://upsconline.nic.in/caf/assets/PDF/instruction-photo-signature-upload-upsc.pdf',
    },
  },
  {
    id: 'ssc-signature',
    name: 'SSC signature',
    group: 'exams',
    kind: 'signature',
    w: 60,
    h: 20,
    unit: 'mm',
    dpi: 300,
    minKB: 10,
    maxKB: 20,
    format: 'image/jpeg',
    note: '6.0 × 2.0 cm · black ink · 10–20 KB (some notices ask 4.0 × 2.0 cm)',
    official: true,
    source: {
      label: 'SSC CGL 2026 notice',
      url: 'https://ssc.gov.in/api/attachment/uploads/masterData/NoticeBoards/Notice_of_adv_cgl_2026.pdf',
    },
  },
  {
    id: 'nta-photo',
    name: 'NTA NEET / JEE photo',
    group: 'exams',
    kind: 'photo',
    w: 35,
    h: 45,
    unit: 'mm',
    dpi: 300,
    minKB: 10,
    maxKB: 200,
    format: 'image/jpeg',
    note: 'Passport-size crop · white background · face 80% · 10–200 KB; NTA does not publish pixels',
    official: true,
    source: {
      label: 'NEET (UG) 2026 information bulletin',
      url: 'https://cdnbbsr.s3waas.gov.in/s37bc1ec1d9c3426357e69acd5bf320061/uploads/2026/02/202602081576322299.pdf',
    },
  },
  {
    id: 'nta-signature',
    name: 'NTA NEET / JEE signature',
    group: 'exams',
    kind: 'signature',
    w: 0,
    h: 0,
    unit: 'px',
    dpi: 300,
    minKB: 10,
    maxKB: 100,
    format: 'image/jpeg',
    preserveDimensions: true,
    note: 'Keep the scan’s own proportions · 10–100 KB; NTA publishes no pixel size',
    official: true,
    source: {
      label: 'NEET (UG) 2026 information bulletin',
      url: 'https://cdnbbsr.s3waas.gov.in/s37bc1ec1d9c3426357e69acd5bf320061/uploads/2026/02/202602081576322299.pdf',
    },
  },
  {
    id: 'ibps-photo',
    name: 'IBPS / SBI photo',
    group: 'exams',
    kind: 'photo',
    w: 200,
    h: 230,
    unit: 'px',
    dpi: 200,
    minKB: 20,
    maxKB: 50,
    format: 'image/jpeg',
    note: '200 × 230 px · light or white background · 20–50 KB',
    official: true,
    source: {
      label: 'IBPS CRP PO/MT-XVI notification',
      url: 'https://www.ibps.in/wp-content/uploads/Detailed-Notification_CRP-PO-XVI_Final_V1_30.06.2026.pdf',
    },
  },
  {
    id: 'ibps-signature',
    name: 'IBPS / SBI signature',
    group: 'exams',
    kind: 'signature',
    w: 140,
    h: 60,
    unit: 'px',
    dpi: 200,
    minKB: 10,
    maxKB: 20,
    format: 'image/jpeg',
    note: '140 × 60 px · black ink on white paper · 10–20 KB',
    official: true,
    source: {
      label: 'IBPS CRP PO/MT-XVI notification',
      url: 'https://www.ibps.in/wp-content/uploads/Detailed-Notification_CRP-PO-XVI_Final_V1_30.06.2026.pdf',
    },
  },
  {
    id: 'aadhaar-photo',
    name: 'Aadhaar printed photo',
    group: 'ids',
    kind: 'photo',
    w: 35,
    h: 45,
    unit: 'mm',
    dpi: 300,
    maxKB: 0,
    format: 'image/jpeg',
    note: '3.5 × 4.5 cm printed and pasted on the enrolment/update form; UIDAI captures the Aadhaar photo at the centre',
    official: true,
    source: {
      label: 'UIDAI enrolment form instructions',
      url: 'https://uidai.gov.in/images/Form_1_Eng.pdf',
    },
  },
  {
    id: 'pan-photo',
    name: 'PAN photo (Protean)',
    group: 'ids',
    kind: 'photo',
    w: 25,
    h: 35,
    unit: 'mm',
    dpi: 200,
    maxKB: 20,
    format: 'image/jpeg',
    note: '2.5 × 3.5 cm at 200 DPI · white background · max 20 KB on the DSC route',
    official: true,
    source: {
      label: 'Protean PAN DSC specifications',
      url: 'https://tin.tin.proteantech.in/pan/InstructionDSC.html',
    },
  },
  {
    id: 'pan-signature',
    name: 'PAN signature (Protean)',
    group: 'ids',
    kind: 'signature',
    w: 45,
    h: 20,
    unit: 'mm',
    dpi: 200,
    maxKB: 10,
    format: 'image/jpeg',
    note: '4.5 × 2 cm at 200 DPI · max 10 KB on the DSC route',
    official: true,
    source: {
      label: 'Protean PAN DSC specifications',
      url: 'https://tin.tin.proteantech.in/pan/InstructionDSC.html',
    },
  },
  {
    id: 'voter-photo',
    name: 'Voter ID photo',
    group: 'ids',
    kind: 'photo',
    w: 35,
    h: 45,
    unit: 'mm',
    dpi: 300,
    maxKB: 2048,
    format: 'image/jpeg',
    note: '3.5 × 4.5 cm · white background · unsigned · portal accepts JPG up to 2 MB',
    official: true,
    source: {
      label: 'ECI Form 6',
      url: 'https://voters.eci.gov.in/formspdf/Form_6_English.pdf',
    },
  },
  {
    id: 'dl-photo',
    name: 'Driving licence photo',
    group: 'ids',
    kind: 'photo',
    w: 420,
    h: 525,
    unit: 'px',
    dpi: 300,
    minKB: 10,
    maxKB: 20,
    format: 'image/jpeg',
    note: '420 × 525 px · white or light background · Sarathi asks 10–20 KB (CMVR Form 2 caps at 50 KB)',
    official: true,
    source: {
      label: 'Sarathi photo & signature guide',
      url: 'https://sarathi.parivahan.gov.in/sarathiservice/pdf/PhotoSign.pdf',
    },
  },
  {
    id: 'dl-signature',
    name: 'Driving licence signature',
    group: 'ids',
    kind: 'signature',
    w: 256,
    h: 64,
    unit: 'px',
    dpi: 300,
    minKB: 10,
    maxKB: 20,
    format: 'image/jpeg',
    note: '256 × 64 px · black ink on white paper · 10–20 KB',
    official: true,
    source: {
      label: 'Sarathi photo & signature guide',
      url: 'https://sarathi.parivahan.gov.in/sarathiservice/pdf/PhotoSign.pdf',
    },
  },
];

export const POPULAR_PRESET_IDS = [
  'mpsc-photo',
  'gate-photo',
  'upsc-photo',
  'ibps-photo',
  'aadhaar-photo',
  'pan-photo',
  'voter-photo',
  'dl-photo',
  'passport',
] as const;

export function getPhotoPreset(id: string): PhotoPreset | undefined {
  return PHOTO_PRESETS.find((preset) => preset.id === id);
}

export const POPULAR_PRESETS = POPULAR_PRESET_IDS.map((id) => getPhotoPreset(id)).filter(
  (preset): preset is PhotoPreset => Boolean(preset),
);

export function presetPixels(preset: PhotoPreset): { width: number; height: number } | null {
  if (preset.preserveDimensions) return null;
  if (preset.unit === 'px') {
    return { width: Math.round(preset.w), height: Math.round(preset.h) };
  }
  const factor = preset.unit === 'mm' ? preset.dpi / 25.4 : preset.dpi;
  return {
    width: Math.round(preset.w * factor),
    height: Math.round(preset.h * factor),
  };
}

export function presetSizeLabel(preset: PhotoPreset): string {
  if (preset.preserveDimensions) return 'Original scan';
  if (preset.unit === 'px') return `${preset.w} × ${preset.h} px`;
  return `${preset.w} × ${preset.h} ${preset.unit}`;
}

export function presetPixelLabel(preset: PhotoPreset): string {
  const pixels = presetPixels(preset);
  return pixels ? `${pixels.width} × ${pixels.height} px` : 'Original scan';
}

export function presetKbLabel(preset: PhotoPreset): string {
  if (preset.minKB && preset.maxKB) return `${preset.minKB}–${preset.maxKB} KB`;
  if (preset.maxKB) return `≤ ${preset.maxKB} KB`;
  return 'No published KB limit';
}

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
