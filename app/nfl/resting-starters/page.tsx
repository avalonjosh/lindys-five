import type { Metadata } from 'next';
import Link from 'next/link';
import SiteFooter from '@/components/SiteFooter';
import NFLLogo from '@/components/nfl/resting/NFLLogo';
import TeamCards from '@/components/nfl/resting/TeamCards';
import QualityLuckChart from '@/components/nfl/resting/QualityLuckChart';
import { BILLS_NOW, FIRST_SEASON, LAST_SEASON, ONE_SEED_TEAMS, type Finish, type OneSeedTeam } from '@/lib/data/nflOneSeedsRest';
import {
  FINISH_ORDER,
  FINISH_STYLE,
  TIERS,
  blendedRank,
  countFinishes,
  luckLabel,
  ordinal,
  qbUse,
  tierOf,
  tierOfRank,
} from '@/lib/utils/nflOneSeeds';

const BASE = 'https://www.lindysfive.com';
const URL = `${BASE}/nfl/resting-starters`;
const T = ONE_SEED_TEAMS;
const N = T.length;

const title = 'Does Resting Starters Pay Off? Every NFL 1 Seed That Clinched Early';
const description = `How all ${N} NFL 1 seeds since ${FIRST_SEASON} that clinched with a game or more to spare handled their last regular-season games, and how far each one went in the playoffs.`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: URL },
  openGraph: { title, description, type: 'article', url: URL, siteName: "Lindy's Five" },
  twitter: { card: 'summary', title, description },
};

const pct = (c: number, n: number) => (n ? Math.round((c / n) * 100) : 0);
const none = (n: number) => (n === 0 ? 'none' : String(n));
const reached = (a: OneSeedTeam[]) => a.filter((t) => t.finish === 'won-sb' || t.finish === 'lost-sb').length;
const won = (a: OneSeedTeam[]) => a.filter((t) => t.finish === 'won-sb').length;
const names = (a: OneSeedTeam[]) => {
  const l = a.map((t) => `${t.year} ${t.name}`);
  return l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0] ?? '';
};

const FONT = { fontFamily: 'Bebas Neue, sans-serif' };
const COLUMNS: { key: Finish | 'reached'; label: string; short: string }[] = [
  { key: 'lost-first', label: 'Lost first playoff game', short: 'Lost first' },
  { key: 'lost-conf', label: 'Lost conference title game', short: 'Lost conf' },
  { key: 'lost-sb', label: 'Lost Super Bowl', short: 'Lost SB' },
  { key: 'won-sb', label: 'Won Super Bowl', short: 'Won SB' },
  { key: 'reached', label: 'Reached Super Bowl', short: 'Reached SB' },
];

interface GroupRow {
  label: string;
  sub?: string;
  teams: OneSeedTeam[];
}

function Section({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mb-6 scroll-mt-4 rounded-2xl border-2 border-gray-200 bg-white p-3 shadow-sm sm:p-6">
      {children}
    </section>
  );
}

function H2({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-3xl text-gray-900 md:text-4xl" style={FONT}>
      {children}
    </h2>
  );
}

function ColumnHeader() {
  return (
    <div className="hidden grid-cols-[minmax(0,1.6fr)_repeat(5,minmax(0,1fr))] items-end gap-2.5 border-b border-gray-200 px-2.5 py-2 text-xs font-semibold leading-tight text-gray-500 sm:grid">
      <div>Group</div>
      {COLUMNS.map((c) => (
        <div key={c.key} style={c.key === 'reached' ? { color: '#1a7f3c' } : undefined}>
          {c.label}
        </div>
      ))}
    </div>
  );
}

