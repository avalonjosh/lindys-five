'use client';

import { useEffect, useState, useRef, type ReactNode } from 'react';
import { TICKET_AFFILIATE_ACTIVE } from '@/lib/utils/affiliateLinks';
import Link from 'next/link';
import { Tv } from 'lucide-react';
import HeaderProfileIcon from '@/components/HeaderProfileIcon';
import { useRouter } from 'next/navigation';
import type { GameChunk, SeasonStats, ChunkStats, GameResult } from '@/lib/types';
import { fetchSabresSchedule, fetchLastSeasonComparison, isRateLimitError } from '@/lib/services/nhlApi';
import { calculateChunks, calculateSeasonStats, calculateChunkStats } from '@/lib/utils/chunkCalculator';
import ChunkCard from '@/components/ChunkCard';
import ProgressBar from '@/components/ProgressBar';
import SeasonComplete from '@/components/SeasonComplete';
import PreseasonCard from '@/components/PreseasonCard';
import StandingsCard from '@/components/StandingsCard';
import type { SeasonSummary } from '@/lib/utils/seasonSummary';
import type { PreseasonInfo } from '@/lib/utils/seasonContext';
import { getCurrentNHLSeason, getRegularSeasonGameCount, formatSeasonLabel } from '@/lib/utils/season';
import TeamNav from '@/components/TeamNav';
import type { TeamConfig } from '@/lib/teamConfig';
import { getDarkModeColors } from '@/lib/teamConfig';
import ClinchCelebration from '@/components/ClinchCelebration';
import WhatIfStickyBar from '@/components/WhatIfStickyBar';
import SteamEffect from '@/components/SteamEffect';
import MerchCTA from '@/components/affiliate/MerchCTA';
import GamePromo from '@/components/perfectseason/GamePromo';
import PickTeamPromo from '@/components/nfl/PickTeamPromo';
import PickTeamBanner from '@/components/nfl/PickTeamBanner';
import { NFL_BY_NHL_MARKET } from '@/lib/teamConfig/nflTeams';
import PlayoffJourney, { type JourneySeries } from '@/components/playoffs/PlayoffJourney';
import { hasTeamHistory } from '@/lib/data/teamHistory';
import { useCurrentUser } from '@/components/perfectseason/useCurrentUser';
import AuthModal from '@/components/perfectseason/board/AuthModal';
import SavePicksModal from '@/components/whatif/SavePicksModal';
import { fetchLatestWhatIfSave } from '@/lib/whatif/client';
import NewsletterSignup from '@/components/newsletter/NewsletterSignup';
import { normalizePickDate, type WhatIfSave, type WhatIfSubmission } from '@/lib/whatif/types';
import {
  saveChunkStatsToCache,
  loadChunkStatsFromCache
} from '@/lib/utils/statsCache';

interface TeamTrackerProps {
  team: TeamConfig;
  seasonComplete?: boolean;
  seasonSummary?: SeasonSummary | null;
  season?: string;
  isPreseason?: boolean;
  preseason?: PreseasonInfo | null;
  lastSeasonSummary?: SeasonSummary | null;
  /** Server-fetched schedule so the full season renders in the initial HTML. */
  initialGames?: GameResult[];
  /** Server-rendered season summary + division standings (crawlable content). */
  serverSummary?: ReactNode;
  /** Visible FAQ (mirrors the FAQPage JSON-LD so the answers exist on-page). */
  faq?: { q: string; a: string }[];
}

