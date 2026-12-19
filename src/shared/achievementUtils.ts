import type {
  AchievementEntry,
  AchievementMonth,
  AchievementSector,
  CivicReport,
  KwaraLga,
  KwaraMda,
  KwaraProject,
  ProjectSector,
} from './types.ts';

export const ACHIEVEMENT_MONTHS: readonly AchievementMonth[] = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export const ACHIEVEMENT_YEARS: readonly number[] = [2026, 2025, 2024] as const;

const MONTH_INDEX: Record<AchievementMonth, number> = {
  Jan: 0,
  Feb: 1,
  Mar: 2,
  Apr: 3,
  May: 4,
  Jun: 5,
  Jul: 6,
  Aug: 7,
  Sep: 8,
  Oct: 9,
  Nov: 10,
  Dec: 11,
};

export function mapAgencyToAchievementSector(
  agency: KwaraMda
): AchievementSector {
  switch (agency) {
    case 'Ministry of Health':
      return 'Health';
    case 'Ministry of Works & Transport':
      return 'Works';
    case 'Ministry of Energy (Power / IBEDC Liaison)':
      return 'Energy';
    case 'Kwara Water Corporation / RUWASA':
      return 'Water';
    case 'Ministry of Education':
      return 'Schools';
    case 'KWEPA (Environment)':
      return 'Environment';
    case 'KWARTMA (Traffic)':
      return 'Traffic';
    default:
      return 'Civic';
  }
}

export function formatResolvedTitle(report: CivicReport): string {
  const summary = report.formal_summary.trim().replace(/\.+$/, '');
  if (!summary) {
    return `${report.lga} Civic Resolution (${report.id})`;
  }
  if (summary.length <= 72) {
    return summary;
  }
  const cut = summary.slice(0, 69);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trim()}...`;
}

export function buildAchievementFromResolvedReport(
  report: CivicReport,
  now: Date = new Date()
): AchievementEntry {
  const year = now.getUTCFullYear();
  const monthIdx = now.getUTCMonth();
  const month = ACHIEVEMENT_MONTHS[monthIdx] || 'Dec';
  const day = String(now.getUTCDate()).padStart(2, '0');
  const monthNum = String(monthIdx + 1).padStart(2, '0');
  const completedDate = `${year}-${monthNum}-${day}`;

  const impactNote = report.official_reply?.trim()
    ? report.official_reply.trim()
    : `Resolved by ${report.agency} in ${report.lga} LGA following citizen verification (${report.id}).`;

  return {
    id: `ACH-${report.id}`,
    title: formatResolvedTitle(report),
    lga: report.lga,
    agency: report.agency,
    sector: mapAgencyToAchievementSector(report.agency),
    year,
    month,
    completed_date: completedDate,
    citizen_verifications: Math.max(1, report.confirmations),
    impact_note: impactNote,
    source_report_id: report.id,
    photo_data_url: report.photo_data_url || null,
    official_reply: report.official_reply || null,
  };
}

export function mapProjectSectorToAchievementSector(
  sector: ProjectSector
): AchievementSector {
  switch (sector) {
    case 'Roads':
      return 'Roads';
    case 'Schools':
      return 'Schools';
    case 'Health':
      return 'Health';
    case 'Water':
      return 'Water';
    case 'Environment':
      return 'Environment';
  }
}

export function buildAchievementFromCompletedProject(
  project: KwaraProject,
  now: Date = new Date()
): AchievementEntry {
  const year = now.getUTCFullYear();
  const monthIdx = now.getUTCMonth();
  const month = ACHIEVEMENT_MONTHS[monthIdx] || 'Dec';
  const day = String(now.getUTCDate()).padStart(2, '0');
  const monthNum = String(monthIdx + 1).padStart(2, '0');
  const completedDate = `${year}-${monthNum}-${day}`;

  const impactNote = project.summary.trim()
    ? project.summary.trim()
    : `Completed ${project.sector.toLowerCase()} delivery by ${project.agency} in ${project.lga} LGA (${project.id}).`;

  return {
    id: `ACH-${project.id}`,
    title: project.title.trim(),
    lga: project.lga,
    agency: project.agency,
    sector: mapProjectSectorToAchievementSector(project.sector),
    year,
    month,
    completed_date: completedDate,
    citizen_verifications: 1,
    impact_note: impactNote,
    source_report_id: null,
    source_project_id: project.id,
    photo_data_url: project.photo_data_url || null,
    official_reply: null,
  };
}

export function sortAchievementsNewestFirst(
  items: readonly AchievementEntry[]
): AchievementEntry[] {
  return [...items].sort((a, b) => {
    const dateCmp = b.completed_date.localeCompare(a.completed_date);
    if (dateCmp !== 0) return dateCmp;
    if (b.year !== a.year) return b.year - a.year;
    const monthDiff = MONTH_INDEX[b.month] - MONTH_INDEX[a.month];
    if (monthDiff !== 0) return monthDiff;
    // Prefer live promoted items above static seed entries on same date
    const aPromoted = a.source_report_id || a.source_project_id ? 1 : 0;
    const bPromoted = b.source_report_id || b.source_project_id ? 1 : 0;
    if (bPromoted !== aPromoted) return bPromoted - aPromoted;
    return b.citizen_verifications - a.citizen_verifications;
  });
}

export interface AchievementFilterParams {
  scope: 'lga' | 'all';
  selectedLga: KwaraLga;
  year: 'All' | number;
  month: 'All' | AchievementMonth;
}

export function filterAchievements(
  achievements: readonly AchievementEntry[],
  filters: AchievementFilterParams
): AchievementEntry[] {
  const filtered = achievements.filter((item) => {
    const matchesLga =
      filters.scope === 'all' || item.lga === filters.selectedLga;
    const matchesYear = filters.year === 'All' || item.year === filters.year;
    const matchesMonth =
      filters.month === 'All' || item.month === filters.month;
    return matchesLga && matchesYear && matchesMonth;
  });

  return sortAchievementsNewestFirst(filtered);
}

export function buildLedgerSummarySpeech(
  filtered: readonly AchievementEntry[],
  filters: AchievementFilterParams
): string {
  const areaLabel =
    filters.scope === 'all' ? 'across Kwara State' : `in ${filters.selectedLga} LGA`;
  const timeParts: string[] = [];
  if (filters.month !== 'All') timeParts.push(filters.month);
  if (filters.year !== 'All') timeParts.push(String(filters.year));
  const timeLabel = timeParts.length > 0 ? ` for ${timeParts.join(' ')}` : '';

  if (filtered.length === 0) {
    return `There are no verified deliveries recorded ${areaLabel}${timeLabel} yet. Try clearing the year, month, or local government filter to hear more Kwara State achievements.`;
  }

  const countWord =
    filtered.length === 1 ? '1 verified delivery' : `${filtered.length} verified deliveries`;
  const highlights = filtered
    .slice(0, 3)
    .map(
      (item) =>
        `${item.title} in ${item.lga}, completed ${item.month} ${item.year}, verified by ${item.citizen_verifications} citizens`
    )
    .join('. ');

  return `KwaraTrack Public Achievement Ledger shows ${countWord} ${areaLabel}${timeLabel}. Highlights include: ${highlights}.`;
}

export function buildAchievementCardSpeech(item: AchievementEntry): string {
  return `${item.title}, delivered in ${item.lga} LGA by ${item.agency} in ${item.month} ${item.year}, verified by ${item.citizen_verifications} citizens. ${item.impact_note}`;
}
