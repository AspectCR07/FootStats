// Turns ESPN's responses into the small shapes the site uses.
import { competitionById, competitionBySlug } from './competitions.js';

const OFF = /CANCEL|POSTPONED|ABANDONED|SUSPENDED|FORFEIT/;
const num = (v) => {
  const n = Number(v?.value ?? v?.displayValue ?? v);
  return Number.isFinite(n) ? n : null;
};
const statMap = (stats = []) => Object.fromEntries(stats.map((s) => [s.name, s.displayValue ?? s.value]));
const hex = (c) => (/^[0-9a-f]{6}$/i.test(c || '') ? `#${c.toLowerCase()}` : null);

export function crest(url) {
  const path = /^https:\/\/a\.espncdn\.com(\/i\/.+\.png)/.exec(url || '')?.[1];
  return path ? `https://a.espncdn.com/combiner/i?img=${path}&h=160&w=160` : url || null;
}

export function team(t = {}) {
  return {
    id: String(t.id ?? ''),
    name: t.displayName || t.name || 'To be decided',
    short: t.shortDisplayName || t.displayName || t.name || 'TBD',
    abbr: t.abbreviation || (t.displayName || '?').slice(0, 3).toUpperCase(),
    logo: crest(t.logo || t.logos?.[0]?.href),
    color: hex(t.color),
    altColor: hex(t.alternateColor),
  };
}

export function status(s = {}) {
  const type = s.type || {};
  const off = OFF.test(type.name || '');
  return {
    state: off ? 'off' : type.state || 'pre',
    label: off ? type.description : type.shortDetail || type.detail || type.description || '',
    clock: s.displayClock || null,
    minute: Number.isFinite(s.clock) ? Math.floor(s.clock / 60) : null,
    halfTime: type.name === 'STATUS_HALFTIME',
  };
}

function competition(event, comp) {
  const id = event.league?.id || /~l:(\d+)/.exec(event.uid || '')?.[1];
  const known = competitionById(id);
  const [noteName, ...rest] = (comp.altGameNote || '').split(', ');
  return {
    id: id || null,
    slug: known?.slug || null,
    name: known?.name || event.league?.name || noteName || 'Other matches',
    logo: known?.logo || null,
    logoDark: known?.logoDark || null,
    rank: known?.rank ?? 999,
    round: rest.join(', ') || null,
  };
}

function side(c = {}, state) {
  const started = state === 'in' || state === 'post';
  return {
    ...team(c.team),
    score: started ? num(c.score) : null,
    shootout: num(c.shootoutScore ?? c.score?.shootoutScore),
    winner: Boolean(c.winner),
    form: c.form || c.team?.form || null,
  };
}

export function match(event) {
  const comp = event.competitions?.[0] || {};
  const st = status(comp.status || event.status);
  const home = comp.competitors?.find((c) => c.homeAway === 'home') || comp.competitors?.[0];
  const away = comp.competitors?.find((c) => c.homeAway === 'away') || comp.competitors?.[1];
  const sideOf = (id) => (String(id) === String(home?.team?.id ?? home?.id) ? 'home' : 'away');
  return {
    id: String(event.id),
    date: event.date,
    timeKnown: comp.timeValid !== false,
    ...st,
    competition: competition(event, comp),
    venue: comp.venue?.fullName || null,
    home: side(home, st.state),
    away: side(away, st.state),
    events: (comp.details || [])
      .filter((d) => (d.scoringPlay || d.redCard) && !d.shootout)
      .map((d) => ({
        type: d.redCard ? 'red' : d.ownGoal ? 'own-goal' : d.penaltyKick ? 'penalty' : 'goal',
        clock: d.clock?.displayValue || '',
        minute: Math.ceil((d.clock?.value || 0) / 60),
        side: sideOf(d.team?.id),
        player: d.athletesInvolved?.[0]?.shortName || d.athletesInvolved?.[0]?.displayName || null,
      })),
  };
}

