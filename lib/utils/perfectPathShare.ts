import { NFL_TEAM_LIST, type NFLTeamConfig } from '@/lib/teamConfig/nflTeams';
import { NFL_CONFERENCE_OF } from '@/lib/utils/nflOdds';
import { ppLabel, ppOneIn } from '@/lib/utils/perfectPath';

/** A shared path, as it travels in a share link: f=BUF&b=1&p=-,CLE,PIT,NYG&o=0.0031 */
export interface PPShare {
  team: NFLTeamConfig;
  /** true = the 1 seed branch, false = wild card weekend. */
  oneSeed: boolean;
  /** Opponent per round (Wild Card, Divisional, Conference title, Super Bowl); null = anyone. */
  picks: (NFLTeamConfig | null)[];
  /** Chance of the whole path, 0 to 1. */
  odds: number;
  /** Fewer than 20 simulated seasons matched, so the odds are only a ceiling. */
  rare: boolean;
}

const BY_AB = new Map(NFL_TEAM_LIST.map((t) => [t.abbreviation, t]));

export function ppShareQuery(f: string, oneSeed: boolean, picks: (string | null)[], odds: number, rare: boolean): string {
  const q = new URLSearchParams({ f, b: oneSeed ? '1' : '0', p: picks.map((x) => x ?? '-').join(','), o: odds.toPrecision(3) });
  if (rare) q.set('r', '1');
  return q.toString();
}

type Raw = Record<string, string | string[] | undefined> | URLSearchParams;

export function parsePPShare(raw: Raw): PPShare | null {
  const get = (k: string) => {
    const v = raw instanceof URLSearchParams ? raw.get(k) : raw[k];
    return typeof v === 'string' ? v : null;
  };
  const team = BY_AB.get((get('f') ?? '').toUpperCase());
  if (!team) return null;
  const slots = (get('p') ?? '').split(',');
  const picks = [0, 1, 2, 3].map((i) => BY_AB.get((slots[i] ?? '').toUpperCase()) ?? null);
  const o = Number(get('o'));
  return { team, oneSeed: get('b') !== '0', picks, odds: o > 0 && o <= 1 ? o : 0, rare: get('r') === '1' };
}

export const ppShareConf = (s: PPShare) => NFL_CONFERENCE_OF(s.team.abbreviation) || 'Conference';

export function ppShareRounds(s: PPShare): { round: string; opp: NFLTeamConfig | null }[] {
  const names = ['Wild Card', 'Divisional', `${ppShareConf(s)} Title`, 'Super Bowl'];
  return names.map((round, i) => ({ round, opp: s.picks[i] })).slice(s.oneSeed ? 1 : 0);
}

export function ppShareOdds(s: PPShare): { odds: string; label: string } {
  if (!s.odds) return { odds: 'Not in our sims', label: '' };
  return { odds: s.rare ? 'Rarer than 1 in 5,000' : (ppOneIn(s.odds) ?? ''), label: ppLabel(s.odds) };
}

export function ppShareTitle(s: PPShare): string {
  const { odds } = ppShareOdds(s);
  const opps = ppShareRounds(s)
    .map((r) => r.opp?.name)
    .filter(Boolean);
  return `My ${s.team.name} perfect path${opps.length ? `: ${opps.join(', ')}` : ''}${s.odds ? ` (${odds})` : ''}`;
}