export default function TeamTracker({
  team,
  seasonComplete = false,
  seasonSummary = null,
  season: seasonProp,
  isPreseason = false,
  preseason = null,
  lastSeasonSummary = null,
  initialGames,
  serverSummary,
  faq,
}: TeamTrackerProps) {
  const router = useRouter();
  // The season to display is resolved on the server (live/complete/preseason);
  // fall back to the date-based season if a caller doesn't pass one.
  const season = seasonProp ?? getCurrentNHLSeason();
  const totalGames = getRegularSeasonGameCount(season);
  const seasonLabel = formatSeasonLabel(season);
  const darkModeColors = getDarkModeColors(team);
  const [hasClinched, setHasClinched] = useState(false);
  const [celebrateOverride, setCelebrateOverride] = useState(false);
  // The one-time confetti burst is separate from `hasClinched` (which persists
  // and drives the steam effect): we only fire it once per clinch per browser,
  // and never in preseason or season-complete mode.
  const [showConfetti, setShowConfetti] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('celebrate') === 'true') {
      setCelebrateOverride(true);
      setShowConfetti(true);
    }
  }, []);

  // Mark a clinch: keep the persistent flag, but only launch confetti the first
  // time this browser sees this team clinch this season.
  const handleClinchDetected = () => {
    setHasClinched(true);
    if (typeof window === 'undefined') return;
    const key = `clinch-celebrated:${team.id}:${season}`;
    if (!localStorage.getItem(key)) {
      localStorage.setItem(key, '1');
      setShowConfetti(true);
    }
  };
  // Seed from the server-fetched schedule when available so the first paint
  // (and the crawled HTML) already contains the season instead of a spinner.
  const hasInitial = Boolean(initialGames && initialGames.length > 0);
  const seededRef = useRef(hasInitial);
  const [chunks, setChunks] = useState<GameChunk[]>(() => (hasInitial ? calculateChunks(initialGames!, totalGames) : []));
  const [stats, setStats] = useState<SeasonStats | null>(() => (hasInitial ? calculateSeasonStats(calculateChunks(initialGames!, totalGames), totalGames) : null));
  const [loading, setLoading] = useState(!hasInitial);
  const [hideCompleted, setHideCompleted] = useState(true);
  const [chunkStatsCache, setChunkStatsCache] = useState<Map<number, ChunkStats>>(() => new Map());
  // Load cached set stats from localStorage after mount (reading it during the
  // first render made the browser's HTML differ from the server's). Chunks 1-17
  // cover any season (84 games / 5 = 16.8).
  useEffect(() => {
    const cached = new Map<number, ChunkStats>();
    for (let i = 1; i <= 17; i++) {
      const stats = loadChunkStatsFromCache(team.id, i, team.nhlId);
      if (stats) cached.set(i, stats);
    }
    if (cached.size > 0) setChunkStatsCache(prev => new Map([...cached, ...prev]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [team.id]);
  const [isGoatMode, setIsGoatMode] = useState(false);
  const [hasMounted, setHasMounted] = useState(false);
  const [playoffSeries, setPlayoffSeries] = useState<JourneySeries[]>([]);
  const [playoffFetchLoaded, setPlayoffFetchLoaded] = useState(false);
  const [teamCupOdds, setTeamCupOdds] = useState<number | null>(null);
  const [cupOddsRank, setCupOddsRank] = useState<{ rank: number; total: number } | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem(`${team.id}-theme`);
    if (saved === 'goat') setIsGoatMode(true);
    setHasMounted(true);
  }, [team.id]);

  // Fetch playoff bracket and build the team's journey (series per round).
  // Skipped in next-season preview mode: the only bracket in the API then is
  // last season's, which doesn't belong on a page previewing the coming season.
  useEffect(() => {
    if (isPreseason) {
      // Ensure no last-season journey lingers on a next-season preview page.
      setPlayoffSeries([]);
      setPlayoffFetchLoaded(true);
      return;
    }
    let cancelled = false;
    interface BracketSeries {
      seriesLetter: string;
      topSeedWins: number;
      bottomSeedWins: number;
      games: JourneySeries['games'];
      matchupTeams: Array<{
        seed?: { isTop: boolean };
        team: { abbrev: string; commonName?: { default: string }; name?: { default: string }; logo: string };
      }>;
    }
    interface BracketRound {
      roundNumber: number;
      roundLabel: string;
      series: BracketSeries[];
    }
    interface ScheduleGame {
      gameType: number;
      gameState: string;
      homeTeam: { abbrev: string; score?: number };
      awayTeam: { abbrev: string; score?: number };
      gameOutcome?: { lastPeriodType: string };
    }

    const myAbbrev = team.abbreviation;
    Promise.all([
      fetch('/api/playoffs/bracket').then((r) => (r.ok ? r.json() : null)),
      fetch(`/api/v1/club-schedule-season/${myAbbrev}/${season}`).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([bracketData, scheduleData]) => {
        if (cancelled || !bracketData?.bracket?.rounds) return;

        // Cup odds for this team (computed server-side; mirrors the /playoffs Stanley Cup Odds tab)
        const cupOddsArr = bracketData.cupOdds as Array<{ abbrev: string; cupOdds: number; isEliminated?: boolean }> | undefined;
        const myCupOddsEntry = cupOddsArr?.find((e) => e.abbrev === myAbbrev);
        if (myCupOddsEntry && !myCupOddsEntry.isEliminated) {
          setTeamCupOdds(myCupOddsEntry.cupOdds);
        } else if (myCupOddsEntry?.isEliminated) {
          setTeamCupOdds(0);
        }
        // Rank this team's Cup odds among teams still alive (1 = best)
        if (cupOddsArr && myCupOddsEntry && !myCupOddsEntry.isEliminated) {
          const alive = cupOddsArr.filter((e) => !e.isEliminated);
          const sorted = [...alive].sort((a, b) => b.cupOdds - a.cupOdds);
          const rank = sorted.findIndex((e) => e.abbrev === myAbbrev) + 1;
          if (rank > 0) setCupOddsRank({ rank, total: alive.length });
        }

        // Regular-season H2H record (team's W-L-OTL vs each opponent)
        const h2hByOpponent = new Map<string, { wins: number; losses: number; otLosses: number; gamesPlayed: number }>();
        for (const g of (scheduleData?.games || []) as ScheduleGame[]) {
          if (g.gameType !== 2) continue;
          if (g.gameState !== 'FINAL' && g.gameState !== 'OFF' && g.gameState !== 'OVER') continue;
          const isHome = g.homeTeam.abbrev === myAbbrev;
          const myScore = isHome ? g.homeTeam.score ?? 0 : g.awayTeam.score ?? 0;
          const oppScore = isHome ? g.awayTeam.score ?? 0 : g.homeTeam.score ?? 0;
          const oppAbbrev = isHome ? g.awayTeam.abbrev : g.homeTeam.abbrev;
          let outcome: 'W' | 'L' | 'OTL';
          if (myScore > oppScore) outcome = 'W';
          else if (g.gameOutcome?.lastPeriodType && g.gameOutcome.lastPeriodType !== 'REG') outcome = 'OTL';
          else outcome = 'L';
          const rec = h2hByOpponent.get(oppAbbrev) || { wins: 0, losses: 0, otLosses: 0, gamesPlayed: 0 };
          rec.gamesPlayed++;
          if (outcome === 'W') rec.wins++;
          else if (outcome === 'OTL') rec.otLosses++;
          else rec.losses++;
          h2hByOpponent.set(oppAbbrev, rec);
        }

        // Per-team stats from standings (point %, goal diff, home/road win %)
        interface TeamStrength {
          pointPctg: number;
          goalDiffPerGame?: number;
          homeWinPct?: number;
          roadWinPct?: number;
        }
        const strengthMap = new Map<string, TeamStrength>();
        for (const row of bracketData.standings || []) {
          const abbrev = row?.teamAbbrev?.default;
          if (!abbrev || typeof row.pointPctg !== 'number') continue;
          const gp = row.gamesPlayed || 0;
          const goalFor = row.goalFor || 0;
          const goalAgainst = row.goalAgainst || 0;
          const homeGP = row.homeGamesPlayed || 0;
          const roadGP = row.roadGamesPlayed || 0;
          strengthMap.set(abbrev, {
            pointPctg: row.pointPctg,
            goalDiffPerGame: gp > 0 ? (goalFor - goalAgainst) / gp : undefined,
            homeWinPct: homeGP > 0 ? (row.homeWins || 0) / homeGP : undefined,
            roadWinPct: roadGP > 0 ? (row.roadWins || 0) / roadGP : undefined,
          });
        }

        const mine: JourneySeries[] = [];
        for (const round of bracketData.bracket.rounds as BracketRound[]) {
          for (const s of round.series || []) {
            const me = s.matchupTeams.find((t) => t.team.abbrev === myAbbrev);
            const opp = s.matchupTeams.find((t) => t.team.abbrev !== myAbbrev);
            if (!me || !opp) continue;
            const teamWins = me.seed?.isTop ? s.topSeedWins : s.bottomSeedWins;
            const oppWins = me.seed?.isTop ? s.bottomSeedWins : s.topSeedWins;
            mine.push({
              roundNumber: round.roundNumber,
              roundLabel: round.roundLabel,
              seriesLetter: s.seriesLetter,
              teamAbbrev: myAbbrev,
              opponent: {
                abbrev: opp.team.abbrev,
                name: opp.team.commonName?.default || opp.team.name?.default || opp.team.abbrev,
                logo: opp.team.logo,
              },
              teamWins,
              opponentWins: oppWins,
              neededToWin: 4,
              games: s.games || [],
              isComplete: teamWins >= 4 || oppWins >= 4,
              didAdvance: teamWins >= 4,
              teamPointPctg: strengthMap.get(myAbbrev)?.pointPctg,
              opponentPointPctg: strengthMap.get(opp.team.abbrev)?.pointPctg,
              teamHasHomeIce: !!me.seed?.isTop,
              regularSeasonH2H: h2hByOpponent.get(opp.team.abbrev),
              teamGoalDiffPerGame: strengthMap.get(myAbbrev)?.goalDiffPerGame,
              opponentGoalDiffPerGame: strengthMap.get(opp.team.abbrev)?.goalDiffPerGame,
              teamHomeWinPct: strengthMap.get(myAbbrev)?.homeWinPct,
              teamRoadWinPct: strengthMap.get(myAbbrev)?.roadWinPct,
              opponentHomeWinPct: strengthMap.get(opp.team.abbrev)?.homeWinPct,
              opponentRoadWinPct: strengthMap.get(opp.team.abbrev)?.roadWinPct,
            });
          }
        }
        // Enrich live playoff games with period/clock from boxscore
        const liveGames: { seriesIdx: number; gameIdx: number; gameId: number }[] = [];
        mine.forEach((s, si) => {
          s.games.forEach((g, gi) => {
            if ((g.gameState === 'LIVE' || g.gameState === 'CRIT') && g.gameId) {
              liveGames.push({ seriesIdx: si, gameIdx: gi, gameId: g.gameId });
            }
          });
        });

        if (liveGames.length > 0) {
          Promise.all(
            liveGames.map(({ gameId }) =>
              fetch(`/api/v1/gamecenter/${gameId}/boxscore`)
                .then((r) => (r.ok ? r.json() : null))
                .catch(() => null)
            )
          ).then((results) => {
            if (cancelled) return;
            results.forEach((data, i) => {
              if (!data) return;
              const { seriesIdx, gameIdx } = liveGames[i];
              mine[seriesIdx].games[gameIdx] = {
                ...mine[seriesIdx].games[gameIdx],
                period: data.periodDescriptor?.number,
                periodDescriptor: data.periodDescriptor,
                clock: data.clock,
              };
            });
            setPlayoffSeries([...mine]);
          });
        } else {
          setPlayoffSeries(mine);
        }
      })
      .catch(() => {
        /* silent — playoffs not active or endpoint unavailable */
      })
      .finally(() => {
        if (!cancelled) setPlayoffFetchLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [team.abbreviation, isPreseason]);

  // Poll live playoff games every 15s to update period/clock/score
  const playoffSeriesRef = useRef(playoffSeries);
  playoffSeriesRef.current = playoffSeries;

  useEffect(() => {
    if (!playoffFetchLoaded) return;

    const hasLive = playoffSeries.some((s) =>
      s.games.some((g) => g.gameState === 'LIVE' || g.gameState === 'CRIT')
    );
    if (!hasLive) return;

    const poll = () => {
      const current = playoffSeriesRef.current;
      const liveGames: { seriesIdx: number; gameIdx: number; gameId: number }[] = [];
      current.forEach((s, si) => {
        s.games.forEach((g, gi) => {
          if ((g.gameState === 'LIVE' || g.gameState === 'CRIT') && g.gameId) {
            liveGames.push({ seriesIdx: si, gameIdx: gi, gameId: g.gameId });
          }
        });
      });
      if (liveGames.length === 0) return;

      Promise.all(
        liveGames.map(({ gameId }) =>
          fetch(`/api/v1/gamecenter/${gameId}/boxscore`)
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null)
        )
      ).then((results) => {
        setPlayoffSeries((prev) => {
          const updated = prev.map((s) => ({ ...s, games: [...s.games] }));
          results.forEach((data, i) => {
            if (!data) return;
            const { seriesIdx, gameIdx } = liveGames[i];
            if (updated[seriesIdx]?.games[gameIdx]) {
              updated[seriesIdx].games[gameIdx] = {
                ...updated[seriesIdx].games[gameIdx],
                period: data.periodDescriptor?.number,
                periodDescriptor: data.periodDescriptor,
                clock: data.clock,
                homeTeam: { ...updated[seriesIdx].games[gameIdx].homeTeam, score: data.homeTeam?.score },
                awayTeam: { ...updated[seriesIdx].games[gameIdx].awayTeam, score: data.awayTeam?.score },
                gameState: data.gameState,
              };
            }
          });
          return updated;
        });
      });
    };

    const interval = setInterval(poll, 15000);
    return () => clearInterval(interval);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playoffFetchLoaded]);

  const [whatIfMode, setWhatIfMode] = useState(false);
  const [hypotheticalResults, setHypotheticalResults] = useState<Map<number, GameResult>>(new Map());
  // Sticky What-If bar: mirrors the box's odds and shows once the box scrolls off.
  const [whatIfProbability, setWhatIfProbability] = useState(0);
  // Saved-picks flow: opt-in account (shared with Perfect Season), save modal,
  // and the user's most recent save for this team (for the restore prompt).
  const { user, setUser } = useCurrentUser();
  const [authOpen, setAuthOpen] = useState(false);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [latestSave, setLatestSave] = useState<WhatIfSave | null>(null);
  const [boxOffscreen, setBoxOffscreen] = useState(false);
  const progressBoxRef = useRef<HTMLDivElement | null>(null);
  const [yearOverYearMode, setYearOverYearMode] = useState(false);
  const [lastSeasonData, setLastSeasonData] = useState<{ pointsLastYear: number; recordLastYear: string } | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(Date.now());
  const [error, setError] = useState(false);
  const [yearOverYearLoading, setYearOverYearLoading] = useState(false);
  const [pollingInterval, setPollingInterval] = useState(60000); // Start with 60 seconds
  const pollingIntervalRef = useRef(60000); // Ref to avoid re-renders
  const hasDataRef = useRef(hasInitial); // Whether a schedule has ever loaded — read inside loadData, where `chunks` is a stale closure
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null); // Bounded initial-load retry
  const [recapSlugs, setRecapSlugs] = useState<Map<number, string>>(new Map()); // gameId -> slug mapping

  const toggleTheme = () => {
    setIsGoatMode(prev => {
      const newMode = !prev;
      localStorage.setItem(`${team.id}-theme`, newMode ? 'goat' : 'classic');
      return newMode;
    });
  };

  const handleStatsCalculated = (chunkNumber: number, stats: ChunkStats) => {
    setChunkStatsCache(prev => {
      const newCache = new Map(prev);
      newCache.set(chunkNumber, stats);
      return newCache;
    });

    // Persist to localStorage
    saveChunkStatsToCache(team.id, chunkNumber, stats, team.nhlId);
  };

  // Find the current active set (first set with pending games)
  const getCurrentSet = (): GameChunk | null => {
    return chunks.find(chunk =>
      chunk.games.some(g => g.outcome === 'PENDING') &&
      chunk.games.some(g => g.outcome !== 'PENDING')
    ) || chunks.find(chunk =>
      chunk.games.every(g => g.outcome === 'PENDING')
    ) || null;
  };

  // Get sets available for What If mode: the current set and every set after
  // it, so all remaining games are editable any time of year. In preseason the
  // whole schedule is pending, so this is the full season.
  const getWhatIfSets = (): GameChunk[] => {
    if (isPreseason) return chunks;

    const currentSet = getCurrentSet();
    if (!currentSet) return [];

    const currentIndex = chunks.findIndex(c => c.chunkNumber === currentSet.chunkNumber);
    if (currentIndex === -1) return [];

    return chunks.slice(currentIndex);
  };

  // Check if a completed set should be hidden
  // A set should only be hidden if it's complete AND the next set has started
  const shouldHideCompletedSet = (chunk: GameChunk): boolean => {
    if (!chunk.isComplete) return false;

    // Find the next chunk
    const nextChunk = chunks.find(c => c.chunkNumber === chunk.chunkNumber + 1);
    if (!nextChunk) return true; // If no next chunk, hide completed ones

    // Check if the next chunk has started (has at least one game that's not pending or has a past date)
    const now = new Date();
    const nextChunkFirstGame = nextChunk.games[0];

    if (!nextChunkFirstGame?.date) return true; // If no date info, use old behavior

    const firstGameDate = new Date(nextChunkFirstGame.date);

    // Only hide if the next set's first game date has passed (or is today)
    return now >= firstGameDate;
  };

  // Show the sticky What-If bar only once the Season Progress box scrolls out of
  // view, so it never doubles up with the box itself.
  useEffect(() => {
    if (!whatIfMode) {
      setBoxOffscreen(false);
      return;
    }
    const el = progressBoxRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => setBoxOffscreen(!entry.isIntersecting),
      { threshold: 0 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [whatIfMode]);

  const scrollToProgressBox = () => {
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    progressBoxRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  };

  // Apply hypothetical results to chunks
  const getChunksWithHypotheticals = (): GameChunk[] => {
    if (!whatIfMode || hypotheticalResults.size === 0) {
      return chunks;
    }

    return chunks.map(chunk => ({
      ...chunk,
      games: chunk.games.map(game => {
        const hypothetical = hypotheticalResults.get(game.gameId || 0);
        return hypothetical || game;
      }),
      // Recalculate chunk totals
      wins: chunk.games.filter(g => {
        const hypo = hypotheticalResults.get(g.gameId || 0);
        return (hypo || g).outcome === 'W';
      }).length,
      otLosses: chunk.games.filter(g => {
        const hypo = hypotheticalResults.get(g.gameId || 0);
        return (hypo || g).outcome === 'OTL';
      }).length,
      losses: chunk.games.filter(g => {
        const hypo = hypotheticalResults.get(g.gameId || 0);
        return (hypo || g).outcome === 'L';
      }).length,
      points: chunk.games.reduce((sum, g) => {
        const hypo = hypotheticalResults.get(g.gameId || 0);
        return sum + (hypo || g).points;
      }, 0),
    }));
  };

  const handleGameClick = (gameId: number, currentGame: GameResult, outcome: 'W' | 'OTL' | 'L') => {
    if (!whatIfMode || currentGame.outcome !== 'PENDING') return;

    const whatIfSets = getWhatIfSets();
    if (whatIfSets.length === 0) return;

    // Only allow editing games in the What If sets (current set onward)
    const isInWhatIfSets = whatIfSets.some(set =>
      set.games.some(g => g.gameId === gameId)
    );
    if (!isInWhatIfSets) return;

    const currentHypo = hypotheticalResults.get(gameId);

    // If clicking the same outcome, remove the simulation
    if (currentHypo?.outcome === outcome) {
      setHypotheticalResults(prev => {
        const newMap = new Map(prev);
        newMap.delete(gameId);
        return newMap;
      });
      return;
    }

    // Set the new outcome
    const hypotheticalGame: GameResult = {
      ...currentGame,
      outcome: outcome,
      points: outcome === 'W' ? 2 : outcome === 'OTL' ? 1 : 0,
      sabresScore: outcome === 'W' ? 3 : outcome === 'OTL' ? 2 : 1,
      opponentScore: outcome === 'W' ? 2 : outcome === 'OTL' ? 3 : 3,
    };

    setHypotheticalResults(prev => {
      const newMap = new Map(prev);
      newMap.set(gameId, hypotheticalGame);
      return newMap;
    });
  };

  // Fetch the user's most recent save for this team when What If mode turns on,
  // to power the "load my last picks" prompt.
  useEffect(() => {
    if (!whatIfMode || !user) {
      setLatestSave(null);
      return;
    }
    let cancelled = false;
    fetchLatestWhatIfSave('nhl', team.id, season).then(save => {
      if (!cancelled) setLatestSave(save);
    });
    return () => { cancelled = true; };
  }, [whatIfMode, user, team.id, season]);

  // Snapshot the current What-If state as a save payload. Recomputes the stats
  // the same way the sticky bar does so the saved summary matches the screen.
  const buildWhatIfSubmission = (): WhatIfSubmission => {
    const hypos = [...hypotheticalResults.values()];
    const simStats = hypotheticalResults.size > 0
      ? calculateSeasonStats(getChunksWithHypotheticals(), totalGames)
      : stats;
    const picks = chunks.flatMap(chunk =>
      chunk.games
        .filter(g => g.gameId != null && hypotheticalResults.has(g.gameId))
        .map(g => {
          const hypo = hypotheticalResults.get(g.gameId!)!;
          return {
            gameId: g.gameId!,
            // GameResult dates are display-formatted MM/DD/YYYY; store ISO.
            date: normalizePickDate(g.date),
            opponentAbbrev: g.opponentAbbreviation || g.opponent,
            isHome: g.isHome,
            outcome: hypo.outcome as 'W' | 'OTL' | 'L',
          };
        })
    );
    const setsCovered = chunks
      .map(chunk => ({
        set: chunk.chunkNumber,
        picked: chunk.games.filter(g => g.gameId != null && hypotheticalResults.has(g.gameId)).length,
        of: chunk.games.length,
      }))
      .filter(s => s.picked > 0);
    return {
      sport: 'nhl',
      teamId: team.id,
      season,
      picks,
      summary: {
        gamesPicked: picks.length,
        record: `${hypos.filter(g => g.outcome === 'W').length}-${hypos.filter(g => g.outcome === 'L').length}-${hypos.filter(g => g.outcome === 'OTL').length}`,
        projectedPoints: simStats?.projectedPoints ?? 0,
        playoffOdds: whatIfProbability,
        totalPoints: simStats?.totalPoints ?? 0,
        gamesPlayed: stats?.gamesPlayed ?? 0,
        setsCovered,
      },
    };
  };

  const handleSaveClick = () => {
    if (hypotheticalResults.size === 0) return;
    if (!user) {
      setAuthOpen(true);
      return;
    }
    setSaveModalOpen(true);
  };

  // Re-apply a previous save: only games that are still pending and still inside
  // the editable What-If sets take effect; everything else silently drops.
  const handleRestorePicks = () => {
    if (!latestSave) return;
    const whatIfSets = getWhatIfSets();
    const editableIds = new Set(
      whatIfSets.flatMap(set => set.games.filter(g => g.outcome === 'PENDING').map(g => g.gameId))
    );
    const restored = new Map<number, GameResult>();
    for (const pick of latestSave.picks) {
      if (!editableIds.has(pick.gameId)) continue;
      const game = chunks.flatMap(c => c.games).find(g => g.gameId === pick.gameId);
      if (!game) continue;
      restored.set(pick.gameId, {
        ...game,
        outcome: pick.outcome,
        points: pick.outcome === 'W' ? 2 : pick.outcome === 'OTL' ? 1 : 0,
        sabresScore: pick.outcome === 'W' ? 3 : pick.outcome === 'OTL' ? 2 : 1,
        opponentScore: pick.outcome === 'W' ? 2 : 3,
      });
    }
    setHypotheticalResults(restored);
  };

  // Retry the initial load when it fails transiently. Preseason and completed
  // seasons don't poll (the schedule is frozen), so a single rate-limited first
  // fetch would otherwise leave the schedule blank until a manual reload.
  const MAX_INITIAL_RETRIES = 5;

  const loadData = async (retryAttempt = 0) => {
    setLoading(true);
    // The timer that scheduled this run (if any) has now fired — clear it so the
    // finally-block spinner check and cleanup see an accurate pending state.
    retryTimerRef.current = null;
    const scheduleRetry = () => {
      if (retryAttempt >= MAX_INITIAL_RETRIES) return false;
      const delay = Math.min(1500 * 2 ** retryAttempt, 12000);
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
      retryTimerRef.current = setTimeout(() => loadData(retryAttempt + 1), delay);
      return true;
    };
    try {
      const schedule = await fetchSabresSchedule(season, team.abbreviation, team.nhlId);

      // Only update if we got valid data (not empty array from error)
      if (schedule && schedule.length > 0) {
        const calculatedChunks = calculateChunks(schedule, totalGames);
        setChunks(calculatedChunks);
        hasDataRef.current = true;

        const seasonStats = calculateSeasonStats(calculatedChunks, totalGames);
        setStats(seasonStats);

        // Update refresh trigger to sync with TeamNav
        setRefreshTrigger(Date.now());
        setError(false);

        // Adjust polling interval based on live games (LIVE or CRIT state)
        const hasLiveGame = schedule.some(game => game.gameState === 'LIVE' || game.gameState === 'CRIT');
        const newInterval = hasLiveGame ? 15000 : 60000;

        // Only update if interval needs to change
        if (newInterval !== pollingIntervalRef.current) {
          setPollingInterval(newInterval);
        }
      } else {
        console.warn('Received empty schedule data, keeping existing data');
        // With no existing data this is an initial-load miss — retry before erroring.
        if (!hasDataRef.current && !scheduleRetry()) {
          setError(true);
        }
      }
    } catch (err) {
      if (isRateLimitError(err)) {
        // Transient NHL 429 — skip noisy logging and keep any existing data on screen
        console.warn('NHL rate-limited team schedule fetch — will retry');
      } else {
        console.error('Error loading data:', err);
      }
      // No existing data means the initial load failed — auto-retry (transient
      // rate-limit/timeout) instead of leaving a blank schedule with no recovery.
      // Only surface the error state once retries are exhausted, never blank.
      if (!hasDataRef.current && !scheduleRetry()) {
        setError(true);
      }
    } finally {
      // Keep the spinner up while a retry is pending so the schedule never
      // flashes blank between attempts.
      if (!retryTimerRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    // Reset all team-specific state when team changes. What If mode starts on
    // when arriving with ?whatif=1 (the account page's "Pick the {Team}"
    // button) — a window read, not useSearchParams, to avoid a Suspense
    // boundary on these ISR pages.
    // Keep the server-seeded schedule on the first run; only clear when the
    // team actually changes underneath a mounted tracker.
    if (seededRef.current) {
      seededRef.current = false;
    } else {
      setChunks([]);
      setStats(null);
    }
    setChunkStatsCache(new Map());
    setWhatIfMode(new URLSearchParams(window.location.search).get('whatif') === '1');
    setHypotheticalResults(new Map());
    setYearOverYearMode(false);
    setLastSeasonData(null);
    setError(false);
    setYearOverYearLoading(false);
    // Re-sync theme from localStorage for new team
    if (typeof window !== 'undefined') {
      setIsGoatMode(localStorage.getItem(`${team.id}-theme`) === 'goat');
    }

    loadData();

    const clearRetry = () => {
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };

    // No live polling when the season is complete or hasn't started yet — the
    // schedule is frozen (all final, or all future) so there's nothing to refresh.
    // Still clear any pending initial-load retry so it can't fire for a stale team.
    if (seasonComplete || isPreseason) return clearRetry;

    // Auto-refresh via a self-rescheduling timeout that reads the interval ref
    // each cycle — a setInterval would capture the initial 60s forever, so live
    // games never actually got the 15s cadence. The cancelled flag stops the
    // chain even if a fetch is in flight when the component unmounts.
    let cancelled = false;
    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    const poll = () => {
      pollTimer = setTimeout(async () => {
        if (cancelled) return;
        // Skip the fetch while the tab is hidden; keep the chain alive.
        if (document.visibilityState === 'visible') {
          await loadData();
        }
        if (!cancelled) poll();
      }, pollingIntervalRef.current);
    };
    poll();

    return () => {
      cancelled = true;
      if (pollTimer) clearTimeout(pollTimer);
      clearRetry();
    };
  }, [team, seasonComplete, isPreseason, season]); // REMOVED pollingInterval from dependencies

  // Separate effect to handle polling interval changes
  useEffect(() => {
    pollingIntervalRef.current = pollingInterval;
  }, [pollingInterval]);

  // Fetch game recap slug lookups (Sabres only, once on mount/team change)
  useEffect(() => {
    const fetchRecapLookups = async () => {
      if (team.id !== 'sabres') {
        setRecapSlugs(new Map());
        return;
      }

      try {
        const response = await fetch('/api/blog/posts?lookup=game-recap&team=sabres');
        if (response.ok) {
          const data = await response.json();
          const slugMap = new Map<number, string>();
          for (const [gameId, slug] of Object.entries(data.recaps || {})) {
            slugMap.set(Number(gameId), slug as string);
          }
          setRecapSlugs(slugMap);
        }
      } catch (err) {
        console.error('Error fetching recap lookups:', err);
      }
    };

    fetchRecapLookups();
  }, [team.id]);

  // Fetch last season comparison data when Year-over-Year mode is enabled
  useEffect(() => {
    const fetchLastSeasonData = async () => {
      if (yearOverYearMode && stats && stats.gamesPlayed > 0) {
        setYearOverYearLoading(true);
        try {
          const comparison = await fetchLastSeasonComparison(stats.gamesPlayed, team.abbreviation, team.nhlId);
          setLastSeasonData(comparison);
        } catch (err) {
          console.error('Error fetching year-over-year data:', err);
          setLastSeasonData(null);
        } finally {
          setYearOverYearLoading(false);
        }
      }
    };
    fetchLastSeasonData();
  }, [yearOverYearMode, stats?.gamesPlayed, team]);

  // Pre-calculate stats for all completed chunks so comparisons work even when chunks are hidden
  // WITH THROTTLING and CANCELLATION to avoid rate limiting
  const statsFetchIdRef = useRef(0);
  useEffect(() => {
    const THROTTLE_DELAY_MS = 5000; // 5 seconds between each chunk fetch
    const fetchId = ++statsFetchIdRef.current; // Unique ID for this run

    const calculateAllCompletedStats = async () => {
      const eligibleChunks = chunks.filter(chunk => {
        const hasPlayed = chunk.games.some(g => g.outcome !== 'PENDING');
        return chunk.isComplete && !chunkStatsCache.has(chunk.chunkNumber) && hasPlayed;
      });

      if (eligibleChunks.length === 0) return;

      console.log(`Stats fetch: ${eligibleChunks.length} chunks to process`);

      // Process chunks ONE AT A TIME with delays
      for (let i = 0; i < eligibleChunks.length; i++) {
        // Cancel if a newer effect has started
        if (fetchId !== statsFetchIdRef.current) {
          console.log('Stats fetch cancelled (superseded)');
          return;
        }

        const chunk = eligibleChunks[i];

        try {
          console.log(`Fetching stats for chunk ${i + 1} of ${eligibleChunks.length} (chunk #${chunk.chunkNumber})...`);
          const stats = await calculateChunkStats(chunk, team.nhlId);

          // Check again after async work
          if (fetchId !== statsFetchIdRef.current) return;

          if (stats) {
            handleStatsCalculated(chunk.chunkNumber, stats);
          }
        } catch (error) {
          console.error(`Error calculating stats for chunk ${chunk.chunkNumber}:`, error);
        }

        // Wait before processing next chunk (except for last one)
        if (i < eligibleChunks.length - 1) {
          await new Promise(resolve => setTimeout(resolve, THROTTLE_DELAY_MS));
        }
      }

      if (fetchId === statsFetchIdRef.current) {
        console.log('Completed stats fetch');
      }
    };

    // Skip the bulk pre-fetch once the season is complete: every set is
    // "complete" then, so this would fan out detailed-stats fetches for all
    // ~16 sets at once and exhaust the NHL API rate limit. ChunkCards still
    // fetch their own stats lazily when a set is expanded.
    if (!seasonComplete && !isPreseason && chunks.length > 0) {
      calculateAllCompletedStats();
    }

    return () => {
      // Increment to cancel the current run
      statsFetchIdRef.current++;
    };
    // Note: chunkStatsCache intentionally NOT in dependencies to avoid feedback loop
    // The filter inside checks the current cache state via closure
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chunks, team.nhlId, seasonComplete]);

  if (loading && chunks.length === 0) {
    return (
      <div className={`min-h-screen flex items-center justify-center ${
        isGoatMode
          ? `bg-gradient-to-b ${darkModeColors.backgroundGradient}`
          : 'bg-gradient-to-b from-sabres-navy to-sabres-blue'
      }`}>
        <div className="text-white text-2xl">Loading {team.name} data...</div>
      </div>
    );
  }

  if (error && chunks.length === 0) {
    return (
      <div className={`min-h-screen flex items-center justify-center ${
        isGoatMode
          ? `bg-gradient-to-b ${darkModeColors.backgroundGradient}`
          : 'bg-gradient-to-b from-sabres-navy to-sabres-blue'
      }`}>
        <div className="text-center p-6">
          <div className="text-white text-2xl mb-4">Failed to load {team.name} data</div>
          <button
            onClick={() => {
              setError(false);
              loadData();
            }}
            className="px-6 py-3 bg-white text-gray-900 font-semibold rounded-lg shadow-lg hover:bg-gray-100 transition-colors"
          >
            Tap to Retry
          </button>
        </div>
      </div>
    );
  }

  const logoUrl = isGoatMode && team.altLogo
    ? team.altLogo
    : team.logo;

  // Special cases: treat certain teams' dark mode as classic mode with custom colors
  const isNordiquesMode = team.id === 'avalanche' && isGoatMode;
  const isVintagePanthersMode = team.id === 'panthers' && isGoatMode;
  const isCoyotesMode = team.id === 'utah' && isGoatMode;
  const isVintageJetsMode = team.id === 'jets' && isGoatMode;
  const useClassicStyling = !isGoatMode || isNordiquesMode || isVintagePanthersMode || isCoyotesMode || isVintageJetsMode;

  // For special modes, create custom team colors using their palette
  const effectiveTeamColors = isNordiquesMode ? {
    primary: darkModeColors.accent, // Nordiques red
    secondary: darkModeColors.border, // Nordiques navy blue
    accent: darkModeColors.accent // Nordiques red
  } : isVintagePanthersMode ? {
    primary: team.colors.primary, // Panthers red
    secondary: team.colors.secondary, // Panthers navy blue
    accent: team.colors.accent // Panthers gold
  } : isCoyotesMode ? {
    primary: darkModeColors.accent, // Coyotes brick red
    secondary: darkModeColors.text, // Black text
    accent: darkModeColors.accent // Coyotes brick red
  } : isVintageJetsMode ? {
    primary: darkModeColors.border, // Thrashers navy blue
    secondary: darkModeColors.text, // Navy blue text
    accent: darkModeColors.accent // Thrashers red
  } : team.colors;

  // In season-complete mode this card replaces the live ProgressBar everywhere.
  const summaryCard = seasonComplete && seasonSummary ? (
    <SeasonComplete
      summary={seasonSummary}
      teamColors={effectiveTeamColors}
      darkModeColors={darkModeColors}
      isGoatMode={!useClassicStyling}
    />
  ) : null;

  // In next-season preview mode this card replaces the live ProgressBar: opener
  // countdown, schedule facts, and last season's finish as context. In What If
  // mode it is swapped for the live ProgressBar in preseason-sim mode (below).
  const preseasonCard = isPreseason && preseason ? (
    <PreseasonCard
      preseason={preseason}
      lastSeasonSummary={lastSeasonSummary}
      teamColors={effectiveTeamColors}
      darkModeColors={darkModeColors}
      isGoatMode={!useClassicStyling}
      teamName={team.name}
    />
  ) : null;

  // What If in preseason: the preview morphs into the real Season Progress box,
  // driven purely by the games the user simulates (all sets are editable).
  const preseasonSimBar = isPreseason ? (
    <ProgressBar
      stats={calculateSeasonStats(getChunksWithHypotheticals(), totalGames)}
      isGoatMode={!useClassicStyling}
      teamColors={effectiveTeamColors}
      darkModeColors={darkModeColors}
      teamId={team.id}
      teamName={`${team.city} ${team.name}`}
      teamAbbrev={team.abbreviation}
      preseasonSim={true}
      seasonLabel={seasonLabel}
      playoffFetchLoaded={true}
      showShareButton={false}
      onProbabilityComputed={setWhatIfProbability}
    />
  ) : null;

  // Summary values for the sticky What-If bar (mirrors the box's numbers).
  const whatIfHypos = [...hypotheticalResults.values()];
  const whatIfBarStats = whatIfMode
    ? (hypotheticalResults.size > 0 ? calculateSeasonStats(getChunksWithHypotheticals(), totalGames) : stats)
    : null;
  const whatIfBarRecord = `${whatIfHypos.filter(g => g.outcome === 'W').length}-${whatIfHypos.filter(g => g.outcome === 'L').length}-${whatIfHypos.filter(g => g.outcome === 'OTL').length}`;

  return (
    <div
      className={`min-h-screen ${
        useClassicStyling
          ? 'bg-gradient-to-br from-slate-50 to-blue-50'
          : `bg-gradient-to-br ${darkModeColors.backgroundGradient}`
      }`}
    >
    {/* Clinch Celebration — suppressed once the team is in the playoffs, and kept off during the playoff-fetch load to avoid a flash */}
    {!seasonComplete && !isPreseason && playoffFetchLoaded && playoffSeries.length === 0 && showConfetti && (
      <ClinchCelebration teamColors={effectiveTeamColors} />
    )}

    {/* Sticky What-If bar — follows the user down the page while simulating */}
    <WhatIfStickyBar
      show={whatIfMode && boxOffscreen && playoffSeries.length === 0}
      gamesSimulated={hypotheticalResults.size}
      record={whatIfBarRecord}
      projectedPoints={whatIfBarStats?.projectedPoints ?? 0}
      odds={whatIfProbability}
      totalPoints={whatIfBarStats?.totalPoints ?? 0}
      gamesPlayed={whatIfBarStats?.gamesPlayed ?? 0}
      totalGames={whatIfBarStats?.totalGames ?? totalGames}
      playoffTarget={whatIfBarStats?.playoffTarget ?? 0}
      projectionReady={(whatIfBarStats?.gamesPlayed ?? 0) > 0}
      onReset={() => setHypotheticalResults(new Map())}
      onSave={handleSaveClick}
      onJumpToBox={scrollToProgressBox}
      isGoatMode={!useClassicStyling}
      teamColors={effectiveTeamColors}
      darkModeColors={darkModeColors}
    />

    {/* Header */}
    <header
      className={`shadow-xl border-b-4 ${
        isGoatMode
          ? ''
          : ''
      }`}
      style={useClassicStyling ? {
        background: isVintagePanthersMode
          ? effectiveTeamColors.accent // Gold for vintage Panthers
          : isNordiquesMode
            ? darkModeColors.background // Nordiques powder blue (#5AB7E6)
            : isCoyotesMode
              ? darkModeColors.headerBackground || darkModeColors.background // Coyotes desert green
              : isVintageJetsMode
                ? darkModeColors.headerBackground || darkModeColors.border // Thrashers navy blue
                : team.colors.primary, // Standard template: use primary color (same for all teams including Sabres)
        borderBottomColor: isNordiquesMode ? darkModeColors.accent : isCoyotesMode ? darkModeColors.accent : isVintageJetsMode ? darkModeColors.accent : team.colors.secondary
      } : {
        backgroundColor: team.id === 'lightning' || team.id === 'penguins' ? '#FFFFFF' : darkModeColors.background,
        borderBottomColor: team.id === 'lightning' ? team.colors.primary : team.id === 'penguins' ? team.colors.secondary : darkModeColors.border
      }}
    >
      <div className="max-w-7xl mx-auto px-4 py-3 md:py-4">
        <div className="flex flex-col items-center text-center relative">
          {/* Team Navigation */}
          <div className="absolute left-0 top-0">
            <TeamNav currentTeamId={team.id} isGoatMode={isGoatMode} darkModeColors={darkModeColors} teamColors={team.colors} refreshTrigger={refreshTrigger} />
          </div>

          {/* Theme toggle + account entry (toggle sits left of the profile icon) */}
          <div className="absolute right-0 top-0 flex items-center gap-2 md:gap-3">
            <button
              onClick={toggleTheme}
              className={`relative inline-flex h-6 w-11 md:h-7 md:w-14 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2`}
              style={isGoatMode ? {
                backgroundColor: team.id === 'lightning' ? team.colors.primary : team.id === 'penguins' ? team.colors.primary : isVintageJetsMode ? '#C8102E' : darkModeColors.accent,
                boxShadow: `0 0 0 2px ${team.id === 'lightning' ? team.colors.primary : team.id === 'penguins' ? team.colors.primary : isVintageJetsMode ? '#C8102E' : darkModeColors.accent}`
              } : {
                backgroundColor: team.colors.accent,
                boxShadow: `0 0 0 2px ${team.colors.accent === '#FFFFFF' ? team.colors.secondary : 'rgba(255, 255, 255, 0.5)'}`
              }}
              role="switch"
              aria-checked={isGoatMode}
              title={isGoatMode ? 'Switch to Classic Mode' : 'Switch to Dark Mode'}
            >
              <span
                className={`inline-block h-4 w-4 md:h-5 md:w-5 transform rounded-full shadow-lg transition-transform ${
                  isGoatMode ? 'translate-x-6 md:translate-x-8' : 'translate-x-1'
                }`}
                style={!isGoatMode ? {
                  backgroundColor: team.colors.accent === '#FFFFFF' ? team.colors.secondary : '#FFFFFF',
                  border: team.colors.accent === '#FFFFFF' ? `2px solid ${team.colors.secondary}` : 'none'
                } : {
                  backgroundColor: '#FFFFFF',
                  border: team.id === 'lightning' || team.id === 'penguins' ? `2px solid ${team.colors.primary}` : 'none'
                }}
              />
            </button>
            <HeaderProfileIcon
              user={user}
              darkTint={isGoatMode && (team.id === 'lightning' || team.id === 'penguins') ? team.colors.primary : undefined}
            />
          </div>

          <button
            onClick={() => router.push('/')}
            className="hover:opacity-80 transition-opacity cursor-pointer focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 rounded-lg"
            title="Back to Home"
          >
            {team.id === 'lightning' && !isGoatMode ? (
              <div className="p-2 md:p-3 rounded-full bg-white mb-2 md:mb-3">
                <img
                  src={logoUrl}
                  alt={`${team.city} ${team.name} Logo`}
                  className="w-12 h-12 md:w-18 md:h-18"
                />
              </div>
            ) : team.id === 'lightning' && isGoatMode ? (
              <img
                src={logoUrl}
                alt={`${team.city} ${team.name} Logo`}
                className="h-16 md:h-24 mb-2 md:mb-3 w-auto"
              />
            ) : (team.id === 'canucks' && isGoatMode) ? (
              <img
                src={logoUrl}
                alt={`${team.city} ${team.name} Logo`}
                className="h-16 md:h-24 mb-2 md:mb-3 w-auto"
              />
            ) : (team.id === 'senators' && isGoatMode) ? (
              <img
                src={logoUrl}
                alt={`${team.city} ${team.name} Logo`}
                className="h-16 md:h-24 mb-2 md:mb-3 w-auto"
              />
            ) : (team.id === 'blackhawks' && isGoatMode) ? (
              <img
                src={logoUrl}
                alt={`${team.city} ${team.name} Logo`}
                className="h-16 md:h-24 mb-2 md:mb-3 w-auto"
              />
            ) : (team.id === 'penguins' && isGoatMode) ? (
              <img
                src={logoUrl}
                alt={`${team.city} ${team.name} Logo`}
                className="h-16 md:h-24 mb-2 md:mb-3 w-auto"
              />
            ) : (
              <div className="relative mb-2 md:mb-3">
                <img
                  src={logoUrl}
                  alt={`${team.city} ${team.name} Logo`}
                  className="w-16 h-16 md:w-24 md:h-24"
                />
                {team.id === 'sabres' && isGoatMode && (hasClinched || celebrateOverride) && (
                  <SteamEffect />
                )}
              </div>
            )}
          </button>
          <p
            className={`text-4xl md:text-6xl font-bold mb-2 tracking-wider ${
              (team.id === 'lightning' || team.id === 'penguins' || team.id === 'jets') && isGoatMode ? '' : 'text-white'
            }`}
            style={(team.id === 'lightning' || team.id === 'penguins') && isGoatMode ? {
              fontFamily: 'Bebas Neue, sans-serif',
              color: team.colors.primary
            } : isVintageJetsMode ? {
              fontFamily: 'Bebas Neue, sans-serif',
              color: '#041E42' // Navy blue
            } : { fontFamily: 'Bebas Neue, sans-serif' }}
          >
            {team.id === 'canadiens' && isGoatMode ? (
              <span className="relative inline-block">
                <span
                  className="absolute -top-5 md:-top-8 left-1/2 transform -translate-x-1/2 text-xl md:text-3xl -rotate-1 whitespace-nowrap"
                  style={{
                    fontFamily: 'Permanent Marker, cursive',
                    color: darkModeColors.accent
                  }}
                >
                  Les cinq de Lindy
                </span>
                <span style={{ textDecoration: 'line-through', textDecorationThickness: '3px' }}>
                  Lindy&apos;s Five
                </span>
              </span>
            ) : (
              "Lindy's Five"
            )}
          </p>
          <h1
            className={`text-xs md:text-2xl font-semibold mb-1 px-2 leading-tight sm:whitespace-nowrap`}
            style={isGoatMode ? { color: (team.id === 'lightning' || team.id === 'penguins') ? team.colors.primary : isVintageJetsMode ? '#041E42' : darkModeColors.accent } : { color: team.id === 'sabres' ? team.colors.accent : team.colors.secondary }}
          >
            {team.city} {team.name} Playoff Odds & Standings {seasonLabel}
          </h1>
          <p
            className={`text-xs md:text-base opacity-90 px-2 leading-tight ${
              (team.id === 'lightning' || team.id === 'penguins' || team.id === 'jets') && isGoatMode ? '' : 'text-white'
            }`}
            style={(team.id === 'lightning' || team.id === 'penguins') && isGoatMode ? { color: team.colors.primary } : isVintageJetsMode ? { color: '#041E42' } : undefined}
          >
            {seasonComplete && seasonSummary
              ? `${seasonSummary.seasonLabel} Season Complete • Final Results`
              : isPreseason
                ? `${seasonLabel} Season Preview • Schedule & 5-Game Sets`
                : '5-Game Set Analysis • Target: 6+ points per set'}
          </p>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
            <MerchCTA
              teamCity={team.city}
              teamName={team.name}
              sport="nhl"
              variant="compact"
              primaryColor={isGoatMode ? darkModeColors.accent : team.colors.accent}
              teamSlug={team.slug}
            />
            <Link
              href={`/nhl/${team.slug}/watch`}
              className="inline-flex items-center gap-1.5 rounded-full border border-current px-3 py-1.5 text-xs font-semibold shadow-sm transition-all hover:scale-105"
              style={{ color: (team.id === 'lightning' || team.id === 'penguins') && isGoatMode ? team.colors.primary : isVintageJetsMode ? '#041E42' : '#ffffff' }}
            >
              <Tv size={12} />
              How to Watch
            </Link>
          </div>
        </div>
      </div>
    </header>

    <main className="max-w-7xl mx-auto px-4 py-6">
      {/* Same-market NFL discovery strip — dismissible, gone forever once they try a pick page */}
      {NFL_BY_NHL_MARKET[team.id] && <PickTeamBanner teamIds={NFL_BY_NHL_MARKET[team.id]} />}

      {/* Progress Bar — in playoff mode we move this below PlayoffJourney (see that branch).
          Wrapped in a ref'd container so the sticky What-If bar knows when it scrolls off. */}
      <div ref={progressBoxRef}>
      {playoffSeries.length === 0 && (seasonComplete ? summaryCard : isPreseason ? (whatIfMode ? preseasonSimBar : preseasonCard) : (stats && (
        <ProgressBar
          onProbabilityComputed={setWhatIfProbability}
          stats={whatIfMode && hypotheticalResults.size > 0 ? calculateSeasonStats(getChunksWithHypotheticals(), totalGames) : stats}
          isGoatMode={!useClassicStyling}
          yearOverYearMode={yearOverYearMode}
          yearOverYearLoading={yearOverYearLoading}
          onYearOverYearToggle={() => setYearOverYearMode(!yearOverYearMode)}
          lastSeasonStats={yearOverYearMode && lastSeasonData ? {
            totalPoints: lastSeasonData.pointsLastYear,
            totalGames: stats.totalGames,
            gamesPlayed: stats.gamesPlayed,
            gamesRemaining: stats.gamesRemaining,
            currentPace: lastSeasonData.pointsLastYear / stats.gamesPlayed,
            projectedPoints: Math.round((lastSeasonData.pointsLastYear / stats.gamesPlayed) * stats.totalGames),
            playoffTarget: stats.playoffTarget,
            pointsAboveBelow: Math.round((lastSeasonData.pointsLastYear / stats.gamesPlayed) * stats.totalGames) - stats.playoffTarget
          } : undefined}
          teamColors={effectiveTeamColors}
          darkModeColors={darkModeColors}
          teamId={team.id}
          showShareButton={true}
          teamName={`${team.city} ${team.name}`}
          teamAbbrev={team.abbreviation}
          onClinchDetected={handleClinchDetected}
          celebrateOverride={celebrateOverride}
          inPlayoffs={playoffSeries.length > 0}
          playoffFetchLoaded={playoffFetchLoaded}
        />
      )))}
      </div>

      {/* Standings Card — shown above the set grid during regular season; moved below Playoff Journey during playoffs. Hidden once the season is complete (final standings live in the summary card) and in preseason (no games played yet, standings feed is empty). */}
      {!seasonComplete && !isPreseason && playoffSeries.length === 0 && (
        <StandingsCard
          teamAbbrev={team.abbreviation}
          isGoatMode={!useClassicStyling}
          teamColors={effectiveTeamColors}
          darkModeColors={darkModeColors}
        />
      )}


      {/* What If Mode Banner */}
      {whatIfMode && (
        <div
          className={`mt-4 mb-4 p-3 rounded-lg border-2`}
          style={isGoatMode ? {
            backgroundColor: `${darkModeColors.accent}20`,
            borderColor: darkModeColors.accent,
            color: darkModeColors.accent
          } : {
            backgroundColor: `${team.colors.primary}15`,
            borderColor: team.colors.primary,
            color: team.colors.primary
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-col md:flex-row md:items-center gap-1 md:gap-2 flex-1 min-w-0">
              <span className="font-semibold text-sm md:text-base">What If Mode Active</span>
              <span className="text-xs md:text-sm opacity-80"><span className="hidden md:inline">- </span>{isPreseason ? 'Click any game to simulate the whole season' : 'Click any pending game to simulate the rest of the season'}</span>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              {hypotheticalResults.size > 0 && (
                <button
                  onClick={handleSaveClick}
                  className={`px-3 py-1 rounded text-sm font-semibold transition-all whitespace-nowrap text-white`}
                  style={isGoatMode ? {
                    backgroundColor: darkModeColors.accent,
                  } : {
                    backgroundColor: team.colors.primary,
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.opacity = '0.9';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.opacity = '1';
                  }}
                >
                  Save Picks
                </button>
              )}
              <button
                onClick={() => {
                  setHypotheticalResults(new Map());
                }}
                className={`px-3 py-1 rounded text-sm font-semibold transition-all whitespace-nowrap border-2`}
                style={isGoatMode ? {
                  borderColor: darkModeColors.accent,
                  color: darkModeColors.accent,
                } : {
                  borderColor: team.colors.primary,
                  color: team.colors.primary,
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.opacity = '0.8';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.opacity = '1';
                }}
              >
                Reset
              </button>
            </div>
          </div>
          {/* Restore prompt: signed-in user with a previous save and a clean slate */}
          {latestSave && hypotheticalResults.size === 0 && (
            <div className="mt-2 pt-2 border-t border-current/20 flex items-center justify-between gap-2 text-xs md:text-sm">
              <span className="opacity-80 min-w-0 truncate">
                You saved picks on {new Date(`${latestSave.savedDate}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}{latestSave.label ? ` — “${latestSave.label}”` : ''} ({latestSave.summary.gamesPicked} games, {latestSave.summary.record})
              </span>
              <button
                onClick={handleRestorePicks}
                className="font-bold underline whitespace-nowrap hover:opacity-80"
              >
                Load my last picks
              </button>
            </div>
          )}
          {user && (
            <div className="mt-1.5 text-xs opacity-70">
              <Link href="/account?tab=picks" className="underline hover:opacity-80">My Picks</Link>
            </div>
          )}
        </div>
      )}

      {/* Playoff Journey: when the team is in the playoffs, replace the set grid with stacked series cards */}
      {playoffSeries.length > 0 ? (
        <>
          {summaryCard}
          <PlayoffJourney
            series={playoffSeries}
            teamAbbrev={team.abbreviation}
            teamName={team.name}
            teamLogo={team.logo}
            teamColors={effectiveTeamColors}
            darkModeColors={darkModeColors}
            isGoatMode={!useClassicStyling}
            cupOdds={teamCupOdds}
            cupOddsRank={cupOddsRank}
          />
          {!seasonComplete && stats && (
            <ProgressBar
              stats={stats}
              isGoatMode={!useClassicStyling}
              yearOverYearMode={yearOverYearMode}
              yearOverYearLoading={yearOverYearLoading}
              onYearOverYearToggle={() => setYearOverYearMode(!yearOverYearMode)}
              lastSeasonStats={yearOverYearMode && lastSeasonData ? {
                totalPoints: lastSeasonData.pointsLastYear,
                totalGames: stats.totalGames,
                gamesPlayed: stats.gamesPlayed,
                gamesRemaining: stats.gamesRemaining,
                currentPace: lastSeasonData.pointsLastYear / stats.gamesPlayed,
                projectedPoints: Math.round((lastSeasonData.pointsLastYear / stats.gamesPlayed) * stats.totalGames),
                playoffTarget: stats.playoffTarget,
                pointsAboveBelow: Math.round((lastSeasonData.pointsLastYear / stats.gamesPlayed) * stats.totalGames) - stats.playoffTarget
              } : undefined}
              teamColors={effectiveTeamColors}
              darkModeColors={darkModeColors}
              teamId={team.id}
              showShareButton={true}
              teamName={`${team.city} ${team.name}`}
              teamAbbrev={team.abbreviation}
              onClinchDetected={handleClinchDetected}
              celebrateOverride={celebrateOverride}
              inPlayoffs={true}
              playoffFetchLoaded={playoffFetchLoaded}
            />
          )}
          <StandingsCard
            teamAbbrev={team.abbreviation}
            isGoatMode={!useClassicStyling}
            teamColors={effectiveTeamColors}
            darkModeColors={darkModeColors}
          />
        </>
      ) : (
      <div className={`mb-4 ${whatIfMode ? '' : 'mt-4'}`}>
        {/* Inline signup: a team's recap list is where the gear and ticket offers live */}
        {!whatIfMode && (
          <div className="mb-4">
            <NewsletterSignup
              teams={[team.slug]}
              variant="compact"
              source="team-inline"
              teamDisplayName={team.name}
              primaryColor={team.colors.primary}
              accentColor={team.colors.accent}
              hideIfSubscribed
            />
          </div>
        )}
        <div className="flex justify-between items-center mb-3 gap-2">
          <h2
            className={`text-lg md:text-2xl font-bold ${
              isGoatMode && !isNordiquesMode ? 'text-white' : ''
            }`}
            style={
              useClassicStyling && effectiveTeamColors.secondary.toUpperCase() !== '#FFFFFF'
                ? { color: effectiveTeamColors.secondary }
                : useClassicStyling
                  ? { color: '#111827' } // gray-900
                  : undefined
            }
          >
            Game Sets
          </h2>
          {!seasonComplete && (
          <div className="flex items-center gap-1.5 md:gap-3">
            {/* What If Toggle — available live and in the preseason preview */}
            <div className="flex items-center gap-1.5 md:gap-2">
              <span
                className={`text-xs md:text-sm font-semibold ${
                  whatIfMode
                    ? ''
                    : isGoatMode ? 'text-zinc-400' : 'text-gray-500'
                }`}
                style={whatIfMode ? (isGoatMode ? { color: darkModeColors.accent } : { color: team.colors.primary }) : undefined}
              >
                What If
              </span>
              <button
                onClick={() => {
                  setWhatIfMode(!whatIfMode);
                  if (whatIfMode) {
                    setHypotheticalResults(new Map());
                  }
                }}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 ${
                  whatIfMode
                    ? ''
                    : isGoatMode
                      ? 'bg-zinc-700'
                      : 'bg-gray-400'
                }`}
                style={whatIfMode ? (isGoatMode ? {
                  backgroundColor: darkModeColors.accent,
                  boxShadow: `0 0 0 2px ${darkModeColors.accent}`
                } : {
                  backgroundColor: team.colors.primary,
                  boxShadow: `0 0 0 2px ${team.colors.primary}`
                }) : undefined}
                role="switch"
                aria-checked={whatIfMode}
                title={whatIfMode ? 'Turn off What If Mode' : 'Turn on What If Mode'}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-lg transition-transform ${
                    whatIfMode ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* Hide Completed Button — pointless in preseason (nothing completed yet) */}
            {!isPreseason && (
            <button
              onClick={() => setHideCompleted(!hideCompleted)}
              className={`px-2 md:px-4 py-1.5 md:py-2 rounded-md text-xs md:text-sm font-semibold transition-all whitespace-nowrap ${
                hideCompleted
                  ? ''
                  : isGoatMode
                    ? 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                    : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
              }`}
              style={hideCompleted ? (isGoatMode ? {
                backgroundColor: darkModeColors.accent,
                color: darkModeColors.accent === '#FFFFFF' ? '#002868' : '#FFFFFF'
              } : {
                backgroundColor: team.colors.primary,
                color: '#FFFFFF'
              }) : undefined}
            >
              <span className="hidden sm:inline">{hideCompleted ? 'Show All Sets' : 'Hide Completed Sets'}</span>
              <span className="sm:hidden">{hideCompleted ? 'Show All' : 'Hide Done'}</span>
            </button>
            )}
          </div>
          )}
        </div>
        <div className="grid grid-cols-1 gap-4">
          {chunks
            .filter(chunk => seasonComplete || !hideCompleted || !shouldHideCompletedSet(chunk))
            .map((chunk) => {
              // Find the previous chunk (by chunk number, not filtered index)
              const previousChunk = chunks.find(c => c.chunkNumber === chunk.chunkNumber - 1);
              const previousChunkStats = previousChunk
                ? chunkStatsCache.get(previousChunk.chunkNumber)
                : undefined;

              const whatIfSets = getWhatIfSets();
              const isWhatIfSet = whatIfSets.some(set => set.chunkNumber === chunk.chunkNumber);

              return (
                <ChunkCard
                  key={chunk.chunkNumber}
                  chunk={chunk}
                  isGoatMode={!useClassicStyling}
                  previousChunkStats={previousChunkStats}
                  onStatsCalculated={handleStatsCalculated}
                  whatIfMode={!seasonComplete && whatIfMode && isWhatIfSet}
                  onGameClick={handleGameClick}
                  hypotheticalResults={hypotheticalResults}
                  teamId={team.nhlId}
                  teamAbbreviation={team.abbreviation}
                  teamColors={effectiveTeamColors}
                  darkModeColors={darkModeColors}
                  recapSlugs={recapSlugs}
                />
              );
            })}
        </div>
      </div>
      )}

      {/* Server-rendered season summary + division standings (SEO content) */}
      {serverSummary}

      {faq && faq.length > 0 && (
        <section className="mt-6 rounded-2xl border-2 border-gray-200 bg-white p-4 shadow-xl md:p-6">
          <h2 className="mb-3 text-lg font-bold md:text-2xl" style={{ color: team.colors.primary }}>
            {team.name} Playoff FAQ
          </h2>
          <dl className="space-y-3">
            {faq.map((item) => (
              <div key={item.q}>
                <dt className="text-sm font-semibold text-gray-900">{item.q}</dt>
                <dd className="mt-1 text-sm leading-relaxed text-gray-700">{item.a}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <div className="mt-8 max-w-2xl mx-auto flex flex-col gap-4">
        {/* Same-market NFL cross-promo — first slot while football season is the fresher draw */}
        {NFL_BY_NHL_MARKET[team.id] && <PickTeamPromo teamIds={NFL_BY_NHL_MARKET[team.id]} />}
        <GamePromo sport="nhl" />
      </div>

      {/* Footer */}
      <footer className={`text-center text-sm mt-8 pb-8 ${
        isGoatMode ? 'text-zinc-400' : 'text-gray-500'
      }`}>
        <p className="text-xs mb-2">
          Data provided by NHL API | Updates automatically every minute
        </p>
        {TICKET_AFFILIATE_ACTIVE && (
          <p className="text-xs mb-2">
            We may earn a commission from ticket purchases made through our affiliate links.
          </p>
        )}
        <p className="text-xs">
          &copy; {new Date().getFullYear()} JRR Apps. All rights reserved.
        </p>
      </footer>
    </main>

    {/* Saved-picks flow: sign in (shared opt-in account), then confirm the snapshot */}
    {authOpen && (
      <AuthModal
        initialMode="signup"
        reason="Create a free account to save your What-If picks and track your predictions over time."
        defaultFavoriteTeam={team.id}
        onClose={() => setAuthOpen(false)}
        onSuccess={(u) => {
          setUser(u);
          setAuthOpen(false);
          setSaveModalOpen(true);
        }}
      />
    )}
    {saveModalOpen && (
      <SavePicksModal
        onClose={() => setSaveModalOpen(false)}
        submission={buildWhatIfSubmission()}
        teamName={team.name}
        totalGames={totalGames}
      />
    )}
    </div>
  );
}