export function standings(data) {
  const season = data.children?.[0]?.standings;
  return {
    season: season?.season ?? null,
    seasonName: season?.seasonDisplayName || null,
    groups: (data.children || []).map((g) => ({
      name: g.name,
      rows: (g.standings?.entries || []).map((e) => {
        const s = statMap(e.stats);
        const n = (k) => num(s[k]) ?? 0;
        return {
          team: team(e.team),
          rank: n('rank'),
          played: n('gamesPlayed'),
          won: n('wins'),
          drawn: n('ties'),
          lost: n('losses'),
          goalsFor: n('pointsFor'),
          goalsAgainst: n('pointsAgainst'),
          goalDifference: n('pointsFor') - n('pointsAgainst'),
          points: n('points'),
          deducted: n('deductions'),
          zone: e.note ? { name: e.note.description, color: e.note.color } : null,
        };
      }).sort((a, b) => a.rank - b.rank),
    })),
  };
}

export function leaders(data) {
  const list = (name) => (data.stats?.find((s) => s.name === name)?.leaders || []).map((l) => ({
    id: String(l.athlete?.id),
    name: l.athlete?.displayName,
    team: l.athlete?.team ? team(l.athlete.team) : null,
    value: num(l.value) ?? 0,
    played: num(/M(?:atches)?:\s*(\d+)/.exec(l.shortDisplayValue || l.displayValue || '')?.[1]),
  }));
  return { goals: list('goalsLeaders'), assists: list('assistsLeaders') };
}

export function article(a) {
  return {
    id: String(a.id),
    headline: a.headline,
    summary: a.description || '',
    published: a.published || a.lastModified,
    image: a.images?.[0]?.url || null,
    url: a.links?.web?.href || null,
  };
}

const EVENT_TYPES = [
  [/delay/, 'other'],
  [/own-goal/, 'own-goal'], [/penalty---(scored)|penalty-goal/, 'penalty'], [/penalty/, 'penalty-missed'],
  [/^goal/, 'goal'], [/red-card|second-yellow/, 'red'], [/yellow/, 'yellow'],
  [/substitution/, 'sub'], [/halftime|start-|end-|kickoff|full/, 'period'], [/var/, 'var'],
];

export function eventType(k) {
  const raw = k.type?.type || '';
  if (k.scoringPlay && !/own-goal|penalty/.test(raw)) return 'goal';
  return EVENT_TYPES.find(([re]) => re.test(raw))?.[1] || 'other';
}

const MATCH_STATS = [
  ['possessionPct', 'Possession', '%'], ['totalShots', 'Shots'], ['shotsOnTarget', 'Shots on target'],
  ['blockedShots', 'Blocked shots'], ['wonCorners', 'Corners'], ['offsides', 'Offsides'],
  ['totalPasses', 'Passes'], ['accuratePasses', 'Accurate passes'], ['totalCrosses', 'Crosses'],
  ['totalTackles', 'Tackles'], ['interceptions', 'Interceptions'], ['totalClearance', 'Clearances'],
  ['saves', 'Saves'], ['foulsCommitted', 'Fouls'], ['yellowCards', 'Yellow cards'], ['redCards', 'Red cards'],
];

function lineup(r) {
  if (!r?.roster?.length) return null;
  const players = r.roster.map((p) => {
    const s = statMap(p.stats);
    return {
      id: String(p.athlete?.id || ''),
      name: p.athlete?.displayName,
      short: p.athlete?.lastName || p.athlete?.shortName || p.athlete?.displayName,
      number: p.jersey || '',
      position: p.position?.abbreviation || '',
      starter: Boolean(p.starter),
      subbedIn: Boolean(p.subbedIn?.didSub ?? p.subbedIn),
      subbedOut: Boolean(p.subbedOut?.didSub ?? p.subbedOut),
      goals: num(s.totalGoals) || 0,
      yellow: num(s.yellowCards) || 0,
      red: num(s.redCards) || 0,
    };
  });
  return {
    formation: r.formation || null,
    starters: players.filter((p) => p.starter),
    bench: players.filter((p) => !p.starter),
  };
}

