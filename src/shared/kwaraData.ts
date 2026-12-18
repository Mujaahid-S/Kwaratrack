import type {
  AchievementEntry,
  KwaraLga,
  KwaraMda,
  KwaraProject,
  ProjectSector,
} from './types.ts';

export const KWARA_LGAS: readonly KwaraLga[] = [
  'Asa',
  'Baruten',
  'Edu',
  'Ekiti',
  'Ifelodun',
  'Ilorin East',
  'Ilorin South',
  'Ilorin West',
  'Irepodun',
  'Isin',
  'Kaiama',
  'Moro',
  'Offa',
  'Oke Ero',
  'Oyun',
  'Patigi',
] as const;

export const KWARA_MDAS: readonly KwaraMda[] = [
  'Ministry of Works & Transport',
  'Ministry of Education',
  'Ministry of Health',
  'KWEPA (Environment)',
  'Kwara Water Corporation / RUWASA',
  'KWARTMA (Traffic)',
  'KW-IRS (Revenue)',
  'KWASAA (Signage)',
  'Kwara House of Assembly Info Desk',
] as const;

export const PROJECT_SECTORS: readonly ('All' | ProjectSector)[] = [
  'All',
  'Roads',
  'Schools',
  'Health',
  'Water',
  'Environment',
] as const;

export interface LgaCoord {
  lga: KwaraLga;
  lat: number;
  lng: number;
}

// Approximate geographic centers for all 16 Kwara State LGAs
export const KWARA_LGA_COORDS: readonly LgaCoord[] = [
  { lga: 'Asa', lat: 8.33, lng: 4.42 },
  { lga: 'Baruten', lat: 9.18, lng: 3.17 },
  { lga: 'Edu', lat: 8.85, lng: 5.41 },
  { lga: 'Ekiti', lat: 8.05, lng: 5.21 },
  { lga: 'Ifelodun', lat: 8.59, lng: 4.97 },
  { lga: 'Ilorin East', lat: 8.53, lng: 4.62 },
  { lga: 'Ilorin South', lat: 8.47, lng: 4.62 },
  { lga: 'Ilorin West', lat: 8.50, lng: 4.54 },
  { lga: 'Irepodun', lat: 8.14, lng: 5.10 },
  { lga: 'Isin', lat: 8.26, lng: 5.05 },
  { lga: 'Kaiama', lat: 9.60, lng: 3.94 },
  { lga: 'Moro', lat: 8.71, lng: 4.53 },
  { lga: 'Offa', lat: 8.15, lng: 4.72 },
  { lga: 'Oke Ero', lat: 8.09, lng: 5.15 },
  { lga: 'Oyun', lat: 8.21, lng: 4.64 },
  { lga: 'Patigi', lat: 8.73, lng: 5.75 },
] as const;

// Kwara State bounding box (with gentle buffer around state borders)
export const KWARA_BOUNDS = {
  minLat: 7.75,
  maxLat: 10.15,
  minLng: 2.65,
  maxLng: 6.25,
} as const;

export const DEFAULT_LGA: KwaraLga = 'Ilorin South';
export const DEFAULT_COORDS = { lat: 8.4799, lng: 4.6231 };

export interface SamplePrompt {
  id: string;
  label: string;
  languageHint: string;
  text: string;
}

export const SAMPLE_PROMPTS: readonly SamplePrompt[] = [
  {
    id: 'sample-1',
    label: 'Tanke Drainage (Pidgin)',
    languageHint: 'Ilorin South · Heated',
    text: 'Useless contractor! Drainage don block scatter for Tanke junction, omi n wo shop wa since yesterday!',
  },
  {
    id: 'sample-2',
    label: 'Lafiagi Pipe (Yoruba)',
    languageHint: 'Edu · Water utility',
    text: 'E joor, pipe omi ti fo ni Lafiagi community, omi n danu lati ana.',
  },
  {
    id: 'sample-3',
    label: 'Moderation Test',
    languageHint: 'Safety filter check',
    text: 'All of una na nonsense, thief everybody!',
  },
  {
    id: 'sample-4',
    label: 'Tailoring Permit',
    languageHint: 'Civic info desk',
    text: 'Which permit do I need to open a small tailoring shop in Ilorin?',
  },
] as const;

