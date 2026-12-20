/**
 * Perfect Path simulation. For one focus team, plays out the rest of the
 * regular season and the playoffs many times, forcing the focus team to win
 * its playoff games and carrying the chance of each of those wins as a weight.
 * Pure and deterministic for a given seed; runs in the browser and in Node.
 *
 * Tiebreakers are approximate: win percentage, then division record (division
 * titles only), then conference record, then a coin flip weighted slightly
 * toward the better team.
 */

export interface PPTeam {
  ab: string;
  name: string;
  city: string;
  conf: 'AFC' | 'NFC';
  div: string;
  w: number;
  l: number;
  t: number;
  /** Division wins, ties counted as half. */
  dW: number;
  /** Conference wins, ties counted as half. */
  cW: number;
  gp: number;
  pf: number;
  pa: number;
  /** Points per game better than average, used for every game's odds: from DVOA when it's loaded, else `pd`. */
  rating: number;
  /** Point differential per game, shrunk toward zero. */
  pd: number;
  primary: string;
  secondary: string;
  logo: string;
}

export interface PPGame {
  wk: number;
  /** Away and home team indexes. */
  a: number;
  h: number;
  div: boolean;
  conf: boolean;
}

export interface PPSim {
  N: number;
  F: number;
  G: number;
  /** 1 if the home team won, per season per remaining game. */
  outc: Uint8Array;
  /** Focus team's seed (1 to 7), 0 if it missed the playoffs. */
  seed: Int8Array;
  /** Opponent team index per round (wild card, divisional, conference, Super Bowl), -1 if none. */
  opp: Int8Array;
  oppSeed: Int8Array;
  /** Chance the focus team wins every playoff game on this season's path. */
  wt: Float32Array;
  /** Chance the focus team wins each round's game. */
  bwin: Float32Array;
  /** Team index at seeds 1 to 7 of the focus team's conference, per season. */
  cs: Int8Array;
}

export const PP_SHRINK = 0.65;
export const PP_HFA = 1.5;
export const PP_SIGMA = 13.5;

export const ppRating = (pf: number, pa: number, gp: number) => (gp ? (PP_SHRINK * (pf - pa)) / gp : 0);

/** Points per game for each point of Total DVOA (%): 5 DVOA points is about 1 point on the scoreboard. */
export const PP_DVOA_PTS = 0.2;
export const ppDvoaRating = (dvoa: number) => PP_DVOA_PTS * dvoa;

