/**
 * NFL 1 seeds that clinched the top seed with a game or more to spare, 1990 on.
 * This is the only file to edit when the research is corrected: every count,
 * percentage, card and chart on /1-seeds is computed from it.
 */

/** How the starting QB was used in one game after clinching. */
export type QBGameUse = 'sat' | 'half' | 'most';

export type Finish = 'won-sb' | 'lost-sb' | 'lost-conf' | 'lost-first';

export interface OneSeedTeam {
  year: number;
  name: string;
  /** Abbreviation as it was that season (STL, WAS, ...). Also picks the logo. */
  abbr: string;
  record: string;
  /** Regular-season games left when the 1 seed was locked. */
  gamesLeft: number;
  /** One entry per game left, in order. */
  gamesAfterClinch: { qb: QBGameUse; note: string }[];
  /** Divisional, conference title, Super Bowl, as far as the team got. */
  playoffRun: { result: 'W' | 'L'; opp: string; score: string }[];
  finish: Finish;
  /** League rank by SRS (Pro Football Reference). */
  srsRank: number;
  /** League rank by DVOA, or null when no rank is available. */
  dvoaRank: number | null;
  /** True when the DVOA rank was not confirmed on a public page. */
  dvoaUnconfirmed?: boolean;
  /** Actual wins minus expected wins from points scored and allowed. */
  luck: number;
  /** True when expected wins are an estimate (shown as "about"). */
  luckIsEstimate?: boolean;
  /** Record in games decided by 8 points or fewer. */
  closeGames: string;
  /** From the last game the starting QB played most of to the first playoff game. */
  /** Days from the team's game in the week it clinched the 1 seed to its first playoff game. */
  clinchToPlayoff: { days: number; from: string };
  /** Days from the last game the starting QB played most of to the first playoff game. */
  daysOff: { days: number; from: string; to: string };
}

/** First and last seasons the research covers (used for the "no team" list). */
export const FIRST_SEASON = 1990;
export const LAST_SEASON = 2025;

/** The current Bills, for the "what it means" comparison. */
export const BILLS_NOW = {
  season: 2026,
  dvoa: '21.7%',
  dvoaRank: 3,
  srs: '8.6',
  srsRank: 3,
  asOfDate: 'Dec 18, 2026',
  asOf: 'Through Week 14, before the Bears game.',
};

/** Newest first. */
/** Other playoff teams, 1990 to 2025, for the comparison table. Seeds and results from each
 *  season's Wikipedia playoff page (1990 to 2001) and nflverse standings (2002 to 2025). */
export interface ComparisonGroup {
  label: string;
  sub?: string;
  teams: number;
  lostFirst: number;
  reachedSB: number;
  wonSB: number;
}

export const COMPARISON_GROUPS: ComparisonGroup[] = [
  { label: 'Other 1 seeds', sub: 'Clinched in the final week', teams: 34, lostFirst: 8, reachedSB: 20, wonSB: 9 },
  { label: 'All 1 seeds', teams: 72, lostFirst: 19, reachedSB: 37, wonSB: 16 },
  { label: '2 seeds with a bye', sub: '1990 to 2019', teams: 60, lostFirst: 15, reachedSB: 17, wonSB: 8 },
  { label: '2 seeds without a bye', sub: '2020 to 2025', teams: 12, lostFirst: 1, reachedSB: 2, wonSB: 1 },
  { label: 'Seeds 3 to 7', teams: 300, lostFirst: 155, reachedSB: 16, wonSB: 11 },
  { label: 'Every non-1 seed', teams: 372, lostFirst: 171, reachedSB: 35, wonSB: 20 },
];