export const SEED_PROJECTS: readonly KwaraProject[] = [
  {
    id: 'PRJ-01',
    title: 'Tanke-Oke Odo Drainage & Road Rehab',
    lga: 'Ilorin South',
    sector: 'Roads',
    agency: 'Ministry of Works & Transport',
    status: 'Ongoing',
    progress: 68,
    summary: 'Stormwater culvert expansion and asphalt resurfacing along Tanke–Oke Odo corridor.',
  },
  {
    id: 'PRJ-02',
    title: 'Offa General Hospital Solar Upgrade',
    lga: 'Offa',
    sector: 'Health',
    agency: 'Ministry of Health',
    status: 'Completed',
    progress: 100,
    summary: '24-hour hybrid solar inverter installation for maternity and emergency wards.',
  },
  {
    id: 'PRJ-03',
    title: 'Lafiagi Community Borehole & Water Reticulation',
    lga: 'Edu',
    sector: 'Water',
    agency: 'Kwara Water Corporation / RUWASA',
    status: 'Ongoing',
    progress: 45,
    summary: 'Motorized borehole network and overhead distribution pipelines serving Lafiagi wards.',
  },
  {
    id: 'PRJ-04',
    title: 'Omu-Aran Model Primary School Renovation',
    lga: 'Irepodun',
    sector: 'Schools',
    agency: 'Ministry of Education',
    status: 'Delayed',
    progress: 30,
    summary: 'Roofing replacement, classroom desks, and perimeter fencing across 12 classrooms.',
  },
  {
    id: 'PRJ-05',
    title: 'Taiwo-Unity Market Waste Hub',
    lga: 'Ilorin West',
    sector: 'Environment',
    agency: 'KWEPA (Environment)',
    status: 'Ongoing',
    progress: 80,
    summary: 'Dedicated roll-on skip transfer bay and daily sanitation pickup for Taiwo–Unity traders.',
  },
  {
    id: 'PRJ-06',
    title: 'Shao-Malete Rural Access Road Grading',
    lga: 'Moro',
    sector: 'Roads',
    agency: 'Ministry of Works & Transport',
    status: 'Ongoing',
    progress: 55,
    summary: 'Laterite grading, side drains, and culvert reinforcement along Shao–Malete corridor.',
  },
  {
    id: 'PRJ-07',
    title: 'Patigi Primary Health Centre Maternity Wing',
    lga: 'Patigi',
    sector: 'Health',
    agency: 'Ministry of Health',
    status: 'Completed',
    progress: 100,
    summary: 'Newly equipped delivery suite, neonatal beds, and cold-chain vaccine storage.',
  },
  {
    id: 'PRJ-08',
    title: 'Kaiama Solar Streetlights Phase 2',
    lga: 'Kaiama',
    sector: 'Roads',
    agency: 'Ministry of Works & Transport',
    status: 'Ongoing',
    progress: 60,
    summary: 'Installation of 140 standalone LED solar street poles along Kaiama township roads.',
  },
] as const;

export const SEED_ACHIEVEMENTS: readonly AchievementEntry[] = [
  {
    id: 'ACH-2026-01',
    title: 'Offa General Hospital Solar Upgrade',
    lga: 'Offa',
    agency: 'Ministry of Health',
    sector: 'Health',
    year: 2026,
    month: 'Dec',
    completed_date: '2026-12-08',
    citizen_verifications: 42,
    impact_note:
      '24-hour hybrid solar inverter system commissioned for maternity and emergency wards, eliminating overnight power interruptions.',
    source_report_id: null,
    photo_data_url: null,
    official_reply: null,
  },
  {
    id: 'ACH-2026-02',
    title: 'Patigi PHC Maternity Wing',
    lga: 'Patigi',
    agency: 'Ministry of Health',
    sector: 'Health',
    year: 2026,
    month: 'Nov',
    completed_date: '2026-11-19',
    citizen_verifications: 31,
    impact_note:
      'Equipped delivery suite, neonatal beds, and solar cold-chain vaccine storage handed over for community maternal care.',
    source_report_id: null,
    photo_data_url: null,
    official_reply: null,
  },
  {
    id: 'ACH-2025-01',
    title: 'Ilorin West Unity-Taiwo Drainage Desilting',
    lga: 'Ilorin West',
    agency: 'Ministry of Works & Transport',
    sector: 'Works',
    year: 2025,
    month: 'Oct',
    completed_date: '2025-10-22',
    citizen_verifications: 58,
    impact_note:
      'Cleared 2.4km of blocked stormwater culverts along Unity–Taiwo commercial corridor to prevent rainy-season market flooding.',
    source_report_id: null,
    photo_data_url: null,
    official_reply: null,
  },
  {
    id: 'ACH-2025-02',
    title: 'Edu Lafiagi Rural Water Extension Phase 1',
    lga: 'Edu',
    agency: 'Kwara Water Corporation / RUWASA',
    sector: 'Water',
    year: 2025,
    month: 'Jul',
    completed_date: '2025-07-14',
    citizen_verifications: 27,
    impact_note:
      'Extended pressurized potable water mains and six public tap stands serving central Lafiagi households.',
    source_report_id: null,
    photo_data_url: null,
    official_reply: null,
  },
  {
    id: 'ACH-2024-01',
    title: 'Moro Shao-Malete Market Solar Borehole',
    lga: 'Moro',
    agency: 'Kwara Water Corporation / RUWASA',
    sector: 'Water',
    year: 2024,
    month: 'Nov',
    completed_date: '2024-11-05',
    citizen_verifications: 36,
    impact_note:
      'Commissioned solar-powered overhead borehole providing steady daily water access for Shao–Malete traders and residents.',
    source_report_id: null,
    photo_data_url: null,
    official_reply: null,
  },
  {
    id: 'ACH-2024-02',
    title: 'Irepodun Omu-Aran Classroom Block Rehab',
    lga: 'Irepodun',
    agency: 'Ministry of Education',
    sector: 'Schools',
    year: 2024,
    month: 'May',
    completed_date: '2024-05-28',
    citizen_verifications: 22,
    impact_note:
      'Completed full roof replacement, ceiling upgrades, and 180 pupil desks across six primary classrooms in Omu-Aran.',
    source_report_id: null,
    photo_data_url: null,
    official_reply: null,
  },
] as const;

