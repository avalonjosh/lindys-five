import { ImageResponse } from 'next/og';
import { readFile } from 'fs/promises';
import path from 'path';
import { FIRST_SEASON, ONE_SEED_TEAMS } from '@/lib/data/nflOneSeedsRest';
import { FINISH_STYLE } from '@/lib/utils/nflOneSeeds';

export const alt = 'Does resting starters pay off in the playoffs? Every NFL 1 seed that clinched early';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function Image() {
  const dir = path.join(process.cwd(), 'assets', 'fonts');
  const [bebas, inter] = await Promise.all([
    readFile(path.join(dir, 'BebasNeue-Regular.ttf')),
    readFile(path.join(dir, 'Inter-SemiBold.ttf')),
  ]);

  const T = ONE_SEED_TEAMS;
  const N = T.length;
  const count = (f: string) => T.filter((t) => t.finish === f).length;
  const pct = (c: number) => `${Math.round((c / N) * 100)}%`;
  const stats = [
    { big: String(N), text: `1 seeds clinched early since ${FIRST_SEASON}`, color: '#1c1c1c' },
    { big: pct(count('won-sb') + count('lost-sb')), text: 'reached the Super Bowl', color: '#1c1c1c' },
    { big: pct(count('won-sb')), text: 'won the Super Bowl', color: '#1a7f3c' },
    { big: pct(count('lost-first')), text: 'lost their first playoff game', color: '#1c1c1c' },
  ];

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: '#f5f5f4', padding: '48px 60px', fontFamily: 'Inter', color: '#1c1c1c' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontFamily: 'Bebas Neue', fontSize: 34, color: '#5c5c5c', letterSpacing: 1 }}>
          <span>{"Lindy's Five"}</span>
          <span>NFL 1 seeds</span>
        </div>
        <div style={{ display: 'flex', fontFamily: 'Bebas Neue', fontSize: 80, lineHeight: 1, marginTop: 18 }}>
          Does resting starters pay off in the playoffs?
        </div>
        <div style={{ display: 'flex', marginTop: 22, gap: 28 }}>
          {stats.map((s) => (
            <div key={s.text} style={{ display: 'flex', flexDirection: 'column', width: 249 }}>
              <span style={{ fontFamily: 'Bebas Neue', fontSize: 92, lineHeight: 1, color: s.color }}>{s.big}</span>
              <span style={{ fontSize: 21, color: '#5c5c5c', marginTop: 2 }}>{s.text}</span>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 'auto' }}>
          {T.map((t) => {
            const fs = FINISH_STYLE[t.finish];
            const champ = t.finish === 'won-sb';
            return (
              <div
                key={`${t.year}-${t.abbr}`}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 49, height: 49, borderRadius: 6, background: fs.bg, color: fs.text, border: champ ? `4px solid ${fs.border}` : `1px solid ${fs.bg}`, fontFamily: 'Bebas Neue', fontSize: 24 }}
              >
                {`'${String(t.year).slice(2)}`}
              </div>
            );
          })}
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: 'Bebas Neue', data: bebas, weight: 400, style: 'normal' },
        { name: 'Inter', data: inter, weight: 600, style: 'normal' },
      ],
    },
  );
}
