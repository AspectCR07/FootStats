// Player photos and club background from TheSportsDB. Optional extras: any
// failure here returns null and the page simply leaves the section out.
import { cache, HOUR, DAY } from './cache.js';
import { getJson } from './http.js';
import { tokens } from './coaches.js';

const url = (path) => `https://www.thesportsdb.com/api/v1/json/${process.env.SPORTSDB_KEY || '123'}/${path}`;
const quiet = (key, load) => cache.get(key, (v) => (v ? 3 * DAY : 6 * HOUR), load).catch(() => null);
const sameWords = (a, b) => [...tokens(a)].some((w) => tokens(b).has(w));

export const firstSentence = (text) => /^[\s\S]{40,400}?\p{Ll}{3,}\)?\.(?=\s|$)/u.exec((text || '').trim())?.[0].replace(/\s+/g, ' ') || null;

export const playerPhoto = (player) => quiet(`photo:${player.id}`, async () => {
  const found = (await getJson(url(`searchplayers.php?p=${encodeURIComponent(player.name)}`))).player || [];
  const hit = found.find((p) => p.strSport === 'Soccer' && player.team && p.strTeam && sameWords(p.strTeam, player.team.name));
  return hit ? { photo: hit.strCutout || hit.strThumb || null, cutout: Boolean(hit.strCutout) } : null;
});

/** For past players, whose listed team is no guide: match the exact birthday. */
export const legendPhoto = (person) => quiet(`photo:${person.id}`, async () => {
  const found = (await getJson(url(`searchplayers.php?p=${encodeURIComponent(person.name)}`))).player || [];
  const hit = found.find((p) => p.strSport === 'Soccer' && person.born && p.dateBorn === person.born);
  return hit?.strCutout ? { photo: hit.strCutout, cutout: true } : null;
});

export const club = (team) => quiet(`club:${team.id}`, async () => {
  const found = (await getJson(url(`searchteams.php?t=${encodeURIComponent(team.name)}`))).teams || [];
  const hit = found.find((t) => t.idESPN === team.id);
  return hit ? {
    stadium: hit.strStadium || null,
    location: hit.strLocation || null,
    website: hit.strWebsite ? `https://${hit.strWebsite.replace(/^https?:\/\//, '')}` : null,
    // Only the opening sentence: later ones count trophies and go out of date.
    about: firstSentence(hit.strDescriptionEN),
  } : null;
});
