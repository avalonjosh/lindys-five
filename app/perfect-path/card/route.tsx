import { ImageResponse } from 'next/og';
import { readFile } from 'fs/promises';
import path from 'path';
import { parsePPShare, ppShareOdds, ppShareRounds } from '@/lib/utils/perfectPathShare';

const SIZE = { width: 1200, height: 630 };

function rgb(hex: string) {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}
/** The color mixed n% into white, since the image renderer has no color-mix. */
function tint(hex: string, n: number) {
  const [r, g, b] = rgb(hex).map((c) => Math.round(c * (n / 100) + 255 * (1 - n / 100)));
  return `rgb(${r},${g},${b})`;
}
function lum(hex: string) {
  const [r, g, b] = rgb(hex).map((c) => c / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The picture of one shared path: used as the share link's preview and sent by the Share button. */
export async function GET(request: Request) {
  const share = parsePPShare(new URL(request.url).searchParams);
  if (!share) return new Response('Unknown team', { status: 400 });

  const dir = path.join(process.cwd(), 'assets', 'fonts');
  const [bebas, inter] = await Promise.all([
    readFile(path.join(dir, 'BebasNeue-Regular.ttf')),
    readFile(path.join(dir, 'Inter-SemiBold.ttf')),
  ]);

  const { team } = share;
  const tc = team.colors.primary;
  const ta = lum(team.colors.secondary) > 0.9 ? tc : team.colors.secondary;
  const onTc = lum(tc) > 0.6 ? '#111111' : '#ffffff';
  const rounds = ppShareRounds(share);
  const { odds, label } = ppShareOdds(share);

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          padding: '44px 56px',
          fontFamily: 'Inter',
          color: '#1c1c1c',
          backgroundImage: `linear-gradient(135deg, ${tint(tc, 14)}, ${tint(ta, 11)})`,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 26 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 124, height: 124, borderRadius: 62, background: '#ffffff', border: `5px solid ${ta}` }}>
            <img src={team.logo} width={88} height={88} style={{ objectFit: 'contain' }} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontFamily: 'Bebas Neue', fontSize: 78, lineHeight: 1 }}>{`My ${team.name} perfect path`}</span>
            <span style={{ fontSize: 26, color: '#5c5c5c', marginTop: 4 }}>{share.oneSeed ? '1 seed, bye week' : 'Wild card weekend'}</span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 14, marginTop: 34 }}>
          {rounds.map((r) => (
            <div
              key={r.round}
              style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1, height: 228, padding: '16px 10px', borderRadius: 18, background: '#ffffff', border: `2px solid ${tint(tc, 22)}` }}
            >
              <span style={{ fontSize: 22, color: '#5c5c5c' }}>{r.round}</span>
              {r.opp ? (
                <img src={r.opp.logo} width={96} height={96} style={{ objectFit: 'contain', marginTop: 12 }} />
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 96, height: 96, borderRadius: 48, marginTop: 12, background: '#f0f0ee', color: '#5c5c5c', fontFamily: 'Bebas Neue', fontSize: 60 }}>
                  ?
                </div>
              )}
              <span style={{ fontFamily: 'Bebas Neue', fontSize: 40, lineHeight: 1, marginTop: 12 }}>{r.opp ? r.opp.name : 'Anyone'}</span>
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 'auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
            <div style={{ display: 'flex', fontFamily: 'Bebas Neue', fontSize: odds.length > 12 ? 54 : 76, lineHeight: 1, padding: '14px 30px 8px', borderRadius: 60, background: tc, color: onTc, borderBottom: `6px solid ${ta}` }}>
              {odds}
            </div>
            <span style={{ fontSize: 26, color: '#5c5c5c', maxWidth: 380 }}>{label ? `${label}. ${team.name} win it all this way.` : ''}</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
            <span style={{ fontFamily: 'Bebas Neue', fontSize: 38, lineHeight: 1, color: '#5c5c5c' }}>{"Lindy's Five"}</span>
            <span style={{ fontSize: 22, color: '#5c5c5c' }}>lindysfive.com/perfect-path</span>
          </div>
        </div>
      </div>
    ),
    {
      ...SIZE,
      fonts: [
        { name: 'Bebas Neue', data: bebas, weight: 400, style: 'normal' },
        { name: 'Inter', data: inter, weight: 600, style: 'normal' },
      ],
      headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=86400' },
    },
  );
}
