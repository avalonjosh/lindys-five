'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { PerfectPathData } from '@/lib/services/nflPerfectPath';
import { ppShareQuery } from '@/lib/utils/perfectPathShare';
import { createPerfectPath, ppLabel, ppOneIn, ppPct, type PPGame, type PPSim, type PPTeam } from '@/lib/utils/perfectPath';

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

function rootFor(s: State, games: PPGame[]) {
  const { S } = s;
  const G = games.length;
  const cnt = new Float64Array(G);
  const sH = new Float64Array(G);
  const sA = new Float64Array(G);
  let any = 0;
  for (let k = 0; k < S.N; k++) {
    const base = k * G;
    for (let g = 0; g < G; g++) cnt[g] += S.outc[base + g];
    if (!matches(s, k, -1)) continue;
    any++;
    const w = S.wt[k];
    for (let g = 0; g < G; g++) {
      if (S.outc[base + g]) sH[g] += w;
      else sA[g] += w;
    }
  }
  const out: RootGame[] = [];
  for (let g = 0; g < G; g++) {
    if (!cnt[g] || cnt[g] === S.N) continue;
    const pH = sH[g] / cnt[g];
    const pA = sA[g] / (S.N - cnt[g]);
    const good = pH >= pA ? games[g].h : games[g].a;
    const hi = Math.max(pH, pA);
    const lo = Math.min(pH, pA);
    out.push({ g, good, bad: good === games[g].h ? games[g].a : games[g].h, diff: hi - lo, ratio: lo > 0 ? hi / lo : Infinity });
  }
  const all = any < 30 ? [] : out.filter((x) => x.diff > 0).sort((a, b) => b.diff - a.diff);
  return { list: all.slice(0, 8), all, any };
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
  const short = (r: number) => (r === 2 ? `${conf} title` : RN[r]);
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
    return { dists, pp, all, rf, po };
  }, [S, F, branch, picks, games]);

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
  const brP = br ? (branch === 1 ? br[0] : br[1]) : 0;
  const brTxt = `${branch === 1 ? '1 seed, bye week' : 'Wild card weekend'}${brP ? ` (${ppPct(brP)})` : ''}`;
  const matchup = (r: number) => (calc && picks[r] >= 0 ? ppPct(calc.dists[r].find((x) => x.i === picks[r])?.p ?? 0) : '');
  const top3 = (calc?.rf.list ?? []).slice(0, 3).map((x) => `Root for ${T[x.good].ab} over ${T[x.bad].ab} (Week ${games[x.g].wk})`);

  const shareText = [
    `My ${nm} perfect path (Lindy's Five):`,
    brTxt,
    ...rounds.map((r) => `${RN[r]}: ${picks[r] >= 0 ? `${T[picks[r]].name} (${matchup(r)} matchup)` : 'anyone'}`),
    `Odds of the ${nm} winning it all this way: ${odds && pp ? odds + (pp.p >= 0.01 ? ` (${ppPct(pp.p)})` : '') : 'not in the sims'}`,
    ...top3,
    'https://www.lindysfive.com/perfect-path',
  ].join('\n');

  const note = (msg: string) => {
    setCopied(msg);
    setTimeout(() => setCopied(''), 2500);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      note('Copied');
    } catch {
      note('Your browser blocked copying here');
    }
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
              ['dvoa', 'DVOA', () => fill('dvoa', (x) => dv(x.i) * 100 + T[x.i].rating / 1000, 0.01)],
              ['pd', 'Point Differential', () => fill('pd', (x) => T[x.i].rating * 100 + dv(x.i) / 1000, 0.01)],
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

      <div className="mt-3 grid grid-cols-1 gap-3 lg:mt-4 lg:grid-cols-2">
        <div className={`${card} px-4 py-6 text-center`}>
          <h3 className="mb-2 text-2xl leading-none text-[#1c1c1c]" style={FONT}>
            Your path
          </h3>
          <div className="flex min-h-[34px] flex-wrap justify-center gap-1.5">
            {rounds.map((r) =>
              picks[r] >= 0 ? (
                <span key={r} className="inline-flex items-center gap-1.5 rounded-full border border-[#e4e4e2] bg-[#f5f5f4] py-1 pl-1.5 pr-2.5 text-[13px]">
                  <Logo t={T[picks[r]]} size={20} />
                  {short(r)}
                </span>
              ) : (
                <span key={r} className="inline-flex items-center rounded-full border border-[#e4e4e2] bg-[#f5f5f4] px-2.5 py-1 text-[13px] text-[#5c5c5c]">
                  {short(r)}: any
                </span>
              )
            )}
          </div>
          <div className="mb-1.5 mt-3 text-[54px] leading-[0.95] sm:text-[72px]" style={{ ...FONT, color: GOOD }}>
            {!pp ? '–' : odds ?? 'Not in our sims'}
          </div>
          <span className="inline-block rounded-full px-3 py-1 text-[13px] font-bold" style={{ background: GOOD_BG, color: GOOD }}>
            {!pp ? 'Working out the odds' : pp.c === 0 ? 'Try other picks' : chosen.length ? ppLabel(pp.p) : 'Any path'}
          </span>
          {pp && calc && (
            <p className="mx-auto mt-3 max-w-sm text-[13px] text-[#5c5c5c]">
              Chance the {nm} win the Super Bowl with {chosen.length ? 'these opponents' : 'any opponents'}, on this seed branch ({ppPct(pp.p)}). Any path,
              any seed: {ppPct(calc.all)}.
            </p>
          )}
        </div>

        <div className={`${card} lg:order-3 lg:col-span-2`}>
          <h3 className="mb-2 text-2xl leading-none text-[#1c1c1c]" style={FONT}>
            What has to happen
          </h3>
          <div className="grid grid-cols-1 gap-4">
            <div>
              <b className="text-sm">Regular season games to root for</b>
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
                      : calc.rf.any < 30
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
                          The {nm} win about {pct}% of these games. The {o.name} are usually the {x.ms} seed
                          {before ? ` and have to win ${before} playoff game${before > 1 ? 's' : ''} to get there` : ''}.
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
            </div>
          </div>
        </div>

      <section
        className="mx-auto mt-1 flex w-full max-w-2xl flex-col rounded-2xl border p-3 sm:p-4 lg:order-2 lg:mt-0 lg:max-w-none lg:p-5"
        style={{ background: `linear-gradient(135deg, ${mix(tc, 11)}, ${mix(ta, 9)})`, borderColor: mix(tc, 22) }}
      >
        <div className="flex items-center gap-3">
          <span
            className="flex h-[52px] w-[52px] flex-none items-center justify-center rounded-full bg-white"
            style={{ boxShadow: `0 0 0 3px #fff, 0 0 0 5px ${ta}` }}
          >
            <Logo t={team} size={38} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-[26px] leading-none text-[#1c1c1c]" style={FONT}>
              My {nm} perfect path
            </span>
            <span className="mt-0.5 text-xs text-[#5c5c5c]">Lindy&apos;s Five · Perfect Path</span>
          </span>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <span className="inline-flex items-center rounded-full border bg-white px-2.5 py-1 text-[13px]" style={{ borderColor: mix(tc, 18) }}>
            {brTxt}
          </span>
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
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 lg:mt-auto lg:pt-4">
          {odds && pp ? (
            <>
              <b className="rounded-full px-3.5 pb-1 pt-1.5 text-[28px] font-normal leading-none sm:text-3xl" style={{ ...FONT, background: tc, color: tt, boxShadow: `inset 0 -3px 0 ${ta}` }}>
                {odds}
              </b>
              <span className="text-[13px] text-[#5c5c5c]">
                {pp.p >= 0.01 ? `${ppPct(pp.p)} chance. ` : ''}
                {ppLabel(pp.p)}, {nm} win every game
              </span>
            </>
          ) : (
            <span className="text-[13px] text-[#5c5c5c]">{calc ? 'Not in our simulated seasons' : 'Working out the odds'}</span>
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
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
          <button type="button" onClick={copy} disabled={busy} className="min-h-10 px-1 text-[13px] font-semibold text-[#5c5c5c] underline underline-offset-[3px] disabled:opacity-50">
            Copy text
          </button>
        </div>
        {top3.length > 0 && (
          <p className="mt-2 text-[13px] text-[#5c5c5c] lg:hidden">
            {top3.map((x) => (
              <span key={x} className="block">
                {x}
              </span>
            ))}
          </p>
        )}
        <span aria-live="polite" className="mt-1 block min-h-[18px] text-[13px] lg:min-h-0" style={{ color: GOOD }}>
          {copied}
        </span>
      </section>
      </div>
    </>
  );
}