export const ONE_SEED_TEAMS: OneSeedTeam[] = [
  {
    year: 2024,
    name: 'Chiefs',
    abbr: 'KC',
    record: '15-2',
    gamesLeft: 1,
    gamesAfterClinch: [
      { qb: 'sat', note: 'Lost 0-38 at DEN. Wentz started; Kelce and Chris Jones sat.' },
    ],
    playoffRun: [
      { result: 'W', opp: 'HOU', score: '23-14' },
      { result: 'W', opp: 'BUF', score: '32-29' },
      { result: 'L', opp: 'PHI', score: '22-40' },
    ],
    finish: 'lost-sb',
    srsRank: 10,
    dvoaRank: 8,
    luck: 4.8,
    closeGames: '11-0',
    clinchToPlayoff: { days: 24, from: 'Dec 25' },
    daysOff: { days: 24, from: 'Dec 25', to: 'Jan 18' },
  },
  {
    year: 2023,
    name: '49ers',
    abbr: 'SF',
    record: '12-5',
    gamesLeft: 1,
    gamesAfterClinch: [
      { qb: 'sat', note: 'Lost 20-21 vs LAR. Darnold started; McCaffrey sat.' },
    ],
    playoffRun: [
      { result: 'W', opp: 'GB', score: '24-21' },
      { result: 'W', opp: 'DET', score: '34-31' },
      { result: 'L', opp: 'KC', score: '22-25 OT' },
    ],
    finish: 'lost-sb',
    srsRank: 2,
    dvoaRank: 2,
    luck: -1,
    closeGames: '1-3',
    clinchToPlayoff: { days: 20, from: 'Dec 31' },
    daysOff: { days: 20, from: 'Dec 31', to: 'Jan 20' },
  },
  {
    year: 2023,
    name: 'Ravens',
    abbr: 'BAL',
    record: '13-4',
    gamesLeft: 1,
    gamesAfterClinch: [
      { qb: 'sat', note: 'Lost 10-17 vs PIT. Huntley started.' },
    ],
    playoffRun: [
      { result: 'W', opp: 'HOU', score: '34-10' },
      { result: 'L', opp: 'KC', score: '10-17' },
    ],
    finish: 'lost-conf',
    srsRank: 1,
    dvoaRank: 1,
    luck: -0.3,
    closeGames: '4-4',
    clinchToPlayoff: { days: 20, from: 'Dec 31' },
    daysOff: { days: 20, from: 'Dec 31', to: 'Jan 20' },
  },
  {
    year: 2021,
    name: 'Packers',
    abbr: 'GB',
    record: '13-4',
    gamesLeft: 1,
    gamesAfterClinch: [
      { qb: 'half', note: 'Lost 30-37 at DET. Rodgers played the first half.' },
    ],
    playoffRun: [
      { result: 'L', opp: 'SF', score: '10-13' },
    ],
    finish: 'lost-first',
    srsRank: 8,
    dvoaRank: 9,
    luck: 2.6,
    closeGames: '6-3',
    clinchToPlayoff: { days: 20, from: 'Jan 2' },
    daysOff: { days: 20, from: 'Jan 2', to: 'Jan 22' },
  },
  {
    year: 2020,
    name: 'Chiefs',
    abbr: 'KC',
    record: '14-2',
    gamesLeft: 1,
    gamesAfterClinch: [
      { qb: 'sat', note: 'Lost 21-38 vs LAC. Henne started; most starters sat.' },
    ],
    playoffRun: [
      { result: 'W', opp: 'CLE', score: '22-17' },
      { result: 'W', opp: 'BUF', score: '38-24' },
      { result: 'L', opp: 'TB', score: '9-31' },
    ],
    finish: 'lost-sb',
    srsRank: 6,
    dvoaRank: 6,
    luck: 3.5,
    closeGames: '8-1',
    clinchToPlayoff: { days: 21, from: 'Dec 27' },
    daysOff: { days: 21, from: 'Dec 27', to: 'Jan 17' },
  },
  {
    year: 2019,
    name: 'Ravens',
    abbr: 'BAL',
    record: '14-2',
    gamesLeft: 1,
    gamesAfterClinch: [
      { qb: 'sat', note: 'Won 28-10 vs PIT. Griffin started.' },
    ],
    playoffRun: [
      { result: 'L', opp: 'TEN', score: '12-28' },
    ],
    finish: 'lost-first',
    srsRank: 1,
    dvoaRank: 1,
    luck: 0.9,
    closeGames: '5-1',
    clinchToPlayoff: { days: 20, from: 'Dec 22' },
    daysOff: { days: 20, from: 'Dec 22', to: 'Jan 11' },
  },
  {
    year: 2018,
    name: 'Saints',
    abbr: 'NO',
    record: '13-3',
    gamesLeft: 1,
    gamesAfterClinch: [
      { qb: 'sat', note: 'Lost 14-33 vs CAR. Bridgewater started; Brees and Kamara sat.' },
    ],
    playoffRun: [
      { result: 'W', opp: 'PHI', score: '20-14' },
      { result: 'L', opp: 'LAR', score: '23-26 OT' },
    ],
    finish: 'lost-conf',
    srsRank: 1,
    dvoaRank: 2,
    luck: 1.8,
    closeGames: '5-2',
    clinchToPlayoff: { days: 21, from: 'Dec 23' },
    daysOff: { days: 21, from: 'Dec 23', to: 'Jan 13' },
  },
  {
    year: 2017,
    name: 'Eagles',
    abbr: 'PHI',
    record: '13-3',
    gamesLeft: 1,
    gamesAfterClinch: [
      { qb: 'half', note: 'Lost 0-6 vs DAL. Foles played the first quarter; several starters rested.' },
    ],
    playoffRun: [
      { result: 'W', opp: 'ATL', score: '15-10' },
      { result: 'W', opp: 'MIN', score: '38-7' },
      { result: 'W', opp: 'NE', score: '41-33' },
    ],
    finish: 'won-sb',
    srsRank: 1,
    dvoaRank: 5,
    luck: 1.2,
    closeGames: '5-2',
    clinchToPlayoff: { days: 19, from: 'Dec 25' },
    daysOff: { days: 19, from: 'Dec 25', to: 'Jan 13' },
  },
  {
    year: 2016,
    name: 'Cowboys',
    abbr: 'DAL',
    record: '13-3',
    gamesLeft: 2,
    gamesAfterClinch: [
      { qb: 'most', note: 'Won 42-21 vs DET with starters.' },
      { qb: 'half', note: 'Lost 13-27 at PHI. Prescott threw 8 passes; Elliott sat.' },
    ],
    playoffRun: [
      { result: 'L', opp: 'GB', score: '31-34' },
    ],
    finish: 'lost-first',
    srsRank: 3,
    dvoaRank: 2,
    luck: 2.1,
    closeGames: '7-2',
    clinchToPlayoff: { days: 28, from: 'Dec 18' },
    daysOff: { days: 20, from: 'Dec 26', to: 'Jan 15' },
  },
  {
    year: 2014,
    name: 'Patriots',
    abbr: 'NE',
    record: '12-4',
    gamesLeft: 1,
    gamesAfterClinch: [
      { qb: 'half', note: 'Lost 9-17 vs BUF. Brady played the first half; Gronkowski and Edelman sat.' },
    ],
    playoffRun: [
      { result: 'W', opp: 'BAL', score: '35-31' },
      { result: 'W', opp: 'IND', score: '45-7' },
      { result: 'W', opp: 'SEA', score: '28-24' },
    ],
    finish: 'won-sb',
    srsRank: 1,
    dvoaRank: 5,
    luck: 0.5,
    closeGames: '3-2',
    clinchToPlayoff: { days: 20, from: 'Dec 21' },
    daysOff: { days: 20, from: 'Dec 21', to: 'Jan 10' },
  },
  {
    year: 2012,
    name: 'Falcons',
    abbr: 'ATL',
    record: '13-3',
    gamesLeft: 1,
    gamesAfterClinch: [
      { qb: 'most', note: 'Lost 17-22 vs TB. Ryan threw all 44 passes.' },
    ],
    playoffRun: [
      { result: 'W', opp: 'SEA', score: '30-28' },
      { result: 'L', opp: 'SF', score: '24-28' },
    ],
    finish: 'lost-conf',
    srsRank: 7,
    dvoaRank: 7,
    luck: 2,
    closeGames: '7-2',
    clinchToPlayoff: { days: 22, from: 'Dec 22' },
    daysOff: { days: 14, from: 'Dec 30', to: 'Jan 13' },
  },
  {
    year: 2011,
    name: 'Packers',
    abbr: 'GB',
    record: '15-1',
    gamesLeft: 1,
    gamesAfterClinch: [
      { qb: 'sat', note: 'Won 45-41 vs DET. Flynn started: 480 yards, 6 TDs.' },
    ],
    playoffRun: [
      { result: 'L', opp: 'NYG', score: '20-37' },
    ],
    finish: 'lost-first',
    srsRank: 2,
    dvoaRank: 2,
    luck: 3.1,
    closeGames: '6-1',
    clinchToPlayoff: { days: 21, from: 'Dec 25' },
    daysOff: { days: 21, from: 'Dec 25', to: 'Jan 15' },
  },
  {
    year: 2010,
    name: 'Patriots',
    abbr: 'NE',
    record: '14-2',
    gamesLeft: 1,
    gamesAfterClinch: [
      { qb: 'most', note: 'Won 38-7 vs MIA. Brady left in the 3rd quarter, up 31-0.' },
    ],
    playoffRun: [
      { result: 'L', opp: 'NYJ', score: '21-28' },
    ],
    finish: 'lost-first',
    srsRank: 1,
    dvoaRank: 1,
    luck: 1.7,
    closeGames: '5-0',
    clinchToPlayoff: { days: 21, from: 'Dec 26' },
    daysOff: { days: 14, from: 'Jan 2', to: 'Jan 16' },
  },
  {
    year: 2009,
    name: 'Saints',
    abbr: 'NO',
    record: '13-3',
    gamesLeft: 1,
    gamesAfterClinch: [
      { qb: 'sat', note: 'Lost 10-23 at CAR. Brunell started.' },
    ],
    playoffRun: [
      { result: 'W', opp: 'ARI', score: '45-14' },
      { result: 'W', opp: 'MIN', score: '31-28 OT' },
      { result: 'W', opp: 'IND', score: '31-17' },
    ],
    finish: 'won-sb',
    srsRank: 2,
    dvoaRank: 6,
    luck: 1.4,
    closeGames: '4-2',
    clinchToPlayoff: { days: 20, from: 'Dec 27' },
    daysOff: { days: 20, from: 'Dec 27', to: 'Jan 16' },
  },
  {
    year: 2009,
    name: 'Colts',
    abbr: 'IND',
    record: '14-2',
    gamesLeft: 3,
    gamesAfterClinch: [
      { qb: 'most', note: 'Won 35-31 at JAX with starters.' },
      { qb: 'most', note: 'Lost 15-29 vs NYJ. Manning pulled in the 3rd quarter; the 14-0 start ended.' },
      { qb: 'half', note: 'Lost 7-30 at BUF. Manning played 3 series.' },
    ],
    playoffRun: [
      { result: 'W', opp: 'BAL', score: '20-3' },
      { result: 'W', opp: 'NYJ', score: '30-17' },
      { result: 'L', opp: 'NO', score: '17-31' },
    ],
    finish: 'lost-sb',
    srsRank: 10,
    dvoaRank: 8,
    luck: 3.2,
    closeGames: '8-0',
    clinchToPlayoff: { days: 34, from: 'Dec 13' },
    daysOff: { days: 20, from: 'Dec 27', to: 'Jan 16' },
  },
  {
    year: 2008,
    name: 'Giants',
    abbr: 'NYG',
    record: '12-4',
    gamesLeft: 1,
    gamesAfterClinch: [
      { qb: 'half', note: 'Lost 19-20 at MIN. Eli Manning played the first half, Carr the second.' },
    ],
    playoffRun: [
      { result: 'L', opp: 'PHI', score: '11-23' },
    ],
    finish: 'lost-first',
    srsRank: 4,
    dvoaRank: 2,
    luck: 0.7,
    closeGames: '5-2',
    clinchToPlayoff: { days: 21, from: 'Dec 21' },
    daysOff: { days: 21, from: 'Dec 21', to: 'Jan 11' },
  },
  {
    year: 2008,
    name: 'Titans',
    abbr: 'TEN',
    record: '13-3',
    gamesLeft: 1,
    gamesAfterClinch: [
      { qb: 'half', note: 'Lost 0-23 at IND. Collins played 3 plays; 8 starters were inactive.' },
    ],
    playoffRun: [
      { result: 'L', opp: 'BAL', score: '10-13' },
    ],
    finish: 'lost-first',
    srsRank: 3,
    dvoaRank: 5,
    luck: 0.9,
    closeGames: '4-1',
    clinchToPlayoff: { days: 20, from: 'Dec 21' },
    daysOff: { days: 20, from: 'Dec 21', to: 'Jan 10' },
  },
  {
    year: 2007,
    name: 'Patriots',
    abbr: 'NE',
    record: '16-0',
    gamesLeft: 2,
    gamesAfterClinch: [
      { qb: 'most', note: 'Won 28-7 vs MIA with starters.' },
      { qb: 'most', note: 'Won 38-35 at NYG with starters, finishing 16-0.' },
    ],
    playoffRun: [
      { result: 'W', opp: 'JAX', score: '31-20' },
      { result: 'W', opp: 'SD', score: '21-12' },
      { result: 'L', opp: 'NYG', score: '14-17' },
    ],
    finish: 'lost-sb',
    srsRank: 1,
    dvoaRank: 1,
    luck: 2.2,
    closeGames: '4-0',
    clinchToPlayoff: { days: 27, from: 'Dec 16' },
    daysOff: { days: 14, from: 'Dec 29', to: 'Jan 12' },
  },
  {
    year: 2007,
    name: 'Cowboys',
    abbr: 'DAL',
    record: '13-3',
    gamesLeft: 1,
    gamesAfterClinch: [
      { qb: 'most', note: 'Lost 6-27 at WAS. Romo played into the 3rd quarter.' },
    ],
    playoffRun: [
      { result: 'L', opp: 'NYG', score: '17-21' },
    ],
    finish: 'lost-first',
    srsRank: 3,
    dvoaRank: 4,
    luck: 2,
    closeGames: '4-1',
    clinchToPlayoff: { days: 22, from: 'Dec 22' },
    daysOff: { days: 14, from: 'Dec 30', to: 'Jan 13' },
  },
  {
    year: 2006,
    name: 'Bears',
    abbr: 'CHI',
    record: '13-3',
    gamesLeft: 2,
    gamesAfterClinch: [
      { qb: 'most', note: 'Won 26-21 at DET. Grossman played 3 quarters, Griese the 4th.' },
      { qb: 'half', note: 'Lost 7-26 vs GB. Grossman played the first half.' },
    ],
    playoffRun: [
      { result: 'W', opp: 'SEA', score: '27-24 OT' },
      { result: 'W', opp: 'NO', score: '39-14' },
      { result: 'L', opp: 'IND', score: '17-29' },
    ],
    finish: 'lost-sb',
    srsRank: 4,
    dvoaRank: 5,
    luck: 0.6,
    closeGames: '4-1',
    clinchToPlayoff: { days: 28, from: 'Dec 17' },
    daysOff: { days: 21, from: 'Dec 24', to: 'Jan 14' },
  },
  {
    year: 2005,
    name: 'Seahawks',
    abbr: 'SEA',
    record: '13-3',
    gamesLeft: 1,
    gamesAfterClinch: [
      { qb: 'half', note: 'Lost 17-23 at GB. Starters played the first half.' },
    ],
    playoffRun: [
      { result: 'W', opp: 'WAS', score: '20-10' },
      { result: 'W', opp: 'CAR', score: '34-14' },
      { result: 'L', opp: 'PIT', score: '10-21' },
    ],
    finish: 'lost-sb',
    srsRank: 4,
    dvoaRank: 3,
    luck: 0.7,
    closeGames: '6-2',
    clinchToPlayoff: { days: 21, from: 'Dec 24' },
    daysOff: { days: 21, from: 'Dec 24', to: 'Jan 14' },
  },
  {
    year: 2005,
    name: 'Colts',
    abbr: 'IND',
    record: '14-2',
    gamesLeft: 3,
    gamesAfterClinch: [
      { qb: 'most', note: 'Lost 17-26 vs SD with starters.' },
      { qb: 'half', note: 'Lost 13-28 at SEA. Manning played about a quarter.' },
      { qb: 'half', note: 'Won 17-13 vs ARI. Manning threw 2 passes.' },
    ],
    playoffRun: [
      { result: 'L', opp: 'PIT', score: '18-21' },
    ],
    finish: 'lost-first',
    srsRank: 1,
    dvoaRank: 1,
    luck: 1.3,
    closeGames: '5-0',
    clinchToPlayoff: { days: 35, from: 'Dec 11' },
    daysOff: { days: 28, from: 'Dec 18', to: 'Jan 15' },
  },
  {
    year: 2004,
    name: 'Steelers',
    abbr: 'PIT',
    record: '15-1',
    gamesLeft: 1,
    gamesAfterClinch: [
      { qb: 'sat', note: 'Won 29-24 at BUF. Roethlisberger and Bettis sat.' },
    ],
    playoffRun: [
      { result: 'W', opp: 'NYJ', score: '20-17 OT' },
      { result: 'L', opp: 'NE', score: '27-41' },
    ],
    finish: 'lost-conf',
    srsRank: 4,
    dvoaRank: 1,
    luck: 3.5,
    closeGames: '6-0',
    clinchToPlayoff: { days: 20, from: 'Dec 26' },
    daysOff: { days: 20, from: 'Dec 26', to: 'Jan 15' },
  },
  {
    year: 2004,
    name: 'Eagles',
    abbr: 'PHI',
    record: '13-3',
    gamesLeft: 2,
    gamesAfterClinch: [
      { qb: 'half', note: 'Lost 7-20 at STL. Starters played one series.' },
      { qb: 'sat', note: 'Lost 10-38 vs CIN. McNabb sat.' },
    ],
    playoffRun: [
      { result: 'W', opp: 'MIN', score: '27-14' },
      { result: 'W', opp: 'ATL', score: '27-10' },
      { result: 'L', opp: 'NE', score: '21-24' },
    ],
    finish: 'lost-sb',
    srsRank: 9,
    dvoaRank: 6,
    luck: 1.5,
    closeGames: '4-0',
    clinchToPlayoff: { days: 28, from: 'Dec 19' },
    daysOff: { days: 28, from: 'Dec 19', to: 'Jan 16' },
  },
  {
    year: 2001,
    name: 'Steelers',
    abbr: 'PIT',
    record: '13-3',
    gamesLeft: 1,
    gamesAfterClinch: [
      { qb: 'half', note: 'Won 28-7 vs CLE. Stewart played the first half and Maddox the second; Bettis was out hurt.' },
    ],
    playoffRun: [
      { result: 'W', opp: 'BAL', score: '27-10' },
      { result: 'L', opp: 'NE', score: '17-24' },
    ],
    finish: 'lost-conf',
    srsRank: 4,
    dvoaRank: 7,
    luck: 0.7,
    closeGames: '5-2',
    clinchToPlayoff: { days: 21, from: 'Dec 30' },
    daysOff: { days: 21, from: 'Dec 30', to: 'Jan 20' },
  },
  {
    year: 1999,
    name: 'Rams',
    abbr: 'STL',
    record: '13-3',
    gamesLeft: 2,
    gamesAfterClinch: [
      { qb: 'most', note: 'Won 34-12 vs CHI. Warner played about 2.5 quarters; Faulk played one series after halftime.' },
      { qb: 'most', note: 'Lost 31-38 at PHI. Warner left midway through the 3rd quarter after a TD pass; Faulk had no touches after an early 2nd-quarter TD.' },
    ],
    playoffRun: [
      { result: 'W', opp: 'MIN', score: '49-37' },
      { result: 'W', opp: 'TB', score: '11-6' },
      { result: 'W', opp: 'TEN', score: '23-16' },
    ],
    finish: 'won-sb',
    srsRank: 1,
    dvoaRank: 1,
    luck: -0.8,
    closeGames: '0-3',
    clinchToPlayoff: { days: 28, from: 'Dec 19' },
    daysOff: { days: 14, from: 'Jan 2', to: 'Jan 16' },
  },
  {
    year: 1998,
    name: 'Broncos',
    abbr: 'DEN',
    record: '14-2',
    gamesLeft: 3,
    gamesAfterClinch: [
      { qb: 'most', note: 'Lost 16-20 at NYG. Elway threw all 36 passes.' },
      { qb: 'most', note: 'Lost 21-31 at MIA. Elway threw 36 of 40 passes.' },
      { qb: 'most', note: 'Won 28-21 vs SEA. Elway threw every pass; Davis ran for 178 yards to pass 2,000.' },
    ],
    playoffRun: [
      { result: 'W', opp: 'MIA', score: '38-3' },
      { result: 'W', opp: 'NYJ', score: '23-10' },
      { result: 'W', opp: 'ATL', score: '34-19' },
    ],
    finish: 'won-sb',
    srsRank: 5,
    dvoaRank: 1,
    luck: 1.9,
    closeGames: '5-1',
    clinchToPlayoff: { days: 34, from: 'Dec 6' },
    daysOff: { days: 13, from: 'Dec 27', to: 'Jan 9' },
  },
  {
    year: 1998,
    name: 'Vikings',
    abbr: 'MIN',
    record: '15-1',
    gamesLeft: 1,
    gamesAfterClinch: [
      { qb: 'most', note: 'Won 26-16 at TEN. Cunningham threw all 35 passes; Moss and Carter played.' },
    ],
    playoffRun: [
      { result: 'W', opp: 'ARI', score: '41-21' },
      { result: 'L', opp: 'ATL', score: '27-30 OT' },
    ],
    finish: 'lost-conf',
    srsRank: 1,
    dvoaRank: 5,
    luck: 1.9,
    closeGames: '3-1',
    clinchToPlayoff: { days: 21, from: 'Dec 20' },
    daysOff: { days: 15, from: 'Dec 26', to: 'Jan 10' },
  },
  {
    year: 1997,
    name: 'Chiefs',
    abbr: 'KC',
    record: '13-3',
    gamesLeft: 1,
    gamesAfterClinch: [
      { qb: 'most', note: 'Won 25-13 vs NO. Grbac started in his return from a broken collarbone and threw 14 of 18 Chiefs passes; Gannon led two 4th-quarter TD drives.' },
    ],
    playoffRun: [
      { result: 'L', opp: 'DEN', score: '10-14' },
    ],
    finish: 'lost-first',
    srsRank: 2,
    dvoaRank: 3,
    luck: 0.9,
    closeGames: '7-1',
    clinchToPlayoff: { days: 21, from: 'Dec 14' },
    daysOff: { days: 14, from: 'Dec 21', to: 'Jan 4' },
  },
  {
    year: 1997,
    name: '49ers',
    abbr: 'SF',
    record: '13-3',
    gamesLeft: 1,
    gamesAfterClinch: [
      { qb: 'half', note: 'Lost 9-38 at SEA. Young started but threw only 12 of 33 passes; Druckenmiller and Brohm played the rest.' },
    ],
    playoffRun: [
      { result: 'W', opp: 'MIN', score: '38-22' },
      { result: 'L', opp: 'GB', score: '10-23' },
    ],
    finish: 'lost-conf',
    srsRank: 7,
    dvoaRank: 4,
    luck: 1.9,
    closeGames: '5-1',
    clinchToPlayoff: { days: 19, from: 'Dec 15' },
    daysOff: { days: 19, from: 'Dec 15', to: 'Jan 3' },
  },
  {
    year: 1996,
    name: 'Broncos',
    abbr: 'DEN',
    record: '13-3',
    gamesLeft: 3,
    gamesAfterClinch: [
      { qb: 'sat', note: 'Lost 6-41 at GB. Musgrave started; Elway sat with a sore hamstring.' },
      { qb: 'most', note: 'Won 24-19 vs OAK. Elway threw every pass.' },
      { qb: 'half', note: 'Lost 10-16 at SD. Elway started but threw only 11 of 43 passes.' },
    ],
    playoffRun: [
      { result: 'L', opp: 'JAX', score: '27-30' },
    ],
    finish: 'lost-first',
    srsRank: 3,
    dvoaRank: 3,
    luck: 1.8,
    closeGames: '6-2',
    clinchToPlayoff: { days: 34, from: 'Dec 1' },
    daysOff: { days: 20, from: 'Dec 15', to: 'Jan 4' },
  },
  {
    year: 1994,
    name: 'Steelers',
    abbr: 'PIT',
    record: '12-4',
    gamesLeft: 1,
    gamesAfterClinch: [
      { qb: 'half', note: 'Lost 34-37 at SD. O\'Donnell played about a half; Tomczak finished and several starters sat.' },
    ],
    playoffRun: [
      { result: 'W', opp: 'CLE', score: '29-9' },
      { result: 'L', opp: 'SD', score: '13-17' },
    ],
    finish: 'lost-conf',
    srsRank: 5,
    dvoaRank: 2,
    luck: 1.3,
    closeGames: '5-2',
    clinchToPlayoff: { days: 20, from: 'Dec 18' },
    daysOff: { days: 20, from: 'Dec 18', to: 'Jan 7' },
  },
  {
    year: 1994,
    name: '49ers',
    abbr: 'SF',
    record: '13-3',
    gamesLeft: 1,
    gamesAfterClinch: [
      { qb: 'half', note: 'Lost 14-21 at MIN. Young left early in the 2nd quarter; Rice was pulled early too.' },
    ],
    playoffRun: [
      { result: 'W', opp: 'CHI', score: '44-15' },
      { result: 'W', opp: 'DAL', score: '38-28' },
      { result: 'W', opp: 'SD', score: '49-26' },
    ],
    finish: 'won-sb',
    srsRank: 1,
    dvoaRank: 3,
    luck: 0.5,
    closeGames: '3-2',
    clinchToPlayoff: { days: 21, from: 'Dec 17' },
    daysOff: { days: 21, from: 'Dec 17', to: 'Jan 7' },
  },
  {
    year: 1992,
    name: '49ers',
    abbr: 'SF',
    record: '14-2',
    gamesLeft: 1,
    gamesAfterClinch: [
      { qb: 'half', note: 'Won 24-6 vs DET. Young played the first half, Montana the second.' },
    ],
    playoffRun: [
      { result: 'W', opp: 'WAS', score: '20-13' },
      { result: 'L', opp: 'DAL', score: '20-30' },
    ],
    finish: 'lost-conf',
    srsRank: 1,
    dvoaRank: 3,
    luck: 1.1,
    closeGames: '6-1',
    clinchToPlayoff: { days: 21, from: 'Dec 19' },
    daysOff: { days: 21, from: 'Dec 19', to: 'Jan 9' },
  },
  {
    year: 1991,
    name: 'Washington',
    abbr: 'WAS',
    record: '14-2',
    gamesLeft: 2,
    gamesAfterClinch: [
      { qb: 'most', note: 'Won 34-17 vs NYG. Rypien played most of it.' },
      { qb: 'most', note: 'Lost 22-24 at PHI. Rypien started; Rutledge also played.' },
    ],
    playoffRun: [
      { result: 'W', opp: 'ATL', score: '24-7' },
      { result: 'W', opp: 'DET', score: '41-10' },
      { result: 'W', opp: 'BUF', score: '37-24' },
    ],
    finish: 'won-sb',
    srsRank: 1,
    dvoaRank: 1,
    luck: 0.2,
    closeGames: '5-2',
    clinchToPlayoff: { days: 27, from: 'Dec 8' },
    daysOff: { days: 13, from: 'Dec 22', to: 'Jan 4' },
  },
  {
    year: 1991,
    name: 'Bills',
    abbr: 'BUF',
    record: '13-3',
    gamesLeft: 1,
    gamesAfterClinch: [
      { qb: 'sat', note: 'Lost 14-17 OT vs DET. Reich started; Kelly, Thurman Thomas and James Lofton sat.' },
    ],
    playoffRun: [
      { result: 'W', opp: 'KC', score: '37-14' },
      { result: 'W', opp: 'DEN', score: '10-7' },
      { result: 'L', opp: 'WAS', score: '24-37' },
    ],
    finish: 'lost-sb',
    srsRank: 8,
    dvoaRank: 4,
    luck: 1.7,
    closeGames: '5-2',
    clinchToPlayoff: { days: 21, from: 'Dec 15' },
    daysOff: { days: 28, from: 'Dec 8', to: 'Jan 5' },
  },
  {
    year: 1990,
    name: '49ers',
    abbr: 'SF',
    record: '14-2',
    gamesLeft: 2,
    gamesAfterClinch: [
      { qb: 'sat', note: 'Lost 10-13 vs NO. Young started; Montana sat.' },
      { qb: 'half', note: 'Won 20-17 at MIN. Montana played the first half; Young played the second.' },
    ],
    playoffRun: [
      { result: 'W', opp: 'WAS', score: '28-10' },
      { result: 'L', opp: 'NYG', score: '13-15' },
    ],
    finish: 'lost-conf',
    srsRank: 5,
    dvoaRank: 7,
    luck: 2.5,
    closeGames: '8-1',
    clinchToPlayoff: { days: 26, from: 'Dec 17' },
    daysOff: { days: 26, from: 'Dec 17', to: 'Jan 12' },
  },
  {
    year: 1990,
    name: 'Bills',
    abbr: 'BUF',
    record: '13-3',
    gamesLeft: 1,
    gamesAfterClinch: [
      { qb: 'sat', note: 'Lost 14-29 at WAS. Reich started and Gilbert also played; Kelly had been out hurt since Dec 15.' },
    ],
    playoffRun: [
      { result: 'W', opp: 'MIA', score: '44-34' },
      { result: 'W', opp: 'RAI', score: '51-3' },
      { result: 'L', opp: 'NYG', score: '19-20' },
    ],
    finish: 'lost-sb',
    srsRank: 1,
    dvoaRank: 6,
    luck: 0.8,
    closeGames: '4-1',
    clinchToPlayoff: { days: 20, from: 'Dec 23' },
    daysOff: { days: 34, from: 'Dec 9', to: 'Jan 12' },
  },
];
