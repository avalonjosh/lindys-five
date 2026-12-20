'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { PerfectPathData } from '@/lib/services/nflPerfectPath';
import { ppShareQuery } from '@/lib/utils/perfectPathShare';
import { createPerfectPath, ppDivisionalRoad, ppLabel, ppOneIn, ppPct, type PPGame, type PPSim, type PPTeam } from '@/lib/utils/perfectPath';

const FONT = { fontFamily: 'Bebas Neue, sans-serif' };
const GOOD = '#1a7f3c';
const GOOD_BG = '#eaf6ee';
const SIMS = 100000;
const STORE = 'perfectpath';
const NO_PICKS = [-1, -1, -1, -1];
/** A seed branch is only offered when the team has at least this chance of it. */
const BRANCH_MIN = 0.01;
/** A newly chosen team opens on the wild card branch when its 1 seed chance is this or less. */
const ONE_SEED_DEFAULT_MAX = 0.25;

/** Whether a branch (1 = 1 seed, 0 = wild card weekend) is offered. The likelier branch always stays open. */
function branchOpen(br: [number, number], b: number) {
  const p = b === 1 ? br[0] : br[1];
  const other = b === 1 ? br[1] : br[0];
  return p >= BRANCH_MIN || (p > 0 && other < BRANCH_MIN && p >= other);
}
type Mode = '' | 'dvoa' | 'pd' | 'like';

interface State {
  S: PPSim;
  branch: number;
  picks: number[];
}

const inBranch = (s: State, k: number) => (s.branch === 1 ? s.S.seed[k] === 1 : s.S.seed[k] > 1);

function matches(s: State, k: number, skip: number) {
  if (!inBranch(s, k)) return false;
  for (let r = 0; r < 4; r++) if (r !== skip && s.picks[r] >= 0 && s.S.opp[k * 4 + r] !== s.picks[r]) return false;
  return true;
}

function pathP(s: State) {
  let sum = 0;
  let c = 0;
  for (let k = 0; k < s.S.N; k++)
    if (matches(s, k, -1)) {
      sum += s.S.wt[k];
      c++;
    }
  return { p: sum / s.S.N, c };
}

interface Option {
  i: number;
  p: number;
  sd: string;
}

/** Who the team could face in round r given the other picks, with each one's chance and seed. */
function dist(s: State, r: number): Option[] {
  const { S, picks } = s;
  let last = -1;
  for (let j = 0; j < 4; j++) if (picks[j] >= 0) last = j;
  const lim = Math.max(r, last);
  const m = new Map<number, number>();
  const sd = new Map<number, Float64Array>();
  let tot = 0;
  for (let k = 0; k < S.N; k++) {
    if (!matches(s, k, r)) continue;
    const o = S.opp[k * 4 + r];
    if (o < 0) continue;
    let w = 1;
    for (let j = 0; j < lim; j++) if (S.opp[k * 4 + j] >= 0) w *= S.bwin[k * 4 + j];
    m.set(o, (m.get(o) || 0) + w);
    tot += w;
    if (!sd.has(o)) sd.set(o, new Float64Array(8));
    sd.get(o)![S.oppSeed[k * 4 + r]] += w;
  }
  const seedTxt = (i: number) => {
    const a = sd.get(i)!;
    const t = a.reduce((x, y) => x + y, 0);
    let ok: number[] = [];
    for (let q = 1; q <= 7; q++) if (a[q] / t >= 0.02) ok.push(q);
    if (!ok.length) ok = [1, 2, 3, 4, 5, 6, 7].filter((q) => a[q] > 0);
    return ok.length === 1 ? `${ok[0]} seed` : `${ok[0]}-${ok[ok.length - 1]} seed`;
  };
  return [...m].map(([i, w]) => ({ i, p: w / tot, sd: seedTxt(i) })).sort((a, b) => b.p - a.p);
}

/** Drop picks (latest round first, keeping the one just made) until some simulated season matches. */
function cleanup(s: State, fromR: number): number[] {
  const picks = s.picks.slice();
  const cur = { ...s, picks };
  let changed = true;
  while (changed) {
    changed = false;
    if (pathP(cur).c === 0) {
      for (let r = 3; r >= 0; r--)
        if (r !== fromR && picks[r] >= 0) {
          picks[r] = -1;
          changed = true;
          break;
        }
    }
  }
  return pathP(cur).c === 0 && fromR >= 0 ? NO_PICKS.slice() : picks;
}

interface RootGame {
  g: number;
  good: number;
  bad: number;
  diff: number;
  ratio: number;
}

const ROOT_MIN = 30;

/** Sims on this branch that match the given rounds' picks (rounds without a pick always match). */
function matchRounds(s: State, k: number, rs: number[]) {
  if (!inBranch(s, k)) return false;
  for (const r of rs) if (s.picks[r] >= 0 && s.S.opp[k * 4 + r] !== s.picks[r]) return false;
  return true;
}

