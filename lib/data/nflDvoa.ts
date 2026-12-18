/**
 * FTN Total DVOA (%) for all 32 teams, used only by the Perfect Path "DVOA"
 * fill button. Read by hand from FTN's weekly ratings table
 * (https://ftnfantasy.com/category/weekly-dvoa-ratings), so update the values
 * and the two "as of" fields together.
 */
export const NFL_DVOA_SEASON = 2026;
export const NFL_DVOA_THROUGH = 'Week 14';
export const NFL_DVOA_READ = 'Dec 18, 2026';

export const NFL_DVOA: Record<string, number> = {
  SF: 41.8,
  SEA: 26.6,
  BUF: 21.7,
  CIN: 21.1,
  JAX: 19.2,
  LAR: 18.0,
  KC: 17.1,
  CHI: 17.0,
  DEN: 15.3,
  DET: 15.0,
  MIN: 12.8,
  GB: 8.1,
  CAR: 4.5,
  NE: 3.8,
  HOU: 3.4,
  PIT: 2.6,
  TB: 2.6,
  WSH: 0.5,
  DAL: -0.2,
  NYJ: -6.4,
  CLE: -7.3,
  BAL: -7.3,
  NYG: -14.4,
  ARI: -14.6,
  ATL: -16.5,
  LV: -18.7,
  IND: -23.2,
  PHI: -24.0,
  NO: -27.2,
  LAC: -28.9,
  TEN: -30.4,
  MIA: -35.2,
};