export function matchDetail(d) {
  const comp = d.header.competitions[0];
  const base = match({ ...d.header, date: comp.date, competitions: [{ ...comp, details: [] }] });
  const ids = { [base.home.id]: 'home', [base.away.id]: 'away' };
  const box = Object.fromEntries((d.boxscore?.teams || []).map((t) => [ids[t.team?.id], statMap(t.statistics)]));
  const roster = (which) => lineup(d.rosters?.find((r) => r.homeAway === which));
  const names = { [d.header.competitions[0].competitors[0]?.team?.displayName]: ids[comp.competitors[0]?.team?.id],
    [d.header.competitions[0].competitors[1]?.team?.displayName]: ids[comp.competitors[1]?.team?.id] };

  const events = (d.keyEvents || []).map((k) => ({
    id: String(k.id),
    type: eventType(k),
    clock: k.clock?.displayValue || '',
    minute: Math.ceil((k.clock?.value || 0) / 60),
    side: ids[k.team?.id] || names[k.team?.displayName] || null,
    shootout: Boolean(k.shootout),
    text: k.text || k.type?.text || '',
    players: (k.participants || []).map((p) => ({ id: String(p.athlete?.id || ''), name: p.athlete?.displayName })),
  })).filter((e) => e.type !== 'other');

  return {
    ...base,
    venue: d.gameInfo?.venue?.fullName || base.venue,
    city: d.gameInfo?.venue?.address?.city || null,
    attendance: d.gameInfo?.attendance || null,
    events,
    stats: MATCH_STATS.flatMap(([key, label, unit = '']) => {
      const home = num(box.home?.[key]);
      const away = num(box.away?.[key]);
      return home === null || away === null ? [] : [{ key, label, unit, home, away }];
    }),
    lineups: { home: roster('home'), away: roster('away') },
    commentary: (d.commentary || []).map((c) => ({
      n: c.sequence,
      clock: c.time?.displayValue || '',
      text: c.text,
      type: c.play ? eventType(c.play) : 'other',
    })).reverse(),
    form: Object.fromEntries((d.lastFiveGames || []).map((f) => [ids[f.team?.id], (f.events || []).map((e) => ({
      id: String(e.id), date: e.gameDate, result: e.gameResult, score: `${e.homeTeamScore}-${e.awayTeamScore}`,
      home: String(e.homeTeamId) === String(f.team.id), opponent: e.opponent?.displayName, logo: crest(e.opponentLogo),
    }))])),
    meetings: (d.seasonseries?.[0]?.events || []).filter((e) => String(e.id) !== base.id).map((e) => {
      const at = (w) => {
        const c = e.competitors.find((x) => x.homeAway === w);
        return { ...team(c?.team), score: num(c?.score) };
      };
      return { id: String(e.id), date: e.date, home: at('home'), away: at('away') };
    }),
  };
}

export function squadPlayer(a) {
  const s = Object.fromEntries((a.statistics?.splits?.categories || []).flatMap((c) => c.stats.map((x) => [x.name, x.value])));
  return {
    id: String(a.id),
    name: a.displayName,
    number: a.jersey || '',
    position: a.position?.displayName || 'Other',
    age: a.age ?? null,
    country: a.citizenship || null,
    flag: crest(a.flag?.href),
    played: s.appearances ?? 0,
    goals: s.totalGoals ?? 0,
    assists: s.goalAssists ?? 0,
    yellow: s.yellowCards ?? 0,
    red: s.redCards ?? 0,
    saves: s.saves ?? 0,
  };
}

