import { fetchWithRetry } from './nhlApi';
import { fetchNFLSeasonGames } from './nflLeague';
import { NFL_DIVISION_OF, NFL_CONFERENCE_OF } from '@/lib/utils/nflOdds';
import { NFL_TEAM_LIST } from '@/lib/teamConfig/nflTeams';
import { createPerfectPath, ppDvoaRating, ppRating, type PPGame, type PPTeam } from '@/lib/utils/perfectPath';
import { NFL_DVOA, nflDvoaFresh } from '@/lib/data/nflDvoa';

const STANDINGS = 'https://site.api.espn.com/apis/v2/sports/football/nfl/standings';
/** Test seasons used to decide which teams can still make the playoffs. */
export const PP_ALIVE_SIMS = 100000;

export interface PerfectPathData {
  season: number;
  /** True when DVOA (not point differential) is deciding the simulated games. */
  dvoaOdds: boolean;
  teams: PPTeam[];
  games: PPGame[];
  /** Team indexes still in the race, in no particular order. */
  alive: number[];
  finalGames: number;
  /** False if ESPN's eliminated flags could not be loaded. */
  espnFlags: boolean;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
async function fetchEliminated(season: number): Promise<Set<string> | null> {
  try {
    const res = await fetchWithRetry(`${STANDINGS}?season=${season}`, 2);
    const data = await res.json();
    const out = new Set<string>();
    for (const conf of data.children || []) {
      for (const e of conf.standings?.entries || []) {
        const clincher = (e.stats || []).find((s: any) => s.name === 'clincher')?.displayValue;
        if (clincher === 'e') out.add(e.team?.abbreviation);
      }
    }
    return out;
  } catch {
    return null;
  }
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** Standings, remaining schedule and the list of teams still alive (null if ESPN can't be reached). */
export async function loadPerfectPath(season: number): Promise<PerfectPathData | null> {
  let all;
  try {
    all = await fetchNFLSeasonGames(season, 60 * 1000);
  } catch {
    return null;
  }
  if (!all.length) return null;

  const cfg = new Map(NFL_TEAM_LIST.map((t) => [t.abbreviation, t]));
  const abbrs = [...NFL_DIVISION_OF.keys()];
  const idx = new Map(abbrs.map((a, i) => [a, i]));
  const rec = abbrs.map(() => ({ w: 0, l: 0, t: 0, dw: 0, dg: 0, cw: 0, pf: 0, pa: 0 }));

  const games: PPGame[] = [];
  let finalGames = 0;
  for (const g of all) {
    const h = idx.get(g.home);
    const a = idx.get(g.away);
    if (h == null || a == null) continue;
    const div = NFL_DIVISION_OF.get(g.home) === NFL_DIVISION_OF.get(g.away);
    const conf = NFL_CONFERENCE_OF(g.home) === NFL_CONFERENCE_OF(g.away);
    if (!g.final) {
      games.push({ wk: g.week, a, h, div, conf });
      continue;
    }
    finalGames++;
    const H = rec[h];
    const A = rec[a];
    H.pf += g.homeScore; H.pa += g.awayScore;
    A.pf += g.awayScore; A.pa += g.homeScore;
    const hw = g.homeScore > g.awayScore ? 1 : g.homeScore < g.awayScore ? 0 : 0.5;
    if (hw === 1) { H.w++; A.l++; } else if (hw === 0) { A.w++; H.l++; } else { H.t++; A.t++; }
    if (div) { H.dw += hw; A.dw += 1 - hw; }
    if (conf) { H.cw += hw; A.cw += 1 - hw; }
  }

  // DVOA drives the game odds only when this season's table is recent and covers every team.
  const useDvoa = nflDvoaFresh(season) && abbrs.every((ab) => NFL_DVOA[ab] != null);
  const teams: PPTeam[] = abbrs.map((ab, i) => {
    const r = rec[i];
    const c = cfg.get(ab);
    const gp = r.w + r.l + r.t;
    return {
      ab,
      name: c?.name ?? ab,
      city: c?.city ?? '',
      conf: NFL_CONFERENCE_OF(ab) as 'AFC' | 'NFC',
      div: NFL_DIVISION_OF.get(ab)!,
      w: r.w,
      l: r.l,
      t: r.t,
      dW: r.dw,
      cW: r.cw,
      gp,
      pf: r.pf,
      pa: r.pa,
      rating: useDvoa ? ppDvoaRating(NFL_DVOA[ab]) : ppRating(r.pf, r.pa, gp),
      pd: ppRating(r.pf, r.pa, gp),
      primary: c?.colors.primary ?? '#22252a',
      secondary: c?.colors.secondary ?? '#5c5c5c',
      logo: c?.logo ?? '',
    };
  });

  const out = await fetchEliminated(season);
  // Seeded on the number of finished games so the list only moves when a game ends.
  const odds = createPerfectPath(teams, games).playoffOdds(PP_ALIVE_SIMS, 7 + finalGames);
  const alive = teams.map((_, i) => i).filter((i) => odds[i] > 0 && !out?.has(teams[i].ab));

  return { season, teams, games, alive, finalGames, espnFlags: out != null, dvoaOdds: useDvoa };
}
