import type { Metadata } from 'next';
import Link from 'next/link';
import SiteFooter from '@/components/SiteFooter';
import { parsePPShare, ppShareOdds, ppShareRounds, ppShareTitle } from '@/lib/utils/perfectPathShare';

type Params = Record<string, string | string[] | undefined>;
type Props = { searchParams: Promise<Params> };

const BASE = 'https://www.lindysfive.com';
const FONT = { fontFamily: 'Bebas Neue, sans-serif' };

function query(params: Params) {
  const q = new URLSearchParams();
  for (const k of ['f', 'b', 'p', 'o', 'r']) if (typeof params[k] === 'string') q.set(k, params[k] as string);
  return q.toString();
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const params = await searchParams;
  const share = parsePPShare(params);
  const robots = { index: false, follow: true };
  if (!share) return { title: 'Perfect Path', robots };
  const title = ppShareTitle(share);
  const description = `Build your own team's road to the Super Bowl on Lindy's Five: pick the opponent you want in every round and see the odds.`;
  const image = { url: `${BASE}/perfect-path/card?${query(params)}`, width: 1200, height: 630, alt: title };
  return {
    title,
    description,
    robots,
    openGraph: { title, description, type: 'website', url: `${BASE}/perfect-path`, siteName: "Lindy's Five", images: [image] },
    twitter: { card: 'summary_large_image', title, description, images: [image.url] },
  };
}

export default async function PerfectPathSharePage({ searchParams }: Props) {
  const params = await searchParams;
  const share = parsePPShare(params);
  const rounds = share ? ppShareRounds(share) : [];
  const odds = share ? ppShareOdds(share) : null;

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
      <main className="mx-auto max-w-2xl px-4 pb-10 pt-6 text-center md:pt-8">
        {share && odds ? (
          <>
            <h1 className="text-4xl leading-none md:text-5xl" style={FONT}>
              A {share.team.name} perfect path
            </h1>
            <p className="mt-3 text-base text-[#5c5c5c]">
              {share.oneSeed ? '1 seed and a bye week' : 'Wild card weekend'}
              {rounds.map((r) => `, ${r.round}: ${r.opp ? r.opp.name : 'anyone'}`).join('')}. Odds of the {share.team.name} winning it all this way:{' '}
              {odds.odds}.
            </p>
            <img
              src={`/perfect-path/card?${query(params)}`}
              alt={ppShareTitle(share)}
              width={1200}
              height={630}
              className="mt-5 h-auto w-full rounded-2xl border border-[#e4e4e2]"
            />
          </>
        ) : (
          <h1 className="text-4xl leading-none md:text-5xl" style={FONT}>
            Perfect Path
          </h1>
        )}
        <Link
          href="/perfect-path"
          className="mt-6 inline-flex min-h-11 items-center rounded-full bg-[#1a7f3c] px-6 text-base font-semibold text-white"
        >
          Build your own path
        </Link>
      </main>
      <SiteFooter />
    </div>
  );
}