/**
 * How much each remaining game moves the chosen path. Uses the simulated seasons that match
 * every pick when there are enough of them. A rare path falls back to an estimate: the picks
 * are split into groups (own conference and Super Bowl, then one pick each) and each group's
 * effect is measured on its own and multiplied together.
 */
function rootFor(s: State, games: PPGame[]) {
  const { S } = s;
  const G = games.length;
  const cnt = new Float64Array(G);
  for (let k = 0; k < S.N; k++) {
    const base = k * G;
    for (let g = 0; g < G; g++) cnt[g] += S.outc[base + g];
  }
  const picked = [0, 1, 2, 3].filter((r) => s.picks[r] >= 0);
  const plans: number[][][] = [[picked], [picked.filter((r) => r < 3), picked.filter((r) => r === 3)], picked.map((r) => [r])];
  let any = 0;
  for (let level = 0; level < plans.length; level++) {
    const groups = plans[level].filter((x, j) => j === 0 || x.length);
    if (level && groups.length < 2) continue;
    // Group 0 carries the win odds; the others are the share of branch seasons with that matchup.
    const sums = groups.map(() => [new Float64Array(G), new Float64Array(G)]);
    const brn = [new Float64Array(G), new Float64Array(G)];
    const n = groups.map(() => 0);
    for (let k = 0; k < S.N; k++) {
      if (!inBranch(s, k)) continue;
      const base = k * G;
      for (let g = 0; g < G; g++) brn[S.outc[base + g] ? 0 : 1][g]++;
      for (let j = 0; j < groups.length; j++) {
        if (!matchRounds(s, k, groups[j])) continue;
        n[j]++;
        const w = j === 0 ? S.wt[k] : 1;
        const pair = sums[j];
        for (let g = 0; g < G; g++) pair[S.outc[base + g] ? 0 : 1][g] += w;
      }
    }
    if (level === 0) any = n[0];
    if (Math.min(...n) < ROOT_MIN) continue;
    const out: RootGame[] = [];
    for (let g = 0; g < G; g++) {
      if (!cnt[g] || cnt[g] === S.N) continue;
      const side = (i: number) => {
        let v = sums[0][i][g] / (i === 0 ? cnt[g] : S.N - cnt[g]);
        for (let j = 1; j < groups.length; j++) v *= brn[i][g] ? sums[j][i][g] / brn[i][g] : 0;
        return v;
      };
      const pH = side(0);
      const pA = side(1);
      const good = pH >= pA ? games[g].h : games[g].a;
      const hi = Math.max(pH, pA);
      const lo = Math.min(pH, pA);
      // An estimate can't prove a game is a must, so a rare path never says "Must happen".
      out.push({ g, good, bad: good === games[g].h ? games[g].a : games[g].h, diff: hi - lo, ratio: lo > 0 ? hi / lo : level ? 99 : Infinity });
    }
    const all = out.filter((x) => x.diff > 0).sort((x, y) => y.diff - x.diff);
    return { list: all.slice(0, 8), all, any, approx: level > 0, ok: true };
  }
  return { list: [] as RootGame[], all: [] as RootGame[], any, approx: false, ok: false };
}

/** How many games each week's group shows, and how much a game has to matter to make it. */
const WEEK_GAMES = 3;
const WEEK_MIN_RATIO = 1.05;

/** The games that matter most in each remaining week, in week order. */
function byWeek(all: RootGame[], games: PPGame[]) {
  const weeks = [...new Set(games.map((g) => g.wk))].sort((a, b) => a - b);
  return weeks.map((wk) => ({
    wk,
    list: all.filter((x) => games[x.g].wk === wk && x.ratio >= WEEK_MIN_RATIO).slice(0, WEEK_GAMES),
  }));
}

const fmtRatio = (x: RootGame) => (x.ratio === Infinity ? 'Must happen' : x.ratio >= 10 ? '10x+ likelier' : `${x.ratio.toFixed(1)}x likelier`);

