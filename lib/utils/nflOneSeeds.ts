import { NFL_TEAM_LIST } from '@/lib/teamConfig/nflTeams';
import type { Finish, OneSeedTeam, QBGameUse } from '@/lib/data/nflOneSeedsRest';

export type Tier = 'Elite' | 'Strong' | 'Middling';
export type QBUse = 'play' | 'mix' | 'rest';

export const TIERS: { name: Tier; range: string }[] = [
  { name: 'Elite', range: '1st or 2nd' },
  { name: 'Strong', range: '3rd to 5th' },
  { name: 'Middling', range: '6th or lower' },
];

export const FINISH_ORDER: Finish[] = ['won-sb', 'lost-sb', 'lost-conf', 'lost-first'];

export const FINISH_STYLE: Record<
  Finish,
  { label: string; short: string; bg: string; border: string; text: string; tint: string }
> = {
  'won-sb': { label: 'Won Super Bowl', short: 'Won SB', bg: '#0b8239', border: '#0b4d24', text: '#ffffff', tint: '#eef8f1' },
  'lost-sb': { label: 'Lost Super Bowl', short: 'Lost SB', bg: '#a6d96a', border: '#8cc653', text: '#1c1c1c', tint: '#f5fbef' },
  'lost-conf': { label: 'Lost conf title', short: 'Lost conf title', bg: '#e9a23b', border: '#e9a23b', text: '#1c1c1c', tint: '#fffaf0' },
  'lost-first': { label: 'Lost first game', short: 'Lost first game', bg: '#b84a3e', border: '#b84a3e', text: '#ffffff', tint: '#fdf6f5' },
};

export const QB_USE_LABEL: Record<QBUse, string> = {
  rest: 'QB rested throughout',
  mix: 'QB use mixed',
  play: 'QB played through',
};

export const QB_GAME_LABEL: Record<QBGameUse, string> = {
  sat: 'sat out',
  half: 'half or less',
  most: 'played most',
};

export const ROUNDS = ['Divisional', 'Conf title', 'Super Bowl'];

export function ordinal(n: number): string {
  if (n % 100 > 10 && n % 100 < 14) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
}

/** Blended league rank: DVOA two-thirds, SRS one-third; SRS alone with no DVOA. */
export function blendedRank(srsRank: number, dvoaRank: number | null): number {
  return dvoaRank == null ? srsRank : Math.round((2 * dvoaRank + srsRank) / 3);
}

export function tierOfRank(rank: number): Tier {
  return rank <= 2 ? 'Elite' : rank <= 5 ? 'Strong' : 'Middling';
}

export const qualityRank = (t: OneSeedTeam) => blendedRank(t.srsRank, t.dvoaRank);
export const tierOf = (t: OneSeedTeam) => tierOfRank(qualityRank(t));

export function luckLabel(v: number): string {
  return v >= 2.5 ? 'Very lucky' : v >= 1.5 ? 'Lucky' : v > -1 ? 'About right' : 'Unlucky';
}

export function qbUse(t: OneSeedTeam): QBUse {
  const g = t.gamesAfterClinch.map((x) => x.qb);
  if (g.every((x) => x !== 'most')) return 'rest';
  if (g.every((x) => x === 'most')) return 'play';
  return 'mix';
}

export function qbUseDetail(t: OneSeedTeam): string {
  const g = t.gamesAfterClinch;
  if (g.length === 1) return QB_GAME_LABEL[g[0].qb];
  return g.map((x, i) => `game ${i + 1} ${QB_GAME_LABEL[x.qb]}`).join(', ');
}

export function dvoaText(t: OneSeedTeam): string {
  if (t.dvoaRank == null) return '';
  return `${ordinal(t.dvoaRank)}${t.dvoaUnconfirmed ? ' (unconfirmed)' : ''}`;
}

export function signed(v: number): string {
  return `${v > 0 ? '+' : v < 0 ? '\u2212' : ''}${Math.abs(v).toFixed(1)}`;
}

export function countFinishes(teams: OneSeedTeam[]): Record<Finish, number> {
  const c: Record<Finish, number> = { 'won-sb': 0, 'lost-sb': 0, 'lost-conf': 0, 'lost-first': 0 };
  teams.forEach((t) => c[t.finish]++);
  return c;
}

/**
 * Logo slots. Keyed by the abbreviation in the data file, so old abbreviations
 * map to the franchise's current entry in the site's NFL team config. To give
 * a team its own image (a throwback logo, say), add it to LOGO_OVERRIDES as
 * 'ABBR' or 'ABBR-YEAR' pointing at a file under /public.
 */
const LOGO_OVERRIDES: Record<string, string> = {};

const ABBR_ALIASES: Record<string, string> = {
  STL: 'LAR',
  SD: 'LAC',
  OAK: 'LV',
  RAI: 'LV',
  WAS: 'WSH',
};

const LOGO_BY_ABBR = new Map(NFL_TEAM_LIST.map((t) => [t.abbreviation, t.logo]));

export function nflLogoFor(abbr: string, year?: number): string | null {
  const key = abbr.toUpperCase();
  return (
    (year != null ? LOGO_OVERRIDES[`${key}-${year}`] : undefined) ??
    LOGO_OVERRIDES[key] ??
    LOGO_BY_ABBR.get(ABBR_ALIASES[key] ?? key) ??
    null
  );
}