export const metricHeight = (h) => { const m = /^(\d+)'\s*(\d+)/.exec(h || ''); return m ? `${Math.round((m[1] * 12 + +m[2]) * 2.54)} cm` : h || null; };
export const metricWeight = (w) => { const m = /^(\d+)\s*lbs/.exec(w || ''); return m ? `${Math.round(m[1] * 0.45359237)} kg` : w || null; };
/** "2018-CURRENT, 2022-2022" becomes "2018 to now, 2022". */
export const years = (s = '') => s.replace(/(\d{4})-(\d{4}|CURRENT)/gi, (_, a, b) => (a === b ? a : `${a} to ${/current/i.test(b) ? 'now' : b}`));

export function player(profile, overview, bio) {
  const a = profile.athlete;
  const st = overview?.statistics;
  const log = overview?.gameLog;
  const logStats = log?.statistics?.[0];
  const logNames = logStats?.names || [];
  return {
    id: String(a.id),
    name: a.displayName,
    number: a.jersey || null,
    position: a.position?.displayName || null,
    team: a.team ? team(a.team) : null,
    age: a.age ?? null,
    born: a.dateOfBirth || a.displayDOB || null,
    height: metricHeight(a.displayHeight),
    weight: metricWeight(a.displayWeight),
    country: a.citizenship || null,
    flag: crest(a.flag?.href),
    photo: a.headshot?.href || null,
    active: a.active !== false,
    seasons: (st?.splits || []).map((s) => {
      const v = Object.fromEntries(st.names.map((n, i) => [n, num(s.stats[i])]));
      return {
        competition: s.displayName, slug: competitionBySlug(s.leagueSlug)?.slug || null, teamId: s.teamId,
        starts: v.starts, goals: v.totalGoals, assists: v.goalAssists, shots: v.totalShots,
        onTarget: v.shotsOnTarget, yellow: v.yellowCards, red: v.redCards,
      };
    }),
    recent: (logStats?.events || []).flatMap((e) => {
      const g = log.events?.[e.eventId];
      if (!g) return [];
      const v = Object.fromEntries(logNames.map((n, i) => [n, e.stats[i]]));
      return [{
        id: String(g.id), date: g.gameDate, competition: g.leagueShortName || g.leagueName,
        opponent: g.opponent?.displayName, opponentLogo: crest(g.opponent?.logo || g.opponent?.logos?.[0]?.href),
        home: g.atVs !== '@', result: g.gameResult, score: `${g.homeTeamScore}-${g.awayTeamScore}`,
        role: v.appearances, goals: num(v.totalGoals) || 0, assists: num(v.goalAssists) || 0, shots: num(v.totalShots) || 0,
      }];
    }).sort((x, y) => y.date.localeCompare(x.date)),
    history: (bio?.teamHistory || []).map((t) => ({ id: String(t.id), name: t.displayName, logo: crest(t.logo), seasons: years(t.seasons) })),
  };
}

/** Running points per team, by matches played, from finished matches. */
export function pointsRace(matches, rows, top = 5) {
  const done = matches.filter((m) => m.state === 'post' && m.home.score !== null && m.away.score !== null)
    .sort((a, b) => a.date.localeCompare(b.date));
  const running = new Map();
  const add = (id, pts) => {
    if (!running.has(id)) running.set(id, [0]);
    const list = running.get(id);
    list.push(list.at(-1) + pts);
  };
  let goals = 0, homeWins = 0, awayWins = 0;
  const cleanSheets = new Map();
  const sheet = (t) => cleanSheets.set(t.id, { team: t, value: (cleanSheets.get(t.id)?.value || 0) + 1 });
  let biggest = null;
  for (const m of done) {
    const diff = m.home.score - m.away.score;
    add(m.home.id, diff > 0 ? 3 : diff ? 0 : 1);
    add(m.away.id, diff < 0 ? 3 : diff ? 0 : 1);
    goals += m.home.score + m.away.score;
    if (diff > 0) homeWins++;
    if (diff < 0) awayWins++;
    if (!m.away.score) sheet(m.home);
    if (!m.home.score) sheet(m.away);
    if (!biggest || Math.abs(diff) > Math.abs(biggest.home.score - biggest.away.score)) biggest = m;
  }
  const series = rows.slice(0, top).map((r) => ({ team: r.team, points: running.get(r.team.id) || [0] }));
  // Split seasons and points deductions make a simple running total wrong, so
  // the chart is only offered when it agrees with the official table.
  const agrees = series.length > 1 && done.length > 0 && rows.slice(0, top).every((r, i) =>
    series[i].points.at(-1) === r.points && series[i].points.length - 1 === r.played);
  return {
    series: agrees ? series : [],
    summary: done.length ? {
      played: done.length, goals, homeWins, awayWins, draws: done.length - homeWins - awayWins,
      biggest, cleanSheets: [...cleanSheets.values()].sort((a, b) => b.value - a.value).slice(0, 5),
    } : null,
  };
}