function lum(hex: string) {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const textOn = (hex: string) => (lum(hex) > 0.6 ? '#111111' : '#ffffff');

function Logo({ t, size }: { t: PPTeam; size: number }) {
  return <img src={t.logo} alt="" width={size} height={size} loading="lazy" className="flex-shrink-0 object-contain" style={{ width: size, height: size }} />;
}

export default function PerfectPath({
  data,
  dvoa,
  defaultTeam = 'BUF',
}: {
  data: PerfectPathData;
  dvoa: Record<string, number>;
  defaultTeam?: string;
}) {
  const T = data.teams;
  const games = data.games;
  const sim = useMemo(() => createPerfectPath(T, games), [T, games]);
  const aliveSet = useMemo(() => new Set(data.alive), [data.alive]);
  const first = useMemo(() => {
    const d = T.findIndex((t) => t.ab === defaultTeam);
    return aliveSet.has(d) ? d : data.alive[0];
  }, [T, defaultTeam, aliveSet, data.alive]);

  const [F, setF] = useState(first);
  const [branch, setBranch] = useState(1);
  const [picks, setPicks] = useState<number[]>(NO_PICKS);
  const [showAll, setShowAll] = useState<boolean[]>([false, false, false, false]);
  const [mode, setMode] = useState<Mode>('');
  const [S, setS] = useState<PPSim | null>(null);
  const [prog, setProg] = useState(0);
  const [br, setBr] = useState<[number, number] | null>(null);
  const [ready, setReady] = useState(false);
  const [copied, setCopied] = useState('');
  const [sharing, setSharing] = useState(false);
  const autoBranch = useRef(true);

  // Restore the last team and picks on this browser, then start.
  useEffect(() => {
    try {
      const sv = JSON.parse(localStorage.getItem(STORE) || 'null');
      const f = sv ? T.findIndex((t) => t.ab === sv.f) : -1;
      if (f >= 0 && aliveSet.has(f) && Array.isArray(sv.p) && sv.p.length === 4) {
        autoBranch.current = false;
        setF(f);
        setBranch(sv.b === 0 ? 0 : 1);
        setPicks(sv.p.map((ab: string | null) => (ab ? T.findIndex((t) => t.ab === ab) : -1)));
      }
    } catch {
      /* start fresh */
    }
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    setS(null);
    setBr(null);
    setProg(0);
    sim
      .run(SIMS, 20260000 + data.finalGames, F, (f) => {
        if (cancelled) return false;
        setProg(f);
      })
      .then((out) => {
        if (!out || cancelled) return;
        let s1 = 0;
        let sw = 0;
        for (let k = 0; k < out.N; k++) {
          if (out.seed[k] === 1) s1++;
          else if (out.seed[k] > 1) sw++;
        }
        setBr([s1 / out.N, sw / out.N]);
        setS(out);
      });
    return () => {
      cancelled = true;
    };
  }, [F, ready, sim, data.finalGames]);

  // Once a run lands, move off an impossible branch and drop picks that no longer fit.
  useEffect(() => {
    if (!S || !br) return;
    let b = branch;
    let p = picks;
    if (autoBranch.current) {
      autoBranch.current = false;
      if (br[0] <= ONE_SEED_DEFAULT_MAX && branchOpen(br, 0)) b = 0;
    }
    if (!branchOpen(br, b)) {
      b = branchOpen(br, 1) ? 1 : 0;
      p = NO_PICKS;
    }
    const fixed = cleanup({ S, branch: b, picks: p }, -1);
    if (b !== branch) setBranch(b);
    if (fixed.some((x, i) => x !== picks[i])) setPicks(fixed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [S, br]);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORE, JSON.stringify({ f: T[F].ab, b: branch, p: picks.map((i) => (i >= 0 ? T[i].ab : null)) }));
    } catch {
      /* private mode */
    }
  }, [F, branch, picks, ready, T]);

  const team = T[F];
  const nm = team.name;
  const conf = team.conf;
  const oconf = conf === 'AFC' ? 'NFC' : 'AFC';
  const RN = ['Wild Card', 'Divisional', `${conf} Championship`, 'Super Bowl'];
  const short = (r: number) => (r === 2 ? `${conf} Title` : RN[r]);
  const rounds = branch === 1 ? [1, 2, 3] : [0, 1, 2, 3];

  const calc = useMemo(() => {
    if (!S || S.F !== F) return null;
    const s: State = { S, branch, picks };
    const dists = [0, 1, 2, 3].map((r) => (r === 0 && branch === 1 ? [] : dist(s, r)));
    const pp = pathP(s);
    let all = 0;
    for (let k = 0; k < S.N; k++) all += S.wt[k];
    all /= S.N;
    const rf = rootFor(s, games);
    const po = (branch === 1 ? [1, 2, 3] : [0, 1, 2, 3]).flatMap((r) => {
      const seeds = new Map<number, number>();
      let sum = 0;
      let c = 0;
      let home = 0;
      for (let k = 0; k < S.N; k++) {
        if (!matches(s, k, -1)) continue;
        const o = S.opp[k * 4 + r];
        if (o < 0) continue;
        const os = S.oppSeed[k * 4 + r];
        seeds.set(os, (seeds.get(os) || 0) + 1);
        sum += S.bwin[k * 4 + r];
        c++;
        if (r < 3 && S.seed[k] < os) home++;
      }
      if (!c) return [];
      let ms = 0;
      let best = -1;
      seeds.forEach((v, key) => {
        if (v > best) {
          best = v;
          ms = key;
        }
      });
      return [{ r, avg: sum / c, ms, where: r === 3 ? 'at a neutral site' : home * 2 > c ? 'at home' : 'on the road' }];
    });
    const road = picks[1] >= 0 ? ppDivisionalRoad(S, sim.winP, branch === 1, picks[1]).filter((x) => x.share >= 0.1).slice(0, 3) : [];
    return { dists, pp, all, rf, po, road };
  }, [S, F, branch, picks, games, sim]);

  const busy = !calc;
  const cur = (): State => ({ S: S!, branch, picks });

  const pick = (r: number, i: number) => {
    if (!calc) return;
    const next = picks.slice();
    next[r] = next[r] === i ? -1 : i;
    setMode('');
    setPicks(cleanup({ ...cur(), picks: next }, r));
  };
  const chooseBranch = (b: number) => {
    if (!calc || b === branch) return;
    setMode('');
    setBranch(b);
    setPicks(NO_PICKS);
    setShowAll([false, false, false, false]);
  };
  const chooseTeam = (i: number) => {
    setMode('');
    autoBranch.current = true;
    setF(i);
    setBranch(1);
    setPicks(NO_PICKS);
    setShowAll([false, false, false, false]);
  };
  const fill = (m: Mode, score: (o: Option) => number, minP: number) => {
    if (!calc) return;
    if (mode === m) {
      setMode('');
      setPicks(NO_PICKS);
      return;
    }
    const next = NO_PICKS.slice();
    for (const r of rounds) {
      const all = dist({ S: S!, branch, picks: next }, r);
      if (!all.length) continue;
      const ok = all.filter((x) => x.p >= minP);
      const pool = ok.length ? ok : all.slice(0, 1);
      pool.sort((a, b) => score(a) - score(b));
      next[r] = pool[0].i;
    }
    setShowAll([false, false, false, false]);
    setPicks(next);
    setMode(m);
  };
  const dv = (i: number) => dvoa[T[i].ab] ?? 0;

  const chosen = rounds.filter((r) => picks[r] >= 0);
  const pp = calc?.pp;
  const odds = !pp ? null : pp.c === 0 ? null : pp.c < 20 ? `Rarer than 1 in ${Math.round(SIMS / 20).toLocaleString('en-US')}` : ppOneIn(pp.p);
  const under = (p: number) => (p < 0.01 ? 'under 1%' : ppPct(p));
  const oddsLine =
    pp && calc
      ? `${nm} win the Super Bowl: ${under(calc.all)}. ${chosen.length ? 'This exact path' : branch === 1 ? 'As the 1 seed, any opponents' : 'From wild card weekend, any opponents'}: ${under(pp.p)}.`
      : '';
  const matchup = (r: number) => (calc && picks[r] >= 0 ? ppPct(calc.dists[r].find((x) => x.i === picks[r])?.p ?? 0) : '');

  const note = (msg: string) => {
    setCopied(msg);
    setTimeout(() => setCopied(''), 2500);
  };
  const shareQuery = ppShareQuery(
    team.ab,
    branch === 1,
    picks.map((i) => (i >= 0 ? T[i].ab : null)),
    pp && pp.c > 0 ? pp.p : 0,
    !!pp && pp.c > 0 && pp.c < 20
  );
  const sharePath = `/perfect-path/share?${shareQuery}`;
  const pickedNames = rounds.filter((r) => picks[r] >= 0).map((r) => T[picks[r]].name);
  const shareLine = `My ${nm} perfect path${pickedNames.length ? `: ${pickedNames.join(', ')}` : ''}.${odds ? ` Odds of winning it all this way: ${odds}.` : ''} Build yours:`;
  const xHref = `https://x.com/intent/post?text=${encodeURIComponent(shareLine)}&url=${encodeURIComponent(`https://www.lindysfive.com${sharePath}`)}`;

  /** Sends the path as a picture through the phone's share sheet; falls back to the link, then to copying it. */
  const share = async () => {
    const url = `${window.location.origin}${sharePath}`;
    setSharing(true);
    try {
      let file: File | null = null;
      try {
        const res = await fetch(`/perfect-path/card?${shareQuery}`);
        if (res.ok) file = new File([await res.blob()], 'perfect-path.png', { type: 'image/png' });
      } catch {
        /* share the link without the picture */
      }
      if (file && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: `${shareLine} ${url}` });
      } else if (navigator.share) {
        await navigator.share({ text: shareLine, url });
      } else {
        await navigator.clipboard.writeText(`${shareLine} ${url}`);
        note('Link copied. Paste it into a text or post.');
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) note("Couldn't open sharing here. Try Copy text.");
    } finally {
      setSharing(false);
    }
  };

  const likely = (p: number) => (p < 0.01 ? 'Under 1% likely' : `About ${ppPct(p)} likely`);
  const tc = team.primary;
  const ta = lum(team.secondary) > 0.9 ? team.primary : team.secondary;
  const tt = textOn(tc);
  const mix = (c: string, n: number) => `color-mix(in srgb, ${c} ${n}%, #fff)`;

  const card = 'rounded-2xl border border-[#e4e4e2] bg-white p-3 sm:p-4';
  const groups = (['AFC', 'NFC'] as const).map((c) => ({
    c,
    list: data.alive
      .filter((i) => T[i].conf === c)
      .sort((a, b) => `${T[a].city} ${T[a].name}`.localeCompare(`${T[b].city} ${T[b].name}`)),
  }));

  return (
    <>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
        <span className="text-sm text-[#5c5c5c]">Your team</span>
        <label className="relative inline-flex min-h-9 min-w-[220px] cursor-pointer items-center gap-2.5 rounded-full border border-[#c9ccd1] bg-white py-1 pl-1.5 pr-4 text-[15px] font-semibold text-[#1c1c1c] focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#1a7f3c]">
          <Logo t={team} size={28} />
          <span className="flex-1 text-left">
            {team.city} {team.name}
          </span>
          <svg width="12" height="8" viewBox="0 0 12 8" aria-hidden="true" className="flex-none text-[#5c5c5c]">
            <path d="M1 1l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" />
          </svg>
          <select
            aria-label="Your team"
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            style={{ fontSize: 16 }}
            value={F}
            onChange={(e) => chooseTeam(Number(e.target.value))}
          >
            {groups.map((g) => (
              <optgroup key={g.c} label={g.c}>
                {g.list.map((i) => (
                  <option key={i} value={i}>
                    {T[i].city} {T[i].name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
      </div>
      <div className="mx-auto mt-3 h-1.5 max-w-[300px] overflow-hidden rounded bg-[#ebebea]" style={{ visibility: busy ? 'visible' : 'hidden' }} aria-hidden="true">
        <div className="h-full transition-[width] duration-200" style={{ width: `${prog * 100}%`, background: GOOD }} />
      </div>

      <div role="group" aria-label="Seed branch" className="mx-auto mt-5 grid max-w-3xl grid-cols-2 gap-2 sm:gap-3">
        {[1, 0].map((b) => {
          const p = br ? (b === 1 ? br[0] : br[1]) : null;
          const on = branch === b;
          const open = br ? branchOpen(br, b) : true;
          const sub =
            p == null
              ? 'Working out the odds'
              : b === 1
                ? open
                  ? `${likely(p)}. Bye week, then the Divisional round at home`
                  : p
                    ? 'Under 1% chance of the 1 seed, too unlikely to build a path on'
                    : "Can't get the 1 seed in our simulated seasons"
                : open
                  ? `${likely(p)}. Seeds 2 to 7, four games to win it all`
                  : p
                    ? 'Under 1% chance of playing wild card weekend, too unlikely to build a path on'
                    : 'Locked into the 1 seed or out in our simulated seasons';
          return (
            <button
              key={b}
              type="button"
              aria-pressed={on}
              disabled={!open}
              onClick={() => chooseBranch(b)}
              className="min-h-24 rounded-2xl border-2 px-3 py-3 text-left disabled:cursor-not-allowed disabled:opacity-45 sm:px-4"
              style={{ borderColor: on ? GOOD : '#e4e4e2', background: on ? GOOD_BG : '#ffffff' }}
            >
              <b className="block text-2xl font-normal leading-none text-[#1c1c1c] sm:text-[26px]" style={FONT}>
                {b === 1 ? `${nm} get the 1 seed` : `${nm} play wild card weekend`}
              </b>
              <span className="mt-1 block text-xs text-[#5c5c5c] sm:text-sm">{sub}</span>
            </button>
          );
        })}
      </div>

      <div className="my-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 sm:my-5">
        <div role="group" aria-label="Fill the bracket" className="inline-flex max-w-full">
          {(
            [
              ['dvoa', 'DVOA', () => fill('dvoa', (x) => dv(x.i) * 100 + T[x.i].pd / 1000, 0.01)],
              ['pd', 'Point Differential', () => fill('pd', (x) => T[x.i].pd * 100 + dv(x.i) / 1000, 0.01)],
              ['like', 'Most Likely', () => fill('like', (x) => -x.p, 0)],
            ] as [Mode, string, () => void][]
          ).map(([k, label, run]) => (
            <button
              key={k}
              type="button"
              aria-pressed={mode === k}
              disabled={busy}
              onClick={run}
              className="relative -ml-px inline-flex min-h-8 items-center justify-center whitespace-nowrap border px-2.5 py-1 text-xs text-[#1c1c1c] first:ml-0 first:rounded-l-md last:rounded-r-md sm:px-3 focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1c1c1c] disabled:opacity-50"
              style={{
                background: mode === k ? '#ececea' : '#ffffff',
                borderColor: mode === k ? '#5c5c58' : '#d6d6d3',
                fontWeight: mode === k ? 600 : 500,
                zIndex: mode === k ? 10 : undefined,
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setMode('');
            setPicks(NO_PICKS);
          }}
          className="min-h-[34px] px-2 text-[13px] font-semibold text-[#5c5c5c] underline underline-offset-[3px] disabled:opacity-50"
        >
          Clear picks
        </button>
      </div>

      <section className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((r) => {
          const head = (
            <h2 className="text-[28px] leading-none text-[#1c1c1c]" style={FONT}>
              {RN[r]}
            </h2>
          );
          if (r === 0 && branch === 1)
            return (
              <div key={r} className={card}>
                {head}
                <p className="mb-3 mt-1 text-[13px] text-[#5c5c5c]">Seeds 2 through 7 play</p>
                <div className="flex min-h-24 items-center justify-center rounded-xl border-2 border-dashed md:min-h-[180px] border-[#e4e4e2] p-3 text-center text-sm text-[#5c5c5c]">
                  <div>
                    <b className="block text-[40px] font-normal leading-none" style={{ ...FONT, color: GOOD }}>
                      Bye
                    </b>
                    The 1 seed rests and hosts the Divisional round
                  </div>
                </div>
              </div>
            );
          if (!calc)
            return (
              <div key={r} className={card}>
                {head}
                <p className="mb-3 mt-1 text-[13px] text-[#5c5c5c]">Loading…</p>
                <div className="grid min-h-[180px] grid-cols-3 content-start gap-2">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="min-h-[108px] animate-pulse rounded-xl bg-[#f0f0ee] motion-reduce:animate-none" />
                  ))}
                </div>
              </div>
            );
          const list = calc.dists[r];
          const cf = r === 3 ? oconf : conf;
          const total = T.filter((t, i) => t.conf === cf && i !== F).length;
          const vis = list.filter((x) => x.p >= 0.005 || x.i === picks[r]);
          const rare = list.length - vis.length;
          const show = showAll[r] ? list : vis;
          const cant = total - list.length;
          return (
            <div key={r} className={card}>
              {head}
              <p className="mb-3 mt-1 text-[13px] text-[#5c5c5c]">{r === 3 ? `${oconf} champion` : 'Opponent'} · chance and seed in your path</p>
              <div className="grid grid-cols-3 content-start gap-2 md:min-h-[180px]">
                {show.length ? (
                  show.map((x) => {
                    const on = picks[r] === x.i;
                    return (
                      <button
                        key={x.i}
                        type="button"
                        aria-pressed={on}
                        aria-label={`${T[x.i].name}, ${x.sd}, ${ppPct(x.p)}`}
                        onClick={() => pick(r, x.i)}
                        className="relative min-h-[108px] rounded-xl border-2 px-0.5 pb-1.5 pt-2 text-center"
                        style={{ borderColor: on ? GOOD : '#e4e4e2', background: on ? GOOD_BG : '#f5f5f4' }}
                      >
                        {on && (
                          <span aria-hidden="true" className="absolute right-1.5 top-0.5 text-[13px] font-bold" style={{ color: GOOD }}>
                            ✓
                          </span>
                        )}
                        <span className="flex justify-center">
                          <Logo t={T[x.i]} size={40} />
                        </span>
                        <span className="mt-1 block truncate text-[11px] tracking-tight text-[#1c1c1c] sm:text-xs sm:tracking-normal xl:text-[11px] xl:tracking-tighter">{T[x.i].name}</span>
                        <span className="block text-[11px] text-[#5c5c5c]">{x.sd}</span>
                        <span className="block text-[13px] font-bold text-[#1c1c1c]">{ppPct(x.p)}</span>
                      </button>
                    );
                  })
                ) : (
                  <p className="col-span-3 py-2 text-sm text-[#5c5c5c]">No team fits your other picks. Clear a pick to open this round up.</p>
                )}
              </div>
              {rare > 0 && !showAll[r] && (
                <button
                  type="button"
                  onClick={() => setShowAll(showAll.map((v, i) => (i === r ? true : v)))}
                  className="mt-1 min-h-8 text-[13px] font-semibold"
                  style={{ color: GOOD }}
                >
                  Show {rare} long shot{rare > 1 ? 's' : ''} under 0.5%
                </button>
              )}
              {cant > 0 && (
                <p className="mt-2 text-xs text-[#5c5c5c]">
                  {cant} {cf} team{cant > 1 ? 's' : ''} can&apos;t get here
                </p>
              )}
            </div>
          );
        })}
      </section>

      <div className="mt-3 grid grid-cols-1 gap-3 lg:mt-4">
        <section
          className="rounded-2xl border px-4 py-5 text-center sm:px-6 lg:grid lg:grid-cols-2 lg:items-center lg:gap-8 lg:px-8 lg:py-6"
          style={{ background: `linear-gradient(135deg, ${mix(tc, 11)}, ${mix(ta, 9)})`, borderColor: mix(tc, 22) }}
        >
          <div>
            <div className="flex items-center justify-center gap-3">
              <span
                className="flex h-[52px] w-[52px] flex-none items-center justify-center rounded-full bg-white"
                style={{ boxShadow: `0 0 0 3px #fff, 0 0 0 5px ${ta}` }}
              >
                <Logo t={team} size={38} />
              </span>
              <h3 className="min-w-0 text-left text-[26px] leading-none text-[#1c1c1c] sm:text-3xl" style={FONT}>
                My {nm} perfect path
              </h3>
            </div>
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              {rounds.map((r) => {
                const o = picks[r] >= 0 ? T[picks[r]] : null;
                return (
                  <span key={r} className="inline-flex items-center gap-1.5 rounded-full border bg-white py-0.5 pl-1 pr-2.5 text-[13px]" style={{ borderColor: mix(tc, 18) }}>
                    {o ? (
                      <span className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-white" style={{ boxShadow: `inset 0 0 0 2px ${o.primary}` }}>
                        <Logo t={o} size={16} />
                      </span>
                    ) : (
                      <span className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#f0f0ee] text-[11px] font-bold text-[#5c5c5c]">?</span>
                    )}
                    {short(r)} · {o ? matchup(r) : 'any'}
                  </span>
                );
              })}
            </div>
            {pp && calc && (
              <p className="mx-auto mt-3 hidden max-w-sm text-[13px] text-[#5c5c5c] lg:block">
                {oddsLine}
              </p>
            )}
          </div>
          <div className="mt-4 lg:mt-0">
            <b
              className="inline-block whitespace-nowrap rounded-full px-6 pb-1.5 pt-2.5 text-[44px] font-normal leading-none sm:text-[56px]"
              style={{ ...FONT, background: tc, color: tt, boxShadow: `inset 0 -4px 0 ${ta}` }}
            >
              {!pp ? '–' : odds ?? 'Not in our sims'}
            </b>
            <p className="mt-2 text-sm font-bold text-[#1c1c1c]">
              {!pp ? 'Working out the odds' : pp.c === 0 ? 'Try other picks' : chosen.length ? ppLabel(pp.p) : 'Any path'}
              {pp && pp.c > 0 && pp.p >= 0.01 ? ` · ${ppPct(pp.p)} chance` : ''}
            </p>
            {pp && calc && (
              <p className="mx-auto mt-2 max-w-sm text-[13px] text-[#5c5c5c] lg:hidden">
                {oddsLine}
              </p>
            )}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={share}
                disabled={busy || sharing}
                className="min-h-10 flex-none rounded-full px-5 text-sm font-semibold disabled:opacity-50"
                style={{ background: tc, color: tt }}
              >
                {sharing ? 'Getting it ready…' : 'Share my path'}
              </button>
              <a
                href={xHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-disabled={busy}
                className={`inline-flex min-h-10 flex-none items-center rounded-full border bg-white px-4 text-sm font-semibold text-[#1c1c1c] ${busy ? 'pointer-events-none opacity-50' : ''}`}
                style={{ borderColor: mix(tc, 30) }}
              >
                Post to X
              </a>
            </div>
            <span aria-live="polite" className="mt-1 block text-[13px] empty:hidden" style={{ color: GOOD }}>
              {copied}
            </span>
          </div>
        </section>

        <div className={card}>
          <h3 className="mb-2 text-2xl leading-none text-[#1c1c1c]" style={FONT}>
            What has to happen
          </h3>
          <div className="grid grid-cols-1 gap-4">
            <div>
              <b className="text-sm">Regular season games to root for</b>
              {calc?.rf.approx && (
                <p className="mt-1 text-xs text-[#5c5c5c]">
                  Only {calc.rf.any} of our {SIMS.toLocaleString('en-US')} simulated seasons {calc.rf.any === 1 ? 'matches' : 'match'} this exact path, so these games
                  are estimated from your picks one at a time.
                </p>
              )}
              {calc?.rf.all.length ? (
                <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2 lg:grid-cols-4">
                {byWeek(calc.rf.all, games).map((w) => (
                  <div key={w.wk} className="mt-2">
                    <h4 className="rounded-md bg-[#f0f0ee] px-2 py-1 text-xs font-bold uppercase tracking-wide text-[#5c5c5c]">Week {w.wk}</h4>
                    {w.list.length ? (
                      <ul>
                        {w.list.map((x, n) => {
                          const g = games[x.g];
                          return (
                            <li
                              key={x.g}
                              className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-2 py-1.5 text-sm ${n ? 'border-t border-[#e4e4e2]' : ''}`}
                            >
                              <span>
                                <b>Root for {T[x.good].ab}</b> over {T[x.bad].ab}
                                <span className="block text-xs text-[#5c5c5c]">
                                  {T[g.a].ab} at {T[g.h].ab}
                                  {x.bad === F ? `. A ${nm} loss helps this branch` : ''}
                                </span>
                              </span>
                              <span className="whitespace-nowrap text-[13px] font-bold" style={{ color: GOOD }}>
                                {fmtRatio(x)}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="px-2 py-1.5 text-xs text-[#5c5c5c]">No game this week moves this path much.</p>
                    )}
                  </div>
                ))}
                </div>
              ) : (
                <p className="border-t border-[#e4e4e2] py-2 text-sm text-[#5c5c5c]">
                  {!calc
                    ? 'Working out the odds'
                    : !games.length
                      ? 'The regular season is over.'
                      : !calc.rf.ok
                        ? 'Too few simulated seasons match this exact path to rank games. Loosen a pick to see them.'
                        : 'No games swing this path in our sims.'}
                </p>
              )}
            </div>
            <div>
              <b className="text-sm">Playoff results needed</b>
              <ul className="grid grid-cols-1 gap-x-4 sm:grid-cols-2 lg:grid-cols-4">
                {calc?.po.length ? (
                  calc.po.map((x) => {
                    const pct = Math.round(x.avg * 100);
                    if (picks[x.r] < 0)
                      return (
                        <li key={x.r} className="border-t border-[#e4e4e2] py-2 text-sm">
                          <b>{RN[x.r]}: win, any opponent</b>
                          <span className="block text-xs text-[#5c5c5c]">
                            The {nm} win about {pct}% of these games, averaged over who they might face.
                          </span>
                        </li>
                      );
                    const o = T[picks[x.r]];
                    const before = x.r === 0 ? 0 : x.r === 3 ? (x.ms === 1 ? 2 : 3) : x.ms === 1 ? x.r - 1 : x.r;
                    return (
                      <li key={x.r} className="border-t border-[#e4e4e2] py-2 text-sm">
                        <b>
                          {RN[x.r]}: beat the {o.name} {x.where}
                        </b>
                        <span className="block text-xs text-[#5c5c5c]">
                          The {nm} win about {pct}% of these games.{' '}
                          {x.r === 1 && calc.road.length > 0 ? (
                            `How the ${o.name} get there is broken down below.`
                          ) : (
                            <>
                              The {o.name} are usually the {x.ms} seed
                              {before ? ` and have to win ${before} playoff game${before > 1 ? 's' : ''} to get there` : ''}.
                            </>
                          )}
                        </span>
                      </li>
                    );
                  })
                ) : (
                  <li className="border-t border-[#e4e4e2] py-2 text-sm text-[#5c5c5c]">
                    {calc ? `No simulated season matches these picks for the ${nm}.` : 'Working out the odds'}
                  </li>
                )}
              </ul>
              {calc && picks[1] >= 0 && calc.road.length > 0 && (
                <div className="mt-1 border-t border-[#e4e4e2] pt-3">
                  <b className="text-sm">
                    How the {T[picks[1]].name} end up facing the {nm} in the Divisional round
                  </b>
                  <p className="mt-0.5 text-xs text-[#5c5c5c]">
                    The 1 seed plays the lowest seed left after wild card weekend, so it depends on where the {T[picks[1]].name} are seeded and
                    who wins around them.
                  </p>
                  <ul className="mt-2 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                    {calc.road.map((x) => {
                      const o = T[picks[1]];
                      return (
                        <li key={`${x.fSeed}-${x.oSeed}`} className="rounded-lg border border-[#e4e4e2] bg-[#fafaf9] p-3 text-sm">
                          <b>
                            {o.name} as the {x.oSeed} seed{branch === 1 ? '' : `, ${nm} as the ${x.fSeed} seed`}
                          </b>
                          <span className="block text-xs text-[#5c5c5c]">{ppPct(x.share)} of the ways this matchup happens</span>
                          {x.games.length ? (
                            <ul className="mt-2 space-y-1.5 text-xs">
                              {x.games.map((g) => (
                                <li key={g.hs} className="flex gap-2">
                                  <span className="w-9 shrink-0 font-semibold tabular-nums" style={{ color: GOOD }}>
                                    {ppPct(g.p)}
                                  </span>
                                  <span>
                                    {g.own ? (
                                      <>
                                        <b>
                                          {o.name} win {g.win === g.hs ? 'at home against' : 'on the road at'} the {g.win === g.hs ? g.as : g.hs} seed
                                        </b>
                                        <span className="block text-[#5c5c5c]">
                                          Most often the{' '}
                                          {g.vs
                                            .slice(0, 2)
                                            .map((v) => `${T[v.i].name} (${ppPct(v.share)} of the time, ${o.name} win ${ppPct(v.p)})`)
                                            .join(' or the ')}
                                          .
                                        </span>
                                      </>
                                    ) : (
                                      <b>
                                        The {g.win} seed beats the {g.win === g.hs ? g.as : g.hs} seed
                                      </b>
                                    )}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <span className="mt-2 block text-xs text-[#5c5c5c]">No other wild card result is needed.</span>
                          )}
                          <span className="mt-2 block border-t border-[#e4e4e2] pt-2 text-xs text-[#5c5c5c]">
                            {branch === 1 ? '' : `If the ${nm} win their wild card game: `}
                            {x.games.length > 1 ? 'All of that together' : 'That'} happens about {ppPct(x.pMatch)} of the time when the seeds fall
                            this way.
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>

      </div>
    </>
  );
}