function GroupRows({ rows }: { rows: GroupRow[] }) {
  return (
    <>
      {rows.map((r, i) => {
        const c = countFinishes(r.teams);
        const n = r.teams.length;
        return (
          <div
            key={r.label}
            className={`grid grid-cols-5 items-end gap-1.5 border-b border-gray-200 px-2.5 py-2.5 sm:grid-cols-[minmax(0,1.6fr)_repeat(5,minmax(0,1fr))] sm:gap-2.5 ${i % 2 ? '' : 'bg-gray-50'}`}
          >
            <div className="col-span-5 sm:col-span-1">
              <b className="block font-semibold leading-tight text-gray-900">{r.label}</b>
              <span className="text-xs text-gray-500">
                {n} teams{r.sub ? `. ${r.sub}` : ''}
              </span>
            </div>
            {COLUMNS.map((col) => {
              const v = col.key === 'reached' ? c['won-sb'] + c['lost-sb'] : c[col.key];
              return (
                <div key={col.key}>
                  <span className="block min-h-[2.3em] text-[11px] leading-tight text-gray-500 sm:hidden">{col.short}</span>
                  <b className="block text-xl leading-none sm:text-2xl" style={{ ...FONT, color: col.key === 'reached' ? '#1a7f3c' : undefined }}>
                    {pct(v, n)}%
                  </b>
                  <span className="block text-xs text-gray-500">
                    {v} of {n}
                  </span>
                  <span className="mt-1.5 block h-1.5 overflow-hidden rounded bg-gray-200">
                    <span className="block h-full" style={{ width: `${pct(v, n)}%`, background: '#1a7f3c' }} />
                  </span>
                </div>
              );
            })}
          </div>
        );
      })}
    </>
  );
}

function OutcomeKey({ round = false }: { round?: boolean }) {
  return (
    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-gray-600">
      {FINISH_ORDER.map((f) => (
        <span key={f} className={f === 'won-sb' ? 'font-bold' : undefined}>
          <i
            className={`mr-1.5 inline-block h-3 w-3 align-[-1px] ${round ? 'rounded-full' : 'rounded-sm'}`}
            style={{ background: FINISH_STYLE[f].bg, border: `${f === 'won-sb' ? 2 : 1}px solid ${FINISH_STYLE[f].border}` }}
          />
          {f === 'lost-conf' ? 'Lost conference title game' : f === 'lost-first' ? 'Lost first playoff game' : FINISH_STYLE[f].label}
        </span>
      ))}
    </div>
  );
}

