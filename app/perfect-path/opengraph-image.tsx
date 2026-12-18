import { ImageResponse } from 'next/og';
import { readFile } from 'fs/promises';
import path from 'path';

export const alt = "Perfect Path: build your NFL team's road to the Super Bowl";
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const ROUNDS = ['Wild Card', 'Divisional', 'Conference Championship', 'Super Bowl'];

export default async function Image() {
  const dir = path.join(process.cwd(), 'assets', 'fonts');
  const [bebas, inter] = await Promise.all([
    readFile(path.join(dir, 'BebasNeue-Regular.ttf')),
    readFile(path.join(dir, 'Inter-SemiBold.ttf')),
  ]);

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: '#f4f4f1', padding: '48px 60px', fontFamily: 'Inter', color: '#1c1c1c' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontFamily: 'Bebas Neue', fontSize: 34, color: '#5c5c5c', letterSpacing: 1 }}>
          <span>{"Lindy's Five"}</span>
          <span>NFL playoffs</span>
        </div>
        <div style={{ display: 'flex', fontFamily: 'Bebas Neue', fontSize: 96, lineHeight: 1, marginTop: 36 }}>
          {"Build your team's perfect path"}
        </div>
        <div style={{ display: 'flex', fontSize: 30, color: '#5c5c5c', marginTop: 16 }}>
          Pick the opponent you want in every round and see the odds.
        </div>
        <div style={{ display: 'flex', gap: 16, marginTop: 'auto' }}>
          {ROUNDS.map((r, i) => {
            const last = i === ROUNDS.length - 1;
            return (
              <div
                key={r}
                style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: 258, height: 190, padding: '18px 20px', borderRadius: 18, background: last ? '#eaf6ee' : '#ffffff', border: last ? '3px solid #1a7f3c' : '2px solid #e2e3df' }}
              >
                <span style={{ fontSize: 22, color: last ? '#1a7f3c' : '#5c5c5c' }}>{`Round ${i + 1}`}</span>
                <span style={{ fontFamily: 'Bebas Neue', fontSize: 46, lineHeight: 1, color: last ? '#1a7f3c' : '#1c1c1c' }}>{r}</span>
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
