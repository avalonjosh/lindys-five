'use client';

import { useMemo, useState } from 'react';
import { ONE_SEED_TEAMS, type Finish, type OneSeedTeam } from '@/lib/data/nflOneSeedsRest';
import {
  FINISH_ORDER,
  FINISH_STYLE,
  QB_USE_LABEL,
  ROUNDS,
  dvoaText,
  luckLabel,
  ordinal,
  qbUse,
  qbUseDetail,
  qualityRank,
  tierOf,
  type QBUse,
} from '@/lib/utils/nflOneSeeds';
import NFLLogo from './NFLLogo';

const QB_SHORT: Record<QBUse, string> = { play: 'Played through', mix: 'Mixed', rest: 'Rested' };
const QB_ORDER: QBUse[] = ['play', 'mix', 'rest'];
const TIER_ORDER = ['Elite', 'Strong', 'Middling'];
const LUCK_MIN = -1.5;
const LUCK_SPAN = 6.5;

function Chip({
  on,
  onClick,
  label,
  title,
  color = '#5c5c58',
  tint = '#ececea',
}: {
  on: boolean;
  onClick: () => void;
  label: string;
  title: string;
  color?: string;
  tint?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      title={title}
      onClick={onClick}
      className="inline-flex min-h-8 items-center justify-center gap-1 whitespace-nowrap rounded-md border px-1 py-1 text-xs sm:gap-1.5 sm:px-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1c1c1c]"
      style={{
        background: on ? tint : '#ffffff',
        borderColor: on ? color : '#d6d6d3',
        fontWeight: on ? 600 : 500,
      }}
    >
      <i className="h-2 w-2 rounded-full" style={{ background: color }} />
      {label}
    </button>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[6.2em_minmax(0,1fr)] gap-2 border-t border-[#e4e4e2] py-1.5 text-sm sm:text-[15px]">
      <span className="pt-0.5 text-xs font-semibold text-[#5c5c5c]">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function TeamCard({ t }: { t: OneSeedTeam }) {
  const fs = FINISH_STYLE[t.finish];
  const champ = t.finish === 'won-sb';
  const use = qbUse(t);
  const qualityWidth = ((11 - Math.min(qualityRank(t), 10)) / 10) * 100;
  const zero = (-LUCK_MIN / LUCK_SPAN) * 100;
  const luckWidth = (Math.abs(Math.max(LUCK_MIN, Math.min(5, t.luck))) / LUCK_SPAN) * 100;
  const dv = dvoaText(t);

  return (
    <article
      className="rounded-2xl bg-white p-3 shadow-sm sm:p-4"
      style={{
        border: champ ? `3px solid ${fs.border}` : `1.5px solid ${fs.border}`,
        background: fs.tint,
        boxShadow: champ ? '0 0 0 4px rgba(14,138,62,.15), 0 4px 14px rgba(14,138,62,.2)' : undefined,
      }}
    >
      {champ && (
        <span className="mb-1.5 inline-block rounded px-1.5 py-1 text-[11px] font-bold uppercase leading-none tracking-wider text-white" style={{ background: fs.border }}>
          Champion
        </span>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-2xl leading-none text-[#1c1c1c]" style={{ fontFamily: 'Bebas Neue, sans-serif' }}>
          <NFLLogo abbr={t.abbr} year={t.year} size={32} />
          <span>
            {t.year} {t.name}
            <small className="ml-2 font-sans text-sm font-semibold text-[#5c5c5c]">{t.record}</small>
          </span>
        </h3>
        <span className="whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold" style={{ background: fs.bg, color: fs.text, boxShadow: champ ? `inset 0 0 0 2px ${fs.border}` : undefined }}>
          {fs.label}
        </span>
      </div>

      <div className="my-2.5 flex flex-wrap gap-1.5 text-xs">
        <span className="rounded-md border border-[#e4e4e2] bg-white px-2 py-0.5">
          <b>{t.gamesLeft}</b> game{t.gamesLeft > 1 ? 's' : ''} left when clinched
        </span>
        <span className="rounded-md border border-[#22252a] bg-white px-2 py-0.5 text-[#22252a]">
          {QB_USE_LABEL[use]} ({qbUseDetail(t)})
        </span>
        <span className="flex basis-full flex-wrap gap-1.5 whitespace-nowrap sm:basis-auto">
          <span
            className="rounded-md border border-[#e4e4e2] bg-white px-1.5 py-0.5 sm:px-2"
            title={`From the team's game in the week it clinched (${t.clinchToPlayoff.from}) to the first playoff game (${t.daysOff.to})`}
          >
            Clinch to playoffs: <b>{t.clinchToPlayoff.days}</b> days
          </span>
          <span
            className="rounded-md border border-[#e4e4e2] bg-white px-1.5 py-0.5 sm:px-2"
            title={`From the last game the starting QB played most of (${t.daysOff.from}) to the first playoff game (${t.daysOff.to})`}
          >
            QB rest: <b>{t.daysOff.days}</b> days<span className="hidden sm:inline">, since {t.daysOff.from}</span>
          </span>
        </span>
      </div>

      <Row label={t.gamesLeft > 1 ? 'Games after clinching' : 'Game after clinching'}>
        {t.gamesAfterClinch.length > 1 ? (
          <ul className="list-disc pl-4">
            {t.gamesAfterClinch.map((g, i) => (
              <li key={i}>{g.note}</li>
            ))}
          </ul>
        ) : (
          t.gamesAfterClinch[0].note
        )}
      </Row>

      <Row label="Playoff run">
        <div className="flex flex-wrap gap-1.5">
          {t.playoffRun.map((g, i) => {
            const title = champ && i === 2;
            const win = g.result === 'W';
            return (
              <span
                key={i}
                className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs leading-tight"
                style={{
                  background: title ? '#0b8239' : win ? '#6b7280' : '#ffffff',
                  color: win ? '#ffffff' : '#1c1c1c',
                  border: title ? '2px solid #0b4d24' : `1px solid ${win ? '#6b7280' : '#e4e4e2'}`,
                  fontWeight: title ? 700 : 400,
                }}
              >
                <span className="rounded-full bg-white p-0.5">
                  <NFLLogo abbr={g.opp} year={t.year} size={18} />
                </span>
                <span>
                  <small className="block opacity-75">{ROUNDS[i]}</small>
                  {win ? 'Beat' : 'Lost to'} {g.opp} {g.score}
                </span>
              </span>
            );
          })}
        </div>
      </Row>

      <Row label="Team quality">
        <div>
          <b>{tierOf(t)}:</b> {dv ? `DVOA ${dv}, SRS ${ordinal(t.srsRank)}` : `${ordinal(t.srsRank)} in the league by SRS`}
        </div>
        <div className="mt-1 h-2 overflow-hidden rounded bg-[#ebebea]">
          <div className="h-full rounded" style={{ width: `${qualityWidth}%`, background: '#1a7f3c' }} />
        </div>
      </Row>

      <Row label="Luck">
        <div>
          <b>{luckLabel(t.luck)}:</b> {t.luckIsEstimate ? 'about ' : ''}
          {Math.abs(t.luck).toFixed(1)} {t.luck >= 0 ? 'more' : 'fewer'} wins than expected; {t.closeGames} in close games
        </div>
        <div className="relative mt-1 h-2 rounded bg-[#ebebea]">
          <div
            className="absolute inset-y-0 rounded"
            style={{
              left: `${t.luck >= 0 ? zero : zero - luckWidth}%`,
              width: `${luckWidth}%`,
              background: t.luck >= 0 ? '#6b7280' : '#c9ccd1',
            }}
          />
          <div className="absolute -inset-y-0.5 w-0.5 bg-[#1c1c1c]/50" style={{ left: `${zero}%` }} />
        </div>
      </Row>
    </article>
  );
}

export default function TeamCards() {
  const years = useMemo(() => [...new Set(ONE_SEED_TEAMS.map((t) => t.year))].sort((a, b) => a - b), []);
  const leftValues = useMemo(() => [...new Set(ONE_SEED_TEAMS.map((t) => t.gamesLeft))].sort((a, b) => a - b), []);
  const y0 = years[0];
  const y1 = years[years.length - 1];

  const [finishes, setFinishes] = useState<Finish[]>([]);
  const [lefts, setLefts] = useState<number[]>([]);
  const [uses, setUses] = useState<QBUse[]>([]);
  const [tiers, setTiers] = useState<string[]>([]);
  const [from, setFrom] = useState(y0);
  const [to, setTo] = useState(y1);

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const shown = ONE_SEED_TEAMS.filter(
    (t) =>
      (!finishes.length || finishes.includes(t.finish)) &&
      (!lefts.length || lefts.includes(t.gamesLeft)) &&
      (!uses.length || uses.includes(qbUse(t))) &&
      (!tiers.length || tiers.includes(tierOf(t))) &&
      t.year >= from &&
      t.year <= to
  );
  const filtered = finishes.length + lefts.length + uses.length + tiers.length > 0 || from !== y0 || to !== y1;
  const reset = () => {
    setFinishes([]);
    setLefts([]);
    setUses([]);
    setTiers([]);
    setFrom(y0);
    setTo(y1);
  };

  const selectClass = 'h-8 rounded-md border border-[#c9ccd1] bg-white px-2 text-xs text-[#1c1c1c]';
  const groupLabel = 'text-xs font-semibold text-[#5c5c5c]';

  return (
    <>
      <div className="mb-4 grid grid-cols-2 items-start gap-x-3 gap-y-3 sm:flex sm:flex-wrap sm:gap-x-4">
        <div role="group" aria-label="Filter by result" className="col-span-2 flex flex-col gap-1.5">
          <span className={groupLabel}>Result</span>
          <div className="grid grid-cols-2 gap-1 sm:flex sm:flex-wrap">
            {FINISH_ORDER.map((f) => (
              <Chip
                key={f}
                on={finishes.includes(f)}
                onClick={() => setFinishes(toggle(finishes, f))}
                label={FINISH_STYLE[f].label}
                title={FINISH_STYLE[f].label}
                color={FINISH_STYLE[f].border}
                tint={FINISH_STYLE[f].tint}
              />
            ))}
          </div>
        </div>
        <div role="group" aria-label="Filter by games left when clinched" className="col-span-2 flex flex-col gap-1.5">
          <span className={groupLabel}>Games left when clinched</span>
          <div className="grid grid-cols-3 gap-1 sm:flex sm:flex-wrap">
            {leftValues.map((n) => {
              const label = `${n} game${n > 1 ? 's' : ''} left`;
              return <Chip key={n} on={lefts.includes(n)} onClick={() => setLefts(toggle(lefts, n))} label={label} title={label} />;
            })}
          </div>
        </div>
        <div role="group" aria-label="Filter by how the QB was used" className="col-span-2 flex flex-col gap-1.5">
          <span className={groupLabel}>QB in games after clinching</span>
          <div className="grid grid-cols-3 gap-1 sm:flex sm:flex-wrap">
            {QB_ORDER.map((u) => (
              <Chip key={u} on={uses.includes(u)} onClick={() => setUses(toggle(uses, u))} label={QB_SHORT[u]} title={QB_USE_LABEL[u]} />
            ))}
          </div>
        </div>
        <div role="group" aria-label="Filter by team quality" className="col-span-2 flex flex-col gap-1.5">
          <span className={groupLabel}>Team quality</span>
          <div className="grid grid-cols-3 gap-1 sm:flex sm:flex-wrap">
            {TIER_ORDER.map((q) => (
              <Chip key={q} on={tiers.includes(q)} onClick={() => setTiers(toggle(tiers, q))} label={q} title={`${q} by DVOA and SRS`} />
            ))}
          </div>
        </div>
        <div role="group" aria-label="Filter by season" className="flex flex-col gap-1.5">
          <span className={groupLabel}>Seasons</span>
          <div className="flex items-center gap-1.5 text-xs text-[#5c5c5c]">
            <select
              aria-label="From season"
              className={selectClass}
              value={from}
              onChange={(e) => {
                const v = Number(e.target.value);
                setFrom(v);
                if (v > to) setTo(v);
              }}
            >
              {years.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
            <span>to</span>
            <select
              aria-label="To season"
              className={selectClass}
              value={to}
              onChange={(e) => {
                const v = Number(e.target.value);
                setTo(v);
                if (v < from) setFrom(v);
              }}
            >
              {years.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex basis-full flex-col items-start gap-0.5 self-end whitespace-nowrap text-sm text-[#5c5c5c] sm:flex-row sm:items-center sm:gap-3">
          <span aria-live="polite">
            {shown.length ? '' : 'No teams match. '}Showing {shown.length} of {ONE_SEED_TEAMS.length}
          </span>
          {filtered && (
            <button type="button" onClick={reset} className="font-semibold underline" style={{ color: '#1a7f3c' }}>
              Show all
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 sm:gap-4">
        {shown.map((t) => (
          <TeamCard key={`${t.year}-${t.abbr}`} t={t} />
        ))}
      </div>
    </>
  );
}
