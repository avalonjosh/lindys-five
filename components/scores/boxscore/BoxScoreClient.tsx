'use client';

import { useState, useEffect, useCallback, useRef, type ReactNode } from 'react';
import { fetchBoxScoreData, fetchStandingsForDate, fetchRightRail, fetchPlayoffPreGameContext, fetchPlayoffSeriesHub, type PlayoffPreGameContext, type SeriesHubData } from '@/lib/services/boxscoreApi';
import type {
  BoxscoreResponse,
  LandingResponse,
  StandingsTeam,
  BoxScoreData,
  RightRailResponse,
} from '@/lib/types/boxscore';
import GameHeader from './GameHeader';
import ScoringTimeline from './ScoringTimeline';
import PlayoffImpact from './PlayoffImpact';
import ThreeStars from './ThreeStars';
import ScoringPlays from './ScoringPlays';
import TeamComparison from './TeamComparison';
import PlayerStatsTable from './PlayerStatsTable';
import GoalieStatsTable from './GoalieStatsTable';
import PenaltySummary from './PenaltySummary';
import StandingsSnapshot from './StandingsSnapshot';
import SkaterMatchup from './SkaterMatchup';
import GoalieMatchup from './GoalieMatchup';
import SeasonSeries from './SeasonSeries';
import TeamStatsPreview from './TeamStatsPreview';
import SeriesHub from './SeriesHub';
import WhereToWatch from '@/components/watch/WhereToWatch';
import { nhlWatchInfo } from '@/lib/watch/nhlWatch';
import { NHL_TEAMS } from '@/lib/teamConfig';

async function fetchSeriesForGame(
  homeAbbrev: string,
  awayAbbrev: string
): Promise<{ topSeedAbbrev: string; topSeedWins: number; bottomSeedWins: number } | null> {
  try {
    const res = await fetch('/api/playoffs/bracket');
    if (!res.ok) return null;
    const data = await res.json();
    if (!data.bracket?.rounds) return null;
    for (const round of data.bracket.rounds) {
      for (const series of round.series || []) {
        const teams = series.matchupTeams || [];
        const abbrevs = teams.map((t: any) => t.team.abbrev);
        if (abbrevs.includes(homeAbbrev) && abbrevs.includes(awayAbbrev)) {
          const topTeam = teams.find((t: any) => t.seed?.isTop);
          return {
            topSeedAbbrev: topTeam?.team.abbrev || homeAbbrev,
            topSeedWins: series.topSeedWins || 0,
            bottomSeedWins: series.bottomSeedWins || 0,
          };
        }
      }
    }
    return null;
  } catch {
    return null;
  }
}

function computeSeriesWins(
  games: Array<{ gameState: string; homeTeam: { abbrev: string; score?: number }; awayTeam: { abbrev: string; score?: number } }>,
  homeAbbrev: string,
  awayAbbrev: string
): { awayTeamWins: number; homeTeamWins: number } {
  let homeTeamWins = 0;
  let awayTeamWins = 0;
  for (const g of games) {
    if (g.gameState !== 'FINAL' && g.gameState !== 'OFF' && g.gameState !== 'OVER') continue;
    if (g.homeTeam.score == null || g.awayTeam.score == null) continue;
    const winnerAbbrev = g.homeTeam.score > g.awayTeam.score ? g.homeTeam.abbrev : g.awayTeam.abbrev;
    if (winnerAbbrev === homeAbbrev) homeTeamWins++;
    else if (winnerAbbrev === awayAbbrev) awayTeamWins++;
  }
  return { awayTeamWins, homeTeamWins };
}

interface BoxScoreClientProps {
  // Server-rendered game summary (crawlable copy of the result), shown under the box score
  serverSummary?: ReactNode;
  gameId: string;
}

