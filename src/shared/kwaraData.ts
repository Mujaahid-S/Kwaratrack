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
  'Ministry of Energy (Power / IBEDC Liaison)',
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

export interface KwaraLocalArea {
  name: string;
  lga: KwaraLga;
  lat: number;
  lng: number;
}

export const KWARA_LOCAL_AREAS: readonly KwaraLocalArea[] = [
  // Ilorin West
  { name: 'Asa Dam', lga: 'Ilorin West', lat: 8.4638, lng: 4.5396 },
  { name: 'Taiwo', lga: 'Ilorin West', lat: 8.4966, lng: 4.5421 },
  { name: 'Unity Road', lga: 'Ilorin West', lat: 8.4912, lng: 4.5528 },
  { name: 'Adewole', lga: 'Ilorin West', lat: 8.4815, lng: 4.5184 },
  { name: 'Oja Oba', lga: 'Ilorin West', lat: 8.5014, lng: 4.5498 },
  { name: 'Baboko', lga: 'Ilorin West', lat: 8.4986, lng: 4.5364 },
  { name: 'Mandate', lga: 'Ilorin West', lat: 8.4774, lng: 4.5065 },
  { name: 'Surulere', lga: 'Ilorin West', lat: 8.4932, lng: 4.5312 },
  // Ilorin South
  { name: 'Tanke', lga: 'Ilorin South', lat: 8.4799, lng: 4.6231 },
  { name: 'Oke Odo', lga: 'Ilorin South', lat: 8.4734, lng: 4.6365 },
  { name: 'Gaa Akanbi', lga: 'Ilorin South', lat: 8.4665, lng: 4.5812 },
  { name: 'Fate', lga: 'Ilorin South', lat: 8.4938, lng: 4.5974 },
  { name: 'Basin', lga: 'Ilorin South', lat: 8.4991, lng: 4.5882 },
  { name: 'Pipeline', lga: 'Ilorin South', lat: 8.4762, lng: 4.5985 },
  { name: 'Kulende', lga: 'Ilorin South', lat: 8.5138, lng: 4.6024 },
  // Ilorin East
  { name: 'Sango', lga: 'Ilorin East', lat: 8.5262, lng: 4.6042 },
  { name: 'Maraba', lga: 'Ilorin East', lat: 8.5086, lng: 4.5718 },
  { name: 'Zango', lga: 'Ilorin East', lat: 8.5218, lng: 4.5944 },
  { name: 'Oke Oyi', lga: 'Ilorin East', lat: 8.5754, lng: 4.7186 },
  // Offa
  { name: 'Owode Market', lga: 'Offa', lat: 8.1491, lng: 4.7207 },
  { name: 'Offa Township', lga: 'Offa', lat: 8.1512, lng: 4.7195 },
  { name: 'Ijagbo', lga: 'Offa', lat: 8.1742, lng: 4.7138 },
  // Edu
  { name: 'Lafiagi', lga: 'Edu', lat: 8.8528, lng: 5.4164 },
  { name: 'Tsaragi', lga: 'Edu', lat: 8.8231, lng: 4.9582 },
  { name: 'Bacita', lga: 'Edu', lat: 9.0772, lng: 4.9488 },
  // Moro
  { name: 'Malete', lga: 'Moro', lat: 8.7165, lng: 4.4694 },
  { name: 'Shao', lga: 'Moro', lat: 8.5912, lng: 4.5582 },
  { name: 'Bode Saadu', lga: 'Moro', lat: 8.9395, lng: 4.7824 },
  // Irepodun
  { name: 'Omu-Aran', lga: 'Irepodun', lat: 8.1394, lng: 5.1026 },
  { name: 'Ajase-Ipo', lga: 'Irepodun', lat: 8.2335, lng: 4.8124 },
  { name: 'Esie', lga: 'Irepodun', lat: 8.1984, lng: 4.8891 },
  // Other Kwara LGAs
  { name: 'Patigi Central', lga: 'Patigi', lat: 8.7285, lng: 5.7556 },
  { name: 'Kaiama Township', lga: 'Kaiama', lat: 9.6053, lng: 3.9411 },
  { name: 'Kosubosu', lga: 'Baruten', lat: 9.5754, lng: 3.2468 },
  { name: 'Afon', lga: 'Asa', lat: 8.3168, lng: 4.5256 },
  { name: 'Share', lga: 'Ifelodun', lat: 8.8174, lng: 4.9718 },
  { name: 'Erin-Ile', lga: 'Oyun', lat: 8.1065, lng: 4.7034 },
  { name: 'Araromi-Opin', lga: 'Ekiti', lat: 8.0712, lng: 5.2428 },
  { name: 'Owu-Isin', lga: 'Isin', lat: 8.2586, lng: 5.0412 },
  { name: 'Iloffa', lga: 'Oke Ero', lat: 8.0938, lng: 5.1462 },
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
    photo_data_url:
      'https://upload.wikimedia.org/wikipedia/commons/5/50/Concrete_road_construction_in_Bogije%2C_Lagos_Sate%2C_Nigeria.jpg',
    timeline: {
      started: 'Mar 2026',
      current_stage: 'Asphalt Base & Culverts',
      target: 'Feb 2027',
    },
    progress_confirmations: 19,
    lat: 8.4799,
    lng: 4.6231,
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
    photo_data_url:
      'https://upload.wikimedia.org/wikipedia/commons/0/0e/A%26E_Specialist_hospital_Gombe%2C_Gombe_STATE_Nigeria.jpg',
    timeline: {
      started: 'Jun 2026',
      current_stage: 'Commissioned & Live',
      target: 'Dec 2026',
    },
    progress_confirmations: 42,
    lat: 8.1512,
    lng: 4.7195,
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
    photo_data_url:
      'https://upload.wikimedia.org/wikipedia/commons/1/15/Ningi_built_borehole.jpg',
    timeline: {
      started: 'May 2026',
      current_stage: 'Pipeline Trenching',
      target: 'Apr 2027',
    },
    progress_confirmations: 11,
    lat: 8.8528,
    lng: 5.4164,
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
    photo_data_url:
      'https://upload.wikimedia.org/wikipedia/commons/f/f8/A_primary_school_in_Kano_state_of_Nigeria.jpg',
    timeline: {
      started: 'Feb 2026',
      current_stage: 'Roofing Trusses',
      target: 'Jan 2027',
    },
    progress_confirmations: 8,
    lat: 8.1394,
    lng: 5.1026,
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
    photo_data_url:
      'https://upload.wikimedia.org/wikipedia/commons/5/54/WUSE_MARKET_ENTRANCE_GATE_ABUJA_NIGERIA.jpg',
    timeline: {
      started: 'Apr 2026',
      current_stage: 'Skip Bay Paving',
      target: 'Jan 2027',
    },
    progress_confirmations: 24,
    lat: 8.4966,
    lng: 4.5421,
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
    photo_data_url:
      'https://upload.wikimedia.org/wikipedia/commons/c/c7/Road_construction%2C_Kafanchan.jpg',
    timeline: {
      started: 'Jul 2026',
      current_stage: 'Side Drain Lining',
      target: 'Mar 2027',
    },
    progress_confirmations: 15,
    lat: 8.7112,
    lng: 4.5318,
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
    photo_data_url:
      'https://upload.wikimedia.org/wikipedia/commons/9/9c/Walkway_at_a_Hospital_in_Nigeria.jpg',
    timeline: {
      started: 'Jan 2026',
      current_stage: 'Handed Over',
      target: 'Nov 2026',
    },
    progress_confirmations: 31,
    lat: 8.7285,
    lng: 5.7556,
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
    photo_data_url:
      'https://upload.wikimedia.org/wikipedia/commons/8/8f/An_empty_road_at_night_in_kano_city%2C_Northern_Nigeria.jpg',
    timeline: {
      started: 'Aug 2026',
      current_stage: 'Pole Mounting (84/140)',
      target: 'Feb 2027',
    },
    progress_confirmations: 13,
    lat: 9.6053,
    lng: 3.9411,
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
    source_project_id: 'PRJ-02',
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
    source_project_id: 'PRJ-07',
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

export function getLgaCoordinates(lga: KwaraLga): { lat: number; lng: number } {
  const match = KWARA_LGA_COORDS.find((item) => item.lga === lga);
  return match ? { lat: match.lat, lng: match.lng } : { ...DEFAULT_COORDS };
}

export function buildGoogleMapsPinUrl(lat: number, lng: number): string {
  const safeLat = Number.isFinite(lat) ? lat : DEFAULT_COORDS.lat;
  const safeLng = Number.isFinite(lng) ? lng : DEFAULT_COORDS.lng;
  return `https://www.google.com/maps?q=${safeLat.toFixed(5)},${safeLng.toFixed(5)}`;
}

export function isKwaraLga(value: string): value is KwaraLga {
  return (KWARA_LGAS as readonly string[]).includes(value);
}

export function isKwaraMda(value: string): value is KwaraMda {
  return (KWARA_MDAS as readonly string[]).includes(value);
}

export function isProjectSector(value: string): value is ProjectSector {
  return (
    value === 'Roads' ||
    value === 'Schools' ||
    value === 'Health' ||
    value === 'Water' ||
    value === 'Environment'
  );
}

export function detectNearestKwaraArea(
  lat: number,
  lng: number,
  lga: KwaraLga
): string {
  const areasInLga = KWARA_LOCAL_AREAS.filter((a) => a.lga === lga);
  if (areasInLga.length === 0) return lga;

  const isInsideKwara =
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= KWARA_BOUNDS.minLat &&
    lat <= KWARA_BOUNDS.maxLat &&
    lng >= KWARA_BOUNDS.minLng &&
    lng <= KWARA_BOUNDS.maxLng;

  if (!isInsideKwara) {
    return areasInLga[0].name;
  }

  let closest = areasInLga[0];
  let minDistSq = Infinity;
  for (const area of areasInLga) {
    const dLat = lat - area.lat;
    const dLng = lng - area.lng;
    const distSq = dLat * dLat + dLng * dLng;
    if (distSq < minDistSq) {
      minDistSq = distSq;
      closest = area;
    }
  }
  return closest.name;
}

export function formatLgaWithArea(
  lga: KwaraLga,
  areaOrLandmark?: string | null
): string {
  const cleanArea = areaOrLandmark?.trim();
  if (!cleanArea || cleanArea.toLowerCase() === lga.toLowerCase()) {
    return lga;
  }
  return `${lga} (${cleanArea})`;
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