function phi(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989423 * Math.exp((-x * x) / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return x > 0 ? 1 - p : p;
}

function rng(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createPerfectPath(teams: PPTeam[], games: PPGame[]) {
  const n = teams.length;
  const G = games.length;
  const divs: Record<string, number[][]> = { AFC: [], NFC: [] };
  const byDiv = new Map<string, number[]>();
  teams.forEach((t, i) => {
    if (!byDiv.has(t.div)) {
      const arr: number[] = [];
      byDiv.set(t.div, arr);
      divs[t.conf].push(arr);
    }
    byDiv.get(t.div)!.push(i);
  });

  const winP = (h: number, a: number, neutral: boolean) =>
    phi((teams[h].rating - teams[a].rating + (neutral ? 0 : PP_HFA)) / PP_SIGMA);
  const pH = games.map((g) => winP(g.h, g.a, false));

  type Arr = Float64Array | number[];
  /** Seeds 1 to 7 at index 0 to 6. */
  function seedConf(conf: string, w: Arr, dw: Arr, cw: Arr, tb: Arr): number[] {
    const leaders: number[] = [];
    const others: number[] = [];
    for (const d of divs[conf]) {
      const arr = d.slice().sort((x, y) => w[y] - w[x] || dw[y] - dw[x] || cw[y] - cw[x] || tb[y] - tb[x]);
      leaders.push(arr[0]);
      for (let i = 1; i < arr.length; i++) others.push(arr[i]);
    }
    const key = (x: number, y: number) => w[y] - w[x] || cw[y] - cw[x] || tb[y] - tb[x];
    leaders.sort(key);
    others.sort(key);
    return leaders.concat(others.slice(0, 3));
  }

  function fillStart(w: Float64Array, dw: Float64Array, cw: Float64Array, tb: Float64Array, R: () => number) {
    for (let i = 0; i < n; i++) {
      w[i] = teams[i].w + teams[i].t / 2;
      dw[i] = teams[i].dW;
      cw[i] = teams[i].cW;
      tb[i] = teams[i].rating / 40 + R();
    }
  }

  /**
   * Run N seasons for focus team F. Works in chunks so the page stays
   * responsive; `onChunk` gets progress from 0 to 1 and may return false to
   * stop early (the promise then resolves to null).
   */
  function run(N: number, seed: number, F: number, onChunk?: (f: number) => boolean | void): Promise<PPSim | null> {
    const R = rng(seed);
    const myConf = teams[F].conf;
    const other = myConf === 'AFC' ? 'NFC' : 'AFC';
    const out: PPSim = {
      N,
      F,
      G,
      outc: new Uint8Array(N * G),
      seed: new Int8Array(N),
      opp: new Int8Array(N * 4),
      oppSeed: new Int8Array(N * 4),
      wt: new Float32Array(N),
      bwin: new Float32Array(N * 4),
      cs: new Int8Array(N * 7),
    };
    const w = new Float64Array(n);
    const dw = new Float64Array(n);
    const cw = new Float64Array(n);
    const tb = new Float64Array(n);

    function one(k: number) {
      fillStart(w, dw, cw, tb, R);
      for (let g = 0; g < G; g++) {
        const gm = games[g];
        const hw = R() < pH[g];
        const win = hw ? gm.h : gm.a;
        out.outc[k * G + g] = hw ? 1 : 0;
        w[win]++;
        if (gm.div) dw[win]++;
        if (gm.conf) cw[win]++;
      }
      const mine = seedConf(myConf, w, dw, cw, tb);
      const oth = seedConf(other, w, dw, cw, tb);
      const fs = mine.indexOf(F);
      for (let q = 0; q < 7; q++) out.cs[k * 7 + q] = mine[q];
      out.seed[k] = fs + 1;
      for (let r = 0; r < 4; r++) {
        out.opp[k * 4 + r] = -1;
        out.oppSeed[k * 4 + r] = 0;
      }
      if (fs < 0) {
        out.wt[k] = 0;
        return;
      }
      let weight = 1;
      const game = (hs: number, as: number, rnd: number): number => {
        const h = mine[hs];
        const a = mine[as];
        if (h === F || a === F) {
          const o = h === F ? a : h;
          const ps = h === F ? winP(F, o, false) : 1 - winP(o, F, false);
          out.opp[k * 4 + rnd] = o;
          out.oppSeed[k * 4 + rnd] = (h === F ? as : hs) + 1;
          out.bwin[k * 4 + rnd] = ps;
          weight *= ps;
          return h === F ? hs : as;
        }
        return R() < winP(h, a, false) ? hs : as;
      };
      const wc = [game(1, 6, 0), game(2, 5, 0), game(3, 4, 0)].sort((x, y) => x - y);
      const d1 = game(0, wc[2], 1);
      const d2 = game(wc[0], wc[1], 1);
      game(Math.min(d1, d2), Math.max(d1, d2), 2);

      const pg = (hs: number, as: number) => (R() < winP(oth[hs], oth[as], false) ? hs : as);
      const wc2 = [pg(1, 6), pg(2, 5), pg(3, 4)].sort((x, y) => x - y);
      const e1 = pg(0, wc2[2]);
      const e2 = pg(wc2[0], wc2[1]);
      const nc = pg(Math.min(e1, e2), Math.max(e1, e2));
      const o = oth[nc];
      const ps = winP(F, o, true);
      out.opp[k * 4 + 3] = o;
      out.oppSeed[k * 4 + 3] = nc + 1;
      out.bwin[k * 4 + 3] = ps;
      out.wt[k] = weight * ps;
    }

    return new Promise((resolve) => {
      let s = 0;
      const chunk = () => {
        const end = Math.min(N, s + 2500);
        for (; s < end; s++) one(s);
        if (onChunk && onChunk(s / N) === false) return resolve(null);
        if (s < N) setTimeout(chunk, 0);
        else resolve(out);
      };
      chunk();
    });
  }

  /** Share of N simulated seasons in which each team makes the playoffs. */
  function playoffOdds(N: number, seed: number): number[] {
    const R = rng(seed);
    const c = new Float64Array(n);
    const w = new Float64Array(n);
    const dw = new Float64Array(n);
    const cw = new Float64Array(n);
    const tb = new Float64Array(n);
    for (let k = 0; k < N; k++) {
      fillStart(w, dw, cw, tb, R);
      for (let g = 0; g < G; g++) {
        const gm = games[g];
        const win = R() < pH[g] ? gm.h : gm.a;
        w[win]++;
        if (gm.div) dw[win]++;
        if (gm.conf) cw[win]++;
      }
      for (const i of seedConf('AFC', w, dw, cw, tb)) c[i]++;
      for (const i of seedConf('NFC', w, dw, cw, tb)) c[i]++;
    }
    return Array.from(c, (x) => x / N);
  }

  return { run, playoffOdds, winP };
}

export const ppPct = (p: number) =>
  p >= 0.995 ? '>99%' : p >= 0.095 ? `${Math.round(p * 100)}%` : p >= 0.01 ? `${Math.round(p * 1000) / 10}%` : p > 0 ? '<1%' : '0%';

export function ppOneIn(p: number): string | null {
  if (!(p > 0)) return null;
  const x = 1 / p;
  if (x < 1.5) return 'Better than 2 in 3';
  const d = x < 10 ? 1 : Math.pow(10, Math.floor(Math.log10(x)) - 1);
  return `1 in ${(Math.round(x / d) * d).toLocaleString('en-US')}`;
}

export const ppLabel = (p: number) =>
  p >= 0.1 ? 'Realistic' : p >= 0.03 ? 'Plausible' : p >= 0.005 ? 'Long shot' : p >= 0.001 ? 'Big long shot' : 'Miracle run';

export interface PPRoadGame {
  /** Seeds of the home and away team. */
  hs: number;
  as: number;
  /** Seed that has to win. */
  win: number;
  /** Average chance of that result. */
  p: number;
  /** True when the picked opponent plays in this game. */
  own: boolean;
  /** For the opponent's own game: who they most often face, how often, and their chance to win. */
  vs: { i: number; share: number; p: number }[];
}

export interface PPRoad {
  fSeed: number;
  oSeed: number;
  /** Share of all the ways this Divisional matchup comes about. */
  share: number;
  /** Chance of the matchup once the seeds fall this way (the focus team winning its own wild card game taken as given). */
  pMatch: number;
  games: PPRoadGame[];
}

const WC_PAIRS = [
  [1, 6],
  [2, 5],
  [3, 4],
];

/**
 * How focus team F ends up facing team O in the Divisional round: for each
 * way the two can be seeded, which wild card results it takes and how likely
 * each is. `oneSeed` picks the focus team's seed branch.
 */
export function ppDivisionalRoad(S: PPSim, winP: (h: number, a: number, neutral: boolean) => number, oneSeed: boolean, O: number): PPRoad[] {
  type Acc = { n: number; pm: number; need: number[]; gp: number[]; vs: Map<number, { c: number; p: number }> };
  const acc = new Map<number, Acc>();
  const ph = [0, 0, 0];
  for (let k = 0; k < S.N; k++) {
    const fs = S.seed[k] - 1;
    if (fs < 0 || (oneSeed ? fs !== 0 : fs === 0)) continue;
    let os = -1;
    for (let q = 0; q < 7; q++) if (S.cs[k * 7 + q] === O) os = q;
    if (os < 0 || os === fs) continue;
    for (let g = 0; g < 3; g++) {
      const [h, a] = WC_PAIRS[g];
      ph[g] = h === fs ? 1 : a === fs ? 0 : winP(S.cs[k * 7 + h], S.cs[k * 7 + a], false);
    }
    let pm = 0;
    const homeAndMatch = [0, 0, 0];
    for (let m = 0; m < 8; m++) {
      let pr = 1;
      const wn: number[] = [];
      for (let g = 0; g < 3; g++) {
        const hw = (m >> g) & 1;
        pr *= hw ? ph[g] : 1 - ph[g];
        wn.push(hw ? WC_PAIRS[g][0] : WC_PAIRS[g][1]);
      }
      if (!pr) continue;
      wn.sort((x, y) => x - y);
      const pairs = [
        [0, wn[2]],
        [wn[0], wn[1]],
      ];
      if (!pairs.some((x) => (x[0] === fs && x[1] === os) || (x[0] === os && x[1] === fs))) continue;
      pm += pr;
      for (let g = 0; g < 3; g++) if ((m >> g) & 1) homeAndMatch[g] += pr;
    }
    if (!pm) continue;
    const key = fs * 8 + os;
    let a = acc.get(key);
    if (!a) acc.set(key, (a = { n: 0, pm: 0, need: [0, 0, 0], gp: [0, 0, 0], vs: new Map() }));
    a.n++;
    a.pm += pm;
    for (let g = 0; g < 3; g++) {
      const [h, aw] = WC_PAIRS[g];
      if (h === fs || aw === fs) continue;
      const f = homeAndMatch[g] / pm;
      const need = f > 0.999 ? 1 : f < 0.001 ? 2 : 0;
      a.need[g] = need;
      if (need) a.gp[g] += need === 1 ? ph[g] : 1 - ph[g];
      if ((h === os || aw === os) && need) {
        const opp = S.cs[k * 7 + (h === os ? aw : h)];
        const v = a.vs.get(opp) || { c: 0, p: 0 };
        v.c++;
        v.p += need === 1 ? ph[g] : 1 - ph[g];
        a.vs.set(opp, v);
      }
    }
  }
  let tot = 0;
  acc.forEach((a) => (tot += a.pm));
  return [...acc]
    .map(([key, a]) => {
      const os = key % 8;
      const games: PPRoadGame[] = [];
      for (let g = 0; g < 3; g++) {
        if (!a.need[g]) continue;
        const [h, aw] = WC_PAIRS[g];
        const own = h === os || aw === os;
        games.push({
          hs: h + 1,
          as: aw + 1,
          win: (a.need[g] === 1 ? h : aw) + 1,
          p: a.gp[g] / a.n,
          own,
          vs: own
            ? [...a.vs]
                .map(([i, v]) => ({ i, share: v.c / a.n, p: v.p / v.c }))
                .sort((x, y) => y.share - x.share)
                .slice(0, 3)
            : [],
        });
      }
      games.sort((x, y) => Number(y.own) - Number(x.own));
      return { fSeed: Math.floor(key / 8) + 1, oSeed: os + 1, share: a.pm / tot, pMatch: a.pm / a.n, games };
    })
    .sort((x, y) => y.share - x.share);
}