export default function BoxScoreClient({ gameId, serverSummary }: BoxScoreClientProps) {
  const [boxscore, setBoxscore] = useState<BoxscoreResponse | null>(null);
  const [landing, setLanding] = useState<LandingResponse | null>(null);
  const [standings, setStandings] = useState<StandingsTeam[]>([]);
  // Mirror for the poll interval, whose closure captures `standings` from when
  // the effect ran (typically [] if standings resolved after polling started).
  const standingsRef = useRef<StandingsTeam[]>([]);
  useEffect(() => {
    standingsRef.current = standings;
  }, [standings]);
  const [rightRail, setRightRail] = useState<RightRailResponse | null>(null);
  const [seriesStatus, setSeriesStatus] = useState<{ topSeedAbbrev: string; topSeedWins: number; bottomSeedWins: number } | null>(null);
  const [playoffPreGame, setPlayoffPreGame] = useState<PlayoffPreGameContext | null>(null);
  const [seriesHub, setSeriesHub] = useState<SeriesHubData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchData = useCallback(async (signal?: AbortSignal) => {
    try {
      const data: BoxScoreData = await fetchBoxScoreData(gameId, signal);
      setBoxscore(data.boxscore);
      setLanding(data.landing);
      setError(null);
      return data;
    } catch (err) {
      // Abort isn't a real failure — user navigated away before the response landed
      if ((err as Error)?.name === 'AbortError') return null;
      console.error('Failed to fetch box score data:', err);
      setError('Failed to load box score. Please try again.');
      return null;
    } finally {
      setLoading(false);
    }
  }, [gameId]);

  // Initial data load — cancel in-flight fetches when gameId changes or the component unmounts
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    setLoading(true);
    setBoxscore(null);
    setLanding(null);
    setStandings([]);
    setRightRail(null);
    setSeriesStatus(null);
    setPlayoffPreGame(null);
    setSeriesHub(null);
    fetchData(signal).then((data) => {
      if (!data || signal.aborted) return;
      const gameDate = data.boxscore.gameDate;
      const isPlayoff = data.boxscore.gameType === 3;

      fetchStandingsForDate(gameDate).then((standingsData) => {
        if (signal.aborted) return;
        setStandings(standingsData);
        const gameIdStr = String(data.boxscore.id);
        const startYear = parseInt(gameIdStr.slice(0, 4), 10);
        const season = `${startYear}${startYear + 1}`;
        if (isPlayoff) {
          fetchPlayoffPreGameContext(
            data.boxscore.homeTeam.abbrev,
            data.boxscore.awayTeam.abbrev,
            data.boxscore.homeTeam.id,
            data.boxscore.awayTeam.id,
            season,
            standingsData
          ).then((v) => { if (!signal.aborted) setPlayoffPreGame(v); });
          fetchPlayoffSeriesHub(
            data.boxscore.homeTeam.abbrev,
            data.boxscore.awayTeam.abbrev,
            season,
            standingsData,
            gameId
          ).then((v) => { if (!signal.aborted) setSeriesHub(v); });
        }
      });
      fetchRightRail(gameId, signal).then((v) => { if (!signal.aborted) setRightRail(v); });
      if (data.boxscore.gameType === 3) {
        fetchSeriesForGame(data.boxscore.homeTeam.abbrev, data.boxscore.awayTeam.abbrev).then((v) => {
          if (!signal.aborted) setSeriesStatus(v);
        });
      }
    });

    return () => {
      controller.abort();
    };
  }, [fetchData, gameId]);

  // Poll every 15s for LIVE games (re-fetch boxscore + landing only, not standings)
  useEffect(() => {
    if (!boxscore) return;

    const isLive = boxscore.gameState === 'LIVE' || boxscore.gameState === 'CRIT';

    if (!isLive) {
      // Clear any existing poll if game is no longer live
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
      return;
    }

    pollIntervalRef.current = setInterval(async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const data: BoxScoreData = await fetchBoxScoreData(gameId);
        setBoxscore(data.boxscore);
        setLanding(data.landing);

        // Refresh SeriesHub each poll so schedule row + series score reflect live/final state
        if (data.boxscore.gameType === 3) {
          const gameIdStr = String(data.boxscore.id);
          const startYear = parseInt(gameIdStr.slice(0, 4), 10);
          const season = `${startYear}${startYear + 1}`;
          fetchPlayoffSeriesHub(
            data.boxscore.homeTeam.abbrev,
            data.boxscore.awayTeam.abbrev,
            season,
            standingsRef.current,
            gameId
          ).then(setSeriesHub);
        }

        // Stop polling if game became FINAL
        const newState = data.boxscore.gameState;
        if (newState === 'FINAL' || newState === 'OFF') {
          if (pollIntervalRef.current) {
            clearInterval(pollIntervalRef.current);
            pollIntervalRef.current = null;
          }
          // Refresh standings now that game is final
          const gameDate = data.boxscore.gameDate;
          fetchStandingsForDate(gameDate).then((standingsData) => {
            setStandings(standingsData);
          });
        }
      } catch (err) {
        console.error('Failed to poll box score:', err);
      }
    }, 15000);

    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
    };
  }, [boxscore?.gameState, gameId]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    fetchData().then((data) => {
      if (data) {
        const gameDate = data.boxscore.gameDate;
        fetchStandingsForDate(gameDate).then((standingsData) => {
          setStandings(standingsData);
        });
        fetchRightRail(gameId).then((rightRailData) => {
          setRightRail(rightRailData);
        });
      }
    });
  };

  const isFinal =
    boxscore?.gameState === 'FINAL' || boxscore?.gameState === 'OFF' || boxscore?.gameState === 'OVER';
  const teamNameFor = (abbrev: string) => Object.values(NHL_TEAMS).find((t) => t.abbreviation === abbrev)?.name ?? abbrev;
  const isFuture =
    boxscore?.gameState === 'FUT' || boxscore?.gameState === 'PRE';

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 overflow-x-hidden">
      {/* Loading State */}
      {loading && (
        <div className="flex justify-center items-start py-12 min-h-screen">
          <div className="animate-spin rounded-full h-12 w-12 border-4 border-t-transparent border-blue-500" />
        </div>
      )}

      {/* Error State */}
      {error && !loading && (
        <div className="text-center py-12 rounded-xl bg-red-50 text-red-600 max-w-6xl mx-auto mt-6">
          <p className="text-lg font-semibold mb-4">{error}</p>
          <button
            onClick={handleRetry}
            className="px-4 py-2 rounded-lg font-semibold transition-colors bg-blue-500 text-white hover:bg-blue-600"
          >
            Try Again
          </button>
        </div>
      )}

      {/* Main Content */}
      {!loading && !error && boxscore && landing && (
        <>
          <GameHeader boxscore={boxscore} landing={landing} />

          <main className="max-w-6xl mx-auto px-3 sm:px-4 py-4 sm:py-6 space-y-4 sm:space-y-6">
            {/* Where to watch: upcoming and live games */}
            {!isFinal && (
              <WhereToWatch
                info={nhlWatchInfo(boxscore.tvBroadcasts)}
                homeName={teamNameFor(boxscore.homeTeam.abbrev)}
                awayName={teamNameFor(boxscore.awayTeam.abbrev)}
                trackLabel={`boxscore-${gameId}`}
              />
            )}
            {/* Future game: playoff stakes + standings first, then preview
                (skipped for preseason games — exhibitions carry no stakes) */}
            {isFuture && boxscore.gameType !== 1 && (
              <>
                {boxscore.gameType === 3 ? (
                  seriesHub && <SeriesHub data={seriesHub} currentGameId={gameId} />
                ) : (
                  <>
                    <PlayoffImpact
                      homeTeam={boxscore.homeTeam}
                      awayTeam={boxscore.awayTeam}
                      standings={standings}
                      gameState={boxscore.gameState}
                      gameOutcome={boxscore.gameOutcome}
                      gameType={boxscore.gameType}
                      seriesStatus={seriesStatus || undefined}
                    />

                    {standings.length > 0 && (
                      <StandingsSnapshot
                        standings={standings}
                        homeAbbrev={boxscore.homeTeam.abbrev}
                        awayAbbrev={boxscore.awayTeam.abbrev}
                        gameDate={boxscore.gameDate}
                        currentGameId={gameId}
                      />
                    )}
                  </>
                )}

                {/* Pre-game matchup sections (fall back to synthesized data for playoff FUT) */}
                {(() => {
                  const skaterComparison = landing.matchup?.skaterComparison || playoffPreGame?.skaterComparison;
                  return skaterComparison ? (
                    <SkaterMatchup
                      skaterComparison={skaterComparison}
                      homeAbbrev={boxscore.homeTeam.abbrev}
                      awayAbbrev={boxscore.awayTeam.abbrev}
                    />
                  ) : null;
                })()}

                {(() => {
                  const goalieComparison = landing.matchup?.goalieComparison || playoffPreGame?.goalieComparison;
                  return goalieComparison ? (
                    <GoalieMatchup
                      goalieComparison={goalieComparison}
                      homeAbbrev={boxscore.homeTeam.abbrev}
                      awayAbbrev={boxscore.awayTeam.abbrev}
                    />
                  ) : null;
                })()}

                {(() => {
                  const teamSeasonStats = rightRail?.teamSeasonStats || playoffPreGame?.teamSeasonStats;
                  const last10Record = rightRail?.last10Record || playoffPreGame?.last10Record;
                  return teamSeasonStats && last10Record ? (
                    <TeamStatsPreview
                      teamSeasonStats={teamSeasonStats}
                      last10Record={last10Record}
                      homeAbbrev={boxscore.homeTeam.abbrev}
                      awayAbbrev={boxscore.awayTeam.abbrev}
                    />
                  ) : null;
                })()}

                {(() => {
                  const seasonSeriesGames = (rightRail?.seasonSeries && rightRail.seasonSeries.length > 0)
                    ? rightRail.seasonSeries
                    : playoffPreGame?.seasonSeries || [];
                  const seriesWins = rightRail?.seasonSeriesWins || computeSeriesWins(
                    seasonSeriesGames,
                    boxscore.homeTeam.abbrev,
                    boxscore.awayTeam.abbrev
                  );
                  return seasonSeriesGames.length > 0 ? (
                    <SeasonSeries
                      games={seasonSeriesGames}
                      seriesWins={seriesWins}
                      homeAbbrev={boxscore.homeTeam.abbrev}
                      awayAbbrev={boxscore.awayTeam.abbrev}
                      currentGameId={gameId}
                    />
                  ) : null;
                })()}
              </>
            )}

            {/* Playoff impact + standings for live/final games (future games show
                these above; preseason games carry no stakes) */}
            {!isFuture && boxscore.gameType !== 1 && (
              <>
                {boxscore.gameType === 3 ? (
                  seriesHub && <SeriesHub data={seriesHub} currentGameId={gameId} />
                ) : (
                  <>
                    <PlayoffImpact
                      homeTeam={boxscore.homeTeam}
                      awayTeam={boxscore.awayTeam}
                      standings={standings}
                      gameState={boxscore.gameState}
                      gameOutcome={boxscore.gameOutcome}
                      gameType={boxscore.gameType}
                      seriesStatus={seriesStatus || undefined}
                    />

                    {standings.length > 0 && (
                      <StandingsSnapshot
                        standings={standings}
                        homeAbbrev={boxscore.homeTeam.abbrev}
                        awayAbbrev={boxscore.awayTeam.abbrev}
                        gameDate={boxscore.gameDate}
                        currentGameId={gameId}
                      />
                    )}
                  </>
                )}
              </>
            )}

            {/* Scoring timeline - only for started/finished games */}
            {!isFuture && (
              <ScoringTimeline
                scoring={landing.summary?.scoring || []}
                homeTeamAbbrev={boxscore.homeTeam.abbrev}
                awayTeamAbbrev={boxscore.awayTeam.abbrev}
              />
            )}

            {/* Season series for started/finished games (fall back to synthesized data for playoff games) */}
            {!isFuture && (() => {
              const seasonSeriesGames = (rightRail?.seasonSeries && rightRail.seasonSeries.length > 0)
                ? rightRail.seasonSeries
                : playoffPreGame?.seasonSeries || [];
              const seriesWins = rightRail?.seasonSeriesWins || computeSeriesWins(
                seasonSeriesGames,
                boxscore.homeTeam.abbrev,
                boxscore.awayTeam.abbrev
              );
              return seasonSeriesGames.length > 0 ? (
                <SeasonSeries
                  games={seasonSeriesGames}
                  seriesWins={seriesWins}
                  homeAbbrev={boxscore.homeTeam.abbrev}
                  awayAbbrev={boxscore.awayTeam.abbrev}
                  currentGameId={gameId}
                />
              ) : null;
            })()}

            {/* Sections below only render for started/finished games */}
            {!isFuture && (
              <>
                {isFinal && landing.summary?.threeStars && (
                  <ThreeStars
                    threeStars={landing.summary.threeStars}
                    homeTeamAbbrev={boxscore.homeTeam.abbrev}
                    awayTeamAbbrev={boxscore.awayTeam.abbrev}
                  />
                )}

                <ScoringPlays
                  scoring={landing.summary?.scoring || []}
                  homeTeamAbbrev={boxscore.homeTeam.abbrev}
                  awayTeamAbbrev={boxscore.awayTeam.abbrev}
                />

                <TeamComparison
                  teamGameStats={landing.summary?.teamGameStats}
                  homeTeamAbbrev={boxscore.homeTeam.abbrev}
                  awayTeamAbbrev={boxscore.awayTeam.abbrev}
                />

                {/* Away Team Player Stats */}
                <PlayerStatsTable
                  forwards={boxscore.playerByGameStats.awayTeam.forwards}
                  defense={boxscore.playerByGameStats.awayTeam.defense}
                  teamAbbrev={boxscore.awayTeam.abbrev}
                  teamName={boxscore.awayTeam.commonName.default}
                  teamLogo={boxscore.awayTeam.logo}
                />

                {/* Home Team Player Stats */}
                <PlayerStatsTable
                  forwards={boxscore.playerByGameStats.homeTeam.forwards}
                  defense={boxscore.playerByGameStats.homeTeam.defense}
                  teamAbbrev={boxscore.homeTeam.abbrev}
                  teamName={boxscore.homeTeam.commonName.default}
                  teamLogo={boxscore.homeTeam.logo}
                />

                <GoalieStatsTable
                  homeGoalies={boxscore.playerByGameStats.homeTeam.goalies}
                  awayGoalies={boxscore.playerByGameStats.awayTeam.goalies}
                  homeAbbrev={boxscore.homeTeam.abbrev}
                  awayAbbrev={boxscore.awayTeam.abbrev}
                  homeLogo={boxscore.homeTeam.logo}
                  awayLogo={boxscore.awayTeam.logo}
                />

                <PenaltySummary
                  penalties={landing.summary?.penalties || []}
                  homeAbbrev={boxscore.homeTeam.abbrev}
                  awayAbbrev={boxscore.awayTeam.abbrev}
                />
              </>
            )}
          </main>
        </>
      )}

      {serverSummary}

      <footer className="mt-auto py-6 text-center text-sm text-gray-500">
        <p>Lindy&apos;s Five &bull; {new Date().getFullYear()}</p>
      </footer>
    </div>
  );
}
