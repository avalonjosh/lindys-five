import type { Metadata } from 'next';
import Link from 'next/link';
import SiteFooter from '@/components/SiteFooter';
import PerfectPath from '@/components/nfl/path/PerfectPath';
import { nflSeasonYear } from '@/lib/services/nflApi';
import { loadPerfectPath, PP_ALIVE_SIMS } from '@/lib/services/nflPerfectPath';
import { NFL_DVOA, NFL_DVOA_READ, NFL_DVOA_SEASON, NFL_DVOA_THROUGH } from '@/lib/data/nflDvoa';

export const revalidate = 300;

const BASE = 'https://www.lindysfive.com';
const URL = `${BASE}/perfect-path`;
const FONT = { fontFamily: 'Bebas Neue, sans-serif' };

const title = "Perfect Path: Build Your NFL Team's Road to the Super Bowl";
const description =
  'Pick who you want your team to face in each playoff round. See how likely that path is, which teams can still get there and which games to root for.';

export const metadata: Metadata = {
  title: 'Perfect Path',
  description,
  alternates: { canonical: URL },
  openGraph: { title, description, type: 'website', url: URL, siteName: "Lindy's Five" },
  twitter: { card: 'summary_large_image', title, description },
};

export default async function PerfectPathPage() {
  const season = nflSeasonYear();
  const data = await loadPerfectPath(season);
  const now = new Date();
  const asOf = `${now.toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric' })}, ${now.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' })} ET`;
  const live = data && data.games.length > 0 && data.alive.length > 0;
  const dvoaCurrent = NFL_DVOA_SEASON === season;

  return (
    <div className="min-h-screen bg-[#f4f4f1] text-[#1c1c1c]">
      <header className="border-b border-[#e2e3df] bg-[#f4f4f1]">
        <div className="mx-auto max-w-6xl px-4 py-3 text-center md:py-4">
          <Link href="/" className="inline-block align-middle">
            <p className="text-xl font-bold leading-none text-[#5c5c5c] transition-colors hover:text-[#1c1c1c] md:text-2xl" style={FONT}>
              Lindy&apos;s Five
            </p>
          </Link>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-4 pt-6 text-center md:pt-8">
        <h1 className="text-4xl leading-none text-[#1c1c1c] md:text-6xl" style={FONT}>
          Build your team&apos;s perfect path
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-base text-[#5c5c5c] md:text-lg">
          Pick who you want your team to face in each round. Only teams that can still get there show up, and every pick updates the odds.
        </p>
      </div>

      <main className="mx-auto max-w-6xl px-4 pb-10">
        {live ? (
          <PerfectPath data={data} dvoa={dvoaCurrent ? NFL_DVOA : {}} />
        ) : (
          <p className="mx-auto mt-8 max-w-xl rounded-2xl border border-[#e4e4e2] bg-white p-4 text-center text-[#5c5c5c]">
            {data
              ? 'The regular season is over, so the playoff field is set. Perfect Path comes back when next season is under way.'
              : "We couldn't load the standings just now. Try again in a few minutes."}
          </p>
        )}

        {live && (
          <section className="mt-4 rounded-2xl border border-[#e4e4e2] bg-white p-3 text-[13px] text-[#5c5c5c] sm:p-4">
            <h2 className="mb-2 text-2xl leading-none text-[#1c1c1c]" style={FONT}>
              How the numbers work
            </h2>
            <div className="space-y-2">
              <p>
                These are rough odds, as of {asOf}. For the team you pick, the page plays out the rest of the regular season and the playoffs 100,000
                times, starting from ESPN&apos;s standings and schedule ({data.finalGames} games played, {data.games.length} regular season games left).
              </p>
              <p>
                The team list leaves out teams {data.espnFlags ? 'that ESPN marks as eliminated and teams ' : ''}that never made the playoffs in{' '}
                {PP_ALIVE_SIMS.toLocaleString('en-US')} test seasons. A few teams in the list have very small odds, so their numbers rest on fewer
                simulated seasons.
              </p>
              <p>
                {data?.dvoaOdds
                  ? `Each game's odds come from team quality: FTN's Total DVOA through ${NFL_DVOA_THROUGH} (read ${NFL_DVOA_READ}), where 5 DVOA points count as about 1 point on the scoreboard, plus 1.5 points for home field.`
                  : `Each game's odds come from a simple team rating: points scored minus points allowed per game, shrunk a third of the way toward average, plus 1.5 points for home field. ${dvoaCurrent ? `The DVOA table (through ${NFL_DVOA_THROUGH}, read ${NFL_DVOA_READ}) is too old to set the odds right now, so it's only used for the DVOA button.` : "This season's DVOA isn't loaded yet, so the DVOA button falls back to point differential."}`}{' '}
                The fill buttons fill the bracket round by round. &quot;DVOA&quot; and &quot;Point Differential&quot; pick the weakest team by
                that measure with at least a 1% chance of being there, given the earlier picks. &quot;Most Likely&quot; picks the most likely
                opponent each round. Press a selected button again to clear its picks. A seed branch is only offered when the team has at least a
                1% chance of it.
              </p>
              <p>
                Tiebreakers are approximate: win percentage, then division record (for division titles), then conference record, then a coin flip
                weighted slightly toward the better team. Head to head and strength of victory aren&apos;t modeled, so treat close races as
                estimates. These odds use a different rating than the{' '}
                <Link href="/nfl/playoff-odds" className="font-semibold underline" style={{ color: '#1a7f3c' }}>
                  NFL playoff odds
                </Link>{' '}
                page, so the two can differ a little.
              </p>
              <p>
                The seed under each team is the seed it holds in the simulated seasons that match all your picks, so it follows NFL reseeding: the 1
                seed always plays the lowest seed left after wild card weekend.
              </p>
              <p>
                Path odds include your team winning every game, Super Bowl included. Round percentages are the chance of that matchup if your team
                gets there with your other picks.
              </p>
            </div>
          </section>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