export default function RestingStartersPage() {
  const all = countFinishes(T);
  const byUse = {
    play: T.filter((t) => qbUse(t) === 'play'),
    mix: T.filter((t) => qbUse(t) === 'mix'),
    rest: T.filter((t) => qbUse(t) === 'rest'),
  };
  const leftValues = [...new Set(T.map((t) => t.gamesLeft))].sort((a, b) => a - b);
  const byLeft = leftValues.map((n) => ({ n, teams: T.filter((t) => t.gamesLeft === n) }));
  const byTier = TIERS.map((tier) => ({ ...tier, teams: T.filter((t) => tierOf(t) === tier.name) }));
  const tierTeams = (name: string) => byTier.find((b) => b.name === name)?.teams ?? [];

  const groupSizes = [...Object.values(byUse), ...byLeft.map((g) => g.teams)].map((a) => a.length).filter(Boolean);
  const minSize = Math.min(...groupSizes);
  const maxSize = Math.max(...groupSizes);

  const champs = T.filter((t) => t.finish === 'won-sb');
  const veryLucky = T.filter((t) => luckLabel(t.luck) === 'Very lucky');
  const billsRank = blendedRank(BILLS_NOW.srsRank, BILLS_NOW.dvoaRank);
  const billsTier = tierOfRank(billsRank);
  const billsPeers = tierTeams(billsTier);
  const eliteChamps = champs.filter((t) => tierOf(t) === 'Elite');
  const strongChamps = champs.filter((t) => tierOf(t) === 'Strong');
  const middling = tierTeams('Middling');

  const seasonsWith = new Set(T.map((t) => t.year));
  const emptySeasons: number[] = [];
  for (let y = FIRST_SEASON; y <= LAST_SEASON; y++) if (!seasonsWith.has(y)) emptySeasons.push(y);
  const emptyList = emptySeasons.length > 1 ? `${emptySeasons.slice(0, -1).join(', ')} or ${emptySeasons[emptySeasons.length - 1]}` : String(emptySeasons[0] ?? '');

  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: title,
      description,
      url: URL,
      publisher: { '@type': 'Organization', name: "Lindy's Five", url: BASE },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: BASE },
        { '@type': 'ListItem', position: 2, name: 'NFL Playoff Odds', item: `${BASE}/nfl/playoff-odds` },
        { '@type': 'ListItem', position: 3, name: 'Resting Starters', item: URL },
      ],
    },
  ];

  const figs = [
    { big: String(N), text: `1 seeds clinched early since ${FIRST_SEASON}` },
    { big: `${pct(reached(T), N)}%`, text: `reached the Super Bowl (${reached(T)} of ${N})` },
    { big: `${pct(all['won-sb'], N)}%`, text: `won the Super Bowl (${all['won-sb']} of ${N})`, green: true },
    { big: `${pct(all['lost-first'], N)}%`, text: `lost their first playoff game (${all['lost-first']} of ${N})` },
  ];

  const pill = 'rounded-lg bg-white px-4 py-2 text-sm font-semibold text-gray-900 shadow hover:shadow-md';

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <header className="border-b-4 shadow-xl" style={{ background: '#013369', borderBottomColor: '#D50A0A' }}>
        <div className="mx-auto max-w-5xl px-4 py-8 text-center md:py-12">
          <Link href="/" className="mb-2 inline-block">
            <p className="text-xl font-bold text-white/70 transition-colors hover:text-white md:text-2xl" style={FONT}>
              Lindy&apos;s Five
            </p>
          </Link>
          <h1 className="mb-3 text-3xl font-bold text-white md:text-5xl" style={FONT}>
            Does resting starters pay off in the playoffs?
          </h1>
          <p className="mx-auto max-w-2xl text-base text-white/80 md:text-lg">
            Here&apos;s how all {N} NFL 1 seeds since {FIRST_SEASON} that clinched with a game or more to spare handled their last
            regular-season games, and how far each one went in the playoffs.
          </p>
        </div>
      </header>

      <nav aria-label="Breadcrumb" className="mx-auto max-w-5xl px-4 py-3 text-sm text-gray-500">
        <Link href="/" className="hover:text-gray-700">Home</Link>
        <span className="mx-2">/</span>
        <Link href="/nfl/playoff-odds" className="hover:text-gray-700">NFL Playoff Odds</Link>
        <span className="mx-2">/</span>
        <span className="text-gray-600">Resting Starters</span>
      </nav>

      <main className="mx-auto max-w-5xl px-2 pb-10 sm:px-4">
        <section className="mb-6 rounded-2xl border-2 border-gray-200 bg-white p-3 shadow-sm sm:p-6">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {figs.map((f) => (
              <div key={f.text}>
                <b className="block text-5xl leading-none md:text-6xl" style={{ ...FONT, color: f.green ? '#1a7f3c' : '#111827' }}>
                  {f.big}
                </b>
                <span className="mt-1 block text-sm text-gray-600">{f.text}</span>
              </div>
            ))}
          </div>

          <div className="mt-5 grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-2">
            {T.map((t) => {
              const fs = FINISH_STYLE[t.finish];
              const champ = t.finish === 'won-sb';
              return (
                <div
                  key={`${t.year}-${t.abbr}`}
                  aria-label={champ ? `${t.year} ${t.name}, Super Bowl champion` : undefined}
                  className="flex items-center gap-1.5 rounded-md px-1.5 py-1.5 text-xs leading-tight"
                  style={{
                    background: fs.bg,
                    color: fs.text,
                    border: champ ? `3px solid ${fs.border}` : `1px solid ${fs.bg}`,
                    boxShadow: champ ? '0 0 0 3px rgba(14,138,62,.22), 0 3px 10px rgba(14,138,62,.35)' : undefined,
                    fontWeight: champ ? 700 : 400,
                  }}
                >
                  <span className="rounded-full bg-white p-0.5">
                    <NFLLogo abbr={t.abbr} year={t.year} size={22} />
                  </span>
                  <span>
                    <b className="block text-base leading-none" style={FONT}>
                      {t.year} {t.abbr}
                    </b>
                    {t.record}
                  </span>
                </div>
              );
            })}
          </div>
          <OutcomeKey />

          <div className="mt-5 flex flex-wrap gap-2">
            <a href="#bottom-line" className={pill}>Bottom line</a>
            <a href="#every-team" className={pill}>Every team</a>
            <a href="#strength-luck" className={pill}>Team quality vs luck</a>
            <a href="#sources" className={pill}>Sources</a>
            <Link href="/nfl/playoff-odds" className={`${pill} text-sabres-blue`}>NFL Playoff Odds</Link>
            <Link href="/pick-the-bills" className={`${pill} text-sabres-blue`}>Pick the Bills</Link>
          </div>
        </section>

        <Section id="bottom-line">
          <H2>The bottom line, by scenario</H2>
          <p className="mt-1 text-sm text-gray-600 sm:text-base">
            Each row shows how teams in that group finished. The percentages in a row add up to 100%. The last column, reached the
            Super Bowl, is the lost-Super-Bowl and won-Super-Bowl columns added together.
          </p>

          <div className="mt-3 border-t-2 border-gray-900">
            <ColumnHeader />
            <h3 className="mt-5 text-xl text-gray-900" style={FONT}>Everyone</h3>
            <GroupRows rows={[{ label: `All ${N} teams`, teams: T }]} />
            <h3 className="mt-6 text-xl text-gray-900" style={FONT}>By how the starting QB was used across the games after clinching</h3>
            <ColumnHeader />
            <GroupRows
              rows={[
                { label: 'QB played through', sub: 'Most of every game', teams: byUse.play },
                { label: 'QB use mixed', sub: 'Played in some games, rested in others', teams: byUse.mix },
                { label: 'QB rested throughout', sub: 'Half or less, or sat, in every game', teams: byUse.rest },
              ]}
            />
            <h3 className="mt-6 text-xl text-gray-900" style={FONT}>By games left when the 1 seed was locked</h3>
            <ColumnHeader />
            <GroupRows rows={byLeft.map((g) => ({ label: `${g.n} game${g.n > 1 ? 's' : ''} left`, teams: g.teams }))} />
          </div>

          <div className="mt-5 max-w-3xl rounded-lg border px-4 py-3 text-sm text-gray-800 sm:text-base" style={{ borderColor: '#0b8239', background: '#f2faf4' }}>
            <b>Small samples.</b> Most of these groups hold {minSize} to {maxSize} teams, so one team moves a percentage by{' '}
            {Math.round(100 / maxSize)} to {Math.round(100 / minSize)} points. Treat them as what happened, not as odds. Rest
            didn&apos;t stop teams from reaching the Super Bowl, but titles lean the other way: teams whose QB played through every
            game after clinching won {won(byUse.play)} of {byUse.play.length}, teams that rested him throughout won{' '}
            {won(byUse.rest)} of {byUse.rest.length}, and the {byUse.mix.length} mixed teams won {none(won(byUse.mix))}.
          </div>

          <div className="mt-6 grid grid-cols-1 gap-7 md:grid-cols-2">
            <div>
              <h3 className="text-2xl text-gray-900" style={FONT}>Results by team quality</h3>
              <p className="mt-1 text-sm text-gray-600">
                How each team quality tier finished. Team quality blends each team&apos;s league rank in DVOA (two-thirds) and SRS
                (one-third); teams with no DVOA rank use SRS alone.
              </p>
              {byTier.map((b) => {
                const c = countFinishes(b.teams);
                return (
                  <div key={b.name} className="my-2.5 grid grid-cols-[7em_minmax(0,1fr)_3em] items-center gap-2.5 text-sm">
                    <div>
                      <b>{b.name}</b>
                      <br />
                      <span className="text-xs text-gray-500">{b.range}</span>
                    </div>
                    <div className="flex h-7 overflow-hidden rounded bg-gray-200">
                      {FINISH_ORDER.map((f) =>
                        c[f] ? (
                          <span
                            key={f}
                            className="flex items-center justify-center text-xs font-bold"
                            style={{
                              width: `${(c[f] / b.teams.length) * 100}%`,
                              background: FINISH_STYLE[f].bg,
                              color: FINISH_STYLE[f].text,
                              boxShadow: f === 'won-sb' ? `inset 0 0 0 2px ${FINISH_STYLE[f].border}` : undefined,
                            }}
                          >
                            {c[f]}
                          </span>
                        ) : null
                      )}
                    </div>
                    <div>
                      {b.teams.length}
                      <br />
                      <span className="text-xs text-gray-500">teams</span>
                    </div>
                  </div>
                );
              })}
              <OutcomeKey />
            </div>

            <div className="space-y-3 text-gray-700">
              <h3 className="flex items-center gap-2 text-2xl text-gray-900" style={FONT}>
                <NFLLogo abbr="BUF" size={28} />
                What it means for the Bills
              </h3>
              <p>
                The Bills rank{' '}
                {BILLS_NOW.dvoaRank === BILLS_NOW.srsRank
                  ? `${ordinal(BILLS_NOW.dvoaRank)} in both DVOA and SRS`
                  : `${ordinal(BILLS_NOW.dvoaRank)} in DVOA and ${ordinal(BILLS_NOW.srsRank)} in SRS`}
                , which puts them in the {billsTier} tier. {billsTier} 1 seeds reached the Super Bowl {reached(billsPeers)} times in{' '}
                {billsPeers.length} and won it {won(billsPeers)} times
                {won(billsPeers) ? `: the ${names(billsPeers.filter((t) => t.finish === 'won-sb'))}` : ''}.
              </p>
              <p>
                Titles leaned a little toward Elite teams: {eliteChamps.length} of the {champs.length} champions were Elite and{' '}
                {strongChamps.length} were Strong, and {none(won(middling))} of the {middling.length} Middling teams won it all. Luck
                didn&apos;t carry teams either. The {veryLucky.length} &quot;very lucky&quot; teams, who won 2.5 or more games than
                their scoring said they should, won {won(veryLucky) || 'no'} titles.
              </p>
              <p>
                Rest is a closer call than it first looked. Teams that rested their QB in every game after clinching reached the
                Super Bowl {reached(byUse.rest)} times in {byUse.rest.length}, but won it only {won(byUse.rest)} times, while teams
                that played him through won {won(byUse.play)} of {byUse.play.length}. With groups this small, it&apos;s a lean worth
                weighing, not proof either way.
              </p>
            </div>
          </div>
        </Section>

        <Section id="every-team">
          <H2>Every team, newest first</H2>
          <p className="mt-1 text-sm text-gray-600 sm:text-base">One card per 1 seed. A green border marks a Super Bowl winner.</p>

          <div className="my-5 grid grid-cols-1 gap-3 text-sm text-gray-700 md:grid-cols-6">
            {[
              {
                span: 'md:col-span-3',
                h: 'Team quality',
                p: "A blend of two league ranks: DVOA (FTN's play-by-play efficiency) counts two-thirds and SRS (Pro Football Reference's point margin adjusted for schedule) counts one-third, rounded to the nearest rank. Teams with no DVOA rank, mostly before 2000, use SRS alone. Elite is a blended 1st or 2nd, Strong is 3rd to 5th, Middling is 6th or lower.",
              },
              {
                span: 'md:col-span-3',
                h: 'Luck',
                p: 'Actual wins minus the wins their points scored and allowed predicted. Very lucky is +2.5 or more, Lucky +1.5 to +2.4, About right -0.9 to +1.4, Unlucky -1 or less. Close games is the record in games decided by 8 points or fewer.',
              },
              {
                span: 'md:col-span-2',
                h: `${BILLS_NOW.season} Bills now`,
                p: `DVOA ${BILLS_NOW.dvoa}, ${ordinal(BILLS_NOW.dvoaRank)}, and SRS ${BILLS_NOW.srs}, ${ordinal(BILLS_NOW.srsRank)}, so a blended ${ordinal(billsRank)}: ${billsTier}. ${BILLS_NOW.asOf}`,
              },
              {
                span: 'md:col-span-2',
                h: 'Games left',
                p: "Regular-season games still to play when the 1 seed was locked, including when it was locked by another team's loss.",
              },
              {
                span: 'md:col-span-2',
                h: 'QB use',
                p: 'How the starting QB was used in the games left after clinching. Played through is most of every game, Rested is half or less (or sitting out) in every game, and Mixed is some of each.',
              },
            ].map((b) => (
              <div key={b.h} className={`rounded-xl bg-gray-50 px-4 py-3 ${b.span}`}>
                <b className="mb-1 block text-xl leading-tight text-gray-900" style={FONT}>{b.h}</b>
                {b.p}
              </div>
            ))}
          </div>

          <TeamCards />
        </Section>

        <Section id="strength-luck">
          <H2>Team quality vs luck</H2>
          <p className="mt-1 text-sm text-gray-600 sm:text-base">
            Each dot is one team. Left to right shows luck: how many more games it won than its scoring predicted. The three bands
            show team quality. Champions are the dark green dots.
          </p>
          <QualityLuckChart />
          <OutcomeKey round />
          <div className="mt-5 grid grid-cols-1 gap-4 text-gray-700 md:grid-cols-3">
            <div className="border-t-[3px] pt-2" style={{ borderColor: '#0b8239' }}>
              <b className="block text-4xl leading-none" style={{ ...FONT, color: '#1a7f3c' }}>
                {eliteChamps.length} of {champs.length}
              </b>
              champions were Elite{eliteChamps.length ? `: ${names(eliteChamps)}` : ''}. The other {champs.length - eliteChamps.length}{' '}
              {strongChamps.length === champs.length - eliteChamps.length ? 'were Strong' : 'were Strong or Middling'}.
            </div>
            <div className="border-t-[3px] border-gray-800 pt-2">
              <b className="block text-4xl leading-none text-gray-900" style={FONT}>
                {won(middling)} of {middling.length}
              </b>
              Middling teams won it all, though {middling.filter((t) => t.finish === 'lost-sb').length} of the {middling.length} lost
              in the Super Bowl.
            </div>
            <div className="border-t-[3px] border-gray-800 pt-2">
              <b className="block text-4xl leading-none text-gray-900" style={FONT}>
                {won(veryLucky)} of {veryLucky.length}
              </b>
              very lucky teams won the title, though {veryLucky.filter((t) => t.finish === 'lost-sb').length} lost in the Super Bowl.
            </div>
          </div>
        </Section>

        <Section id="sources">
          <h2 className="text-2xl text-gray-900" style={FONT}>Sources and notes</h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-gray-600">
            <li>Records, scores, playoff results, SRS ranks, expected wins and close-game records: Pro Football Reference team season and game pages (pro-football-reference.com).</li>
            <li>Who started and how long starters played: Pro Football Reference box scores and play-by-play, with AP and ESPN game recaps.</li>
            <li>
              DVOA ranks: FTN&apos;s final 2023 and 2024 ratings, plus Football Outsiders figures quoted by ESPN and The Ringer for
              earlier seasons. Most DVOA ranks before 2000 are not on a public page, so those cards show SRS only. Cards mark a rank
              as unconfirmed when it could not be checked on a public page ({T.filter((t) => t.dvoaUnconfirmed).length} of the{' '}
              {T.filter((t) => t.dvoaRank != null).length} ranks shown). Team quality tiers lean on DVOA where a rank exists
              (two-thirds DVOA, one-third SRS), so an unconfirmed DVOA rank can move a team&apos;s tier. SRS is confirmed for every
              team.
            </li>
            <li>Clinch dates: Wikipedia season pages and news coverage, checked against the standings.</li>
            {T.some((t) => t.luckIsEstimate) && (
              <li>Expected wins for the {names(T.filter((t) => t.luckIsEstimate))} are estimates and are marked &quot;about&quot;.</li>
            )}
            {emptySeasons.length > 0 && (
              <li>No 1 seed in {emptyList} clinched before the final week, so those seasons have no team here.</li>
            )}
            <li>Some clinch dates come from working through that season&apos;s standings and tiebreakers rather than a news story from the day: the 1990 and 1992 49ers, 1998 Broncos and Vikings, 1997 Chiefs, and 2001 and 2004 Steelers.</li>
            <li>Days off count from the last regular-season game the starting QB played most of. The 1990 Bills&apos; 34 days reach back to Dec 9 because Jim Kelly was hurt on Dec 15, so their &quot;QB rested throughout&quot; reflects an injury, not rest.</li>
          </ul>
          <p className="mt-3 text-sm text-gray-600">
            Research and graphic compiled December 2026 from public data. Team logos show each franchise&apos;s current mark. Not
            affiliated with the NFL or any team.
          </p>
        </Section>
      </main>
      <SiteFooter />
    </div>
  );
}
