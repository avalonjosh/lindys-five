'use client';

import { useEffect, useRef, useState } from 'react';
import { ONE_SEED_TEAMS, type OneSeedTeam } from '@/lib/data/nflOneSeedsRest';
import { FINISH_STYLE, TIERS, dvoaText, ordinal, signed, tierOf } from '@/lib/utils/nflOneSeeds';

const X0 = -1.5;
const X1 = 5.2;
const PAD = 12;
const LANE = 24;
const SUB: Record<string, string> = {
  Elite: 'blended rank 1st or 2nd',
  Strong: 'blended rank 3rd to 5th',
  Middling: 'blended rank 6th or lower',
};

interface Dot {
  t: OneSeedTeam;
  x: number;
  lane: number;
  label: string;
}

export default function QualityLuckChart() {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const W = width || 700;
  const X = (v: number) => PAD + ((v - X0) / (X1 - X0)) * (W - PAD * 2);

  let y = 30;
  const bands = TIERS.map(({ name }) => {
    const lanes: number[] = [];
    const dots: Dot[] = ONE_SEED_TEAMS.filter((t) => tierOf(t) === name)
      .sort((a, b) => a.luck - b.luck)
      .map((t) => {
        const x = X(t.luck);
        const label = `${t.abbr} \u2019${String(t.year).slice(2)}`;
        let lane = lanes.findIndex((end) => end < x - 7);
        if (lane < 0) {
          lanes.push(0);
          lane = lanes.length - 1;
        }
        lanes[lane] = x + label.length * 7.2 + 16;
        return { t, x, lane, label };
      });
    const top = y;
    y += 30 + lanes.length * LANE + 8;
    return { name, top, dots };
  });
  const bottom = y;
  const H = bottom + 44;

  return (
    <div ref={box} className="mt-4">
      <svg
        width="100%"
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Chart of the ${ONE_SEED_TEAMS.length} teams by team quality tier and luck, with Super Bowl champions marked in dark green`}
        style={{ display: 'block', fontSize: 13 }}
      >
        <rect x={X(2.5)} y={0} width={X(X1) - X(2.5)} height={bottom} fill="#6b7280" opacity={0.1} />
        <text x={X(2.5) + 6} y={16} fill="#6b7280" fontWeight={700}>
          Very lucky zone
        </text>
        {bands.map((b) => (
          <g key={b.name}>
            <line x1={0} x2={W} y1={b.top} y2={b.top} stroke="#e4e4e2" />
            <text x={PAD} y={b.top + 22} fill="#22252a" fontSize={18} fontWeight={700}>
              {b.name}
            </text>
            {W >= 520 && (
              <text x={PAD + b.name.length * 10 + 14} y={b.top + 21} fill="#5c5c5c">
                {SUB[b.name]}
              </text>
            )}
            {b.dots.map(({ t, x, lane, label }) => {
              const cy = b.top + 38 + lane * LANE;
              const champ = t.finish === 'won-sb';
              const fs = FINISH_STYLE[t.finish];
              const dv = dvoaText(t);
              return (
                <g key={`${t.year}-${t.abbr}`}>
                  <title>
                    {`${t.year} ${t.name}: ${fs.label}, ${tierOf(t)} (${dv ? `DVOA ${dv}, ` : ''}${ordinal(t.srsRank)} SRS), ${signed(t.luck)} wins vs expected`}
                  </title>
                  {champ && <circle cx={x} cy={cy} r={13} fill="#0b8239" opacity={0.2} />}
                  <circle cx={x} cy={cy} r={champ ? 8 : 6} fill={fs.bg} stroke={champ ? fs.border : 'none'} strokeWidth={3} />
                  <text x={x + 11} y={cy + 4} fill={champ ? '#1a7f3c' : '#1c1c1c'} fontWeight={champ ? 700 : 400}>
                    {label}
                  </text>
                </g>
              );
            })}
          </g>
        ))}
        <line x1={0} x2={W} y1={bottom} y2={bottom} stroke="#e4e4e2" />
        <line x1={X(0)} x2={X(0)} y1={0} y2={bottom} stroke="#1c1c1c" strokeDasharray="4 4" opacity={0.6} />
        {[-1, 0, 1, 2, 3, 4, 5].map((v) => (
          <g key={v}>
            <line x1={X(v)} x2={X(v)} y1={bottom} y2={bottom + 5} stroke="#e4e4e2" />
            <text x={X(v)} y={bottom + 20} textAnchor="middle" fill="#5c5c5c">
              {signed(v)}
            </text>
          </g>
        ))}
        <text x={W / 2} y={bottom + 40} textAnchor="middle" fill="#5c5c5c">
          Wins above or below what scoring predicted
        </text>
      </svg>
    </div>
  );
}