export const TOWN_TO_LGA_RULES: ReadonlyArray<{ pattern: RegExp; lga: KwaraLga }> = [
  { pattern: /\b(tanke|oke[\s-]?odo|gaa[\s-]?akanbi|fate|basin|unilorin|pipeline|kulende|ilorin\s+south)\b/i, lga: 'Ilorin South' },
  { pattern: /\b(lafiagi|tsaragi|shonga|bacita|edu)\b/i, lga: 'Edu' },
  { pattern: /\b(offa|owode\s+market|ijagbo)\b/i, lga: 'Offa' },
  { pattern: /\b(malete|shao|bode[\s-]?saadu|jebba|kwasu|moro)\b/i, lga: 'Moro' },
  { pattern: /\b(omu[\s-]?aran|ajase[\s-]?ipo|esie|oro|irepodun)\b/i, lga: 'Irepodun' },
  { pattern: /\b(taiwo|unity\s+(road|market)|oja[\s-]?oba|adewole|baboko|mandate|surulere|ilorin\s+west)\b/i, lga: 'Ilorin West' },
  { pattern: /\b(sango|maraba|zango|oke[\s-]?oyi|ilorin\s+east)\b/i, lga: 'Ilorin East' },
  { pattern: /\b(patigi|lade|kpada)\b/i, lga: 'Patigi' },
  { pattern: /\b(kaiama|kemanji)\b/i, lga: 'Kaiama' },
  { pattern: /\b(baruten|kosubosu|okuta|ilesha\s+baruba|yashikira)\b/i, lga: 'Baruten' },
  { pattern: /\b(afon|otun\s+oro|aboto|asa\b)\b/i, lga: 'Asa' },
  { pattern: /\b(araromi[\s-]?opin|osi|obbo|ekiti)\b/i, lga: 'Ekiti' },
  { pattern: /\b(share|babanla|oke[\s-]?ode|ifelodun)\b/i, lga: 'Ifelodun' },
  { pattern: /\b(owu[\s-]?isin|ijara[\s-]?isin|isin)\b/i, lga: 'Isin' },
  { pattern: /\b(iloffa|odofin|oke[\s-]?ero)\b/i, lga: 'Oke Ero' },
  { pattern: /\b(ilemona|erin[\s-]?ile|ira|oyun)\b/i, lga: 'Oyun' },
];

export function detectNearestKwaraLga(lat: number, lng: number): KwaraLga {
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < KWARA_BOUNDS.minLat ||
    lat > KWARA_BOUNDS.maxLat ||
    lng < KWARA_BOUNDS.minLng ||
    lng > KWARA_BOUNDS.maxLng
  ) {
    return DEFAULT_LGA;
  }

  let closest: KwaraLga = DEFAULT_LGA;
  let minDistSq = Infinity;

  for (const item of KWARA_LGA_COORDS) {
    const dLat = lat - item.lat;
    const dLng = lng - item.lng;
    const distSq = dLat * dLat + dLng * dLng;
    if (distSq < minDistSq) {
      minDistSq = distSq;
      closest = item.lga;
    }
  }

  return closest;
}

export function isKwaraLga(value: string): value is KwaraLga {
  return (KWARA_LGAS as readonly string[]).includes(value);
}

export function isKwaraMda(value: string): value is KwaraMda {
  return (KWARA_MDAS as readonly string[]).includes(value);
}

export function resolveKwaraLgaFromText(text: string, fallbackLga: KwaraLga): KwaraLga {
  const cleaned = text.trim();
  if (!cleaned) return fallbackLga;
  for (const rule of TOWN_TO_LGA_RULES) {
    if (rule.pattern.test(cleaned)) {
      return rule.lga;
    }
  }
  return fallbackLga;
}
