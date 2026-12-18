// Prints every NFL team's SRS (average point margin adjusted for schedule, the
// Pro Football Reference "Simple Rating System") from final scores on ESPN.
// Usage: npx tsx scripts/bills-srs.ts [season]   e.g. 2026
const season = Number(process.argv[2] ?? new Date().getFullYear());

type Game = { home: string; away: string; hs: number; as: number };

async function week(n: number): Promise<{ games: Game[]; pending: number }> {
  const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?seasontype=2&week=${n}&dates=${season}`);
  if (!res.ok) throw new Error(`ESPN week ${n}: ${res.status}`);
  const data = await res.json();
  const games: Game[] = [];
  let pending = 0;
  for (const e of data.events ?? []) {
    const c = e.competitions?.[0];
    if (!c?.status?.type?.completed) { pending++; continue; }
    const h = c.competitors.find((x: { homeAway: string }) => x.homeAway === 'home');
    const a = c.competitors.find((x: { homeAway: string }) => x.homeAway === 'away');
    games.push({ home: h.team.abbreviation, away: a.team.abbreviation, hs: Number(h.score), as: Number(a.score) });
  }
  return { games, pending };
}

async function main() {
  const all: Game[] = [];
  let lastFull = 0;
  for (let n = 1; n <= 18; n++) {
    const w = await week(n);
    all.push(...w.games);
    if (w.games.length && !w.pending) lastFull = n;
  }
  const teams = [...new Set(all.flatMap((g) => [g.home, g.away]))];
  const mov: Record<string, number> = {};
  const opps: Record<string, string[]> = {};
  const rec: Record<string, [number, number, number]> = {};
  for (const t of teams) { mov[t] = 0; opps[t] = []; rec[t] = [0, 0, 0]; }
  for (const g of all) {
    mov[g.home] += g.hs - g.as; mov[g.away] += g.as - g.hs;
    opps[g.home].push(g.away); opps[g.away].push(g.home);
    const i = g.hs > g.as ? 0 : g.hs < g.as ? 1 : 2;
    rec[g.home][i]++; rec[g.away][i === 2 ? 2 : 1 - i]++;
  }
  for (const t of teams) mov[t] /= opps[t].length;
  let srs: Record<string, number> = { ...mov };
  for (let k = 0; k < 2000; k++) {
    const next: Record<string, number> = {};
    for (const t of teams) next[t] = mov[t] + opps[t].reduce((s, o) => s + srs[o], 0) / opps[t].length;
    const mean = teams.reduce((s, t) => s + next[t], 0) / teams.length;
    for (const t of teams) next[t] -= mean;
    srs = next;
  }
  const ranked = teams.sort((a, b) => srs[b] - srs[a]);
  console.log(`Season ${season}, ${all.length} final games, last fully completed week: ${lastFull}`);
  ranked.forEach((t, i) => console.log(`${String(i + 1).padStart(2)} ${t.padEnd(4)} ${srs[t].toFixed(2).padStart(7)}  ${rec[t][0]}-${rec[t][1]}${rec[t][2] ? '-' + rec[t][2] : ''}`));
}

main().catch((e) => { console.error(e); process.exit(1); });
