// slug and id are ESPN's; wikidata is the league item used to look up coaches.
// type "cup" means knockout only, so there is no table.
export const COMPETITIONS = [
  { slug: 'eng.1', id: '700', name: 'Premier League', area: 'England', logo: 23, wikidata: 'Q9448' },
  { slug: 'esp.1', id: '740', name: 'LALIGA', area: 'Spain', logo: 15, wikidata: 'Q324867' },
  { slug: 'ger.1', id: '720', name: 'Bundesliga', area: 'Germany', logo: 10, wikidata: 'Q82595' },
  { slug: 'ita.1', id: '730', name: 'Serie A', area: 'Italy', logo: 12, wikidata: 'Q15804' },
  { slug: 'fra.1', id: '710', name: 'Ligue 1', area: 'France', logo: 9, wikidata: 'Q13394' },
  { slug: 'uefa.champions', id: '775', name: 'Champions League', area: 'Europe', logo: 2 },
  { slug: 'uefa.europa', id: '776', name: 'Europa League', area: 'Europe', logo: 2310 },
  { slug: 'uefa.europa.conf', id: '20296', name: 'Conference League', area: 'Europe', logo: 20296 },
  { slug: 'fifa.world', id: '606', name: 'World Cup', area: 'International', logo: 4 },
  { slug: 'uefa.nations', id: '2395', name: 'Nations League', area: 'International', logo: 2395 },
  { slug: 'eng.fa', id: '3918', name: 'FA Cup', area: 'England', logo: 40, type: 'cup' },
  { slug: 'eng.league_cup', id: '3920', name: 'Carabao Cup', area: 'England', logo: 41, type: 'cup' },
  { slug: 'eng.2', id: '3914', name: 'Championship', area: 'England', logo: 24, wikidata: 'Q19510' },
  { slug: 'eng.w.1', id: '8097', name: "Women's Super League", area: 'England', logo: 2314 },
  { slug: 'uefa.wchampions', id: '19483', name: "Women's Champions League", area: 'Europe', logo: 2408 },
  { slug: 'ned.1', id: '725', name: 'Eredivisie', area: 'Netherlands', logo: 11, wikidata: 'Q167541' },
  { slug: 'por.1', id: '715', name: 'Primeira Liga', area: 'Portugal', logo: 14, wikidata: 'Q182994' },
  { slug: 'sco.1', id: '735', name: 'Scottish Premiership', area: 'Scotland', logo: 45, wikidata: 'Q14377162' },
  { slug: 'tur.1', id: '3946', name: 'Süper Lig', area: 'Türkiye', logo: 18, wikidata: 'Q485568' },
  { slug: 'ind.1', id: '8316', name: 'Indian Super League', area: 'India', logo: 2334 },
  { slug: 'ksa.1', id: '21231', name: 'Saudi Pro League', area: 'Saudi Arabia', logo: 2488, wikidata: 'Q255633' },
  { slug: 'usa.1', id: '770', name: 'MLS', area: 'USA and Canada', logo: 19, wikidata: 'Q18543' },
  { slug: 'mex.1', id: '760', name: 'Liga MX', area: 'Mexico', logo: 22, wikidata: 'Q764690' },
  { slug: 'bra.1', id: '630', name: 'Brasileirão', area: 'Brazil', logo: 85, wikidata: 'Q206813' },
  { slug: 'arg.1', id: '745', name: 'Liga Profesional', area: 'Argentina', logo: 1, wikidata: 'Q223170' },
  { slug: 'aus.1', id: '3906', name: 'A-League Men', area: 'Australia', logo: 1308, wikidata: 'Q219586' },
].map((c, rank) => ({
  type: 'league',
  ...c,
  rank,
  logo: `https://a.espncdn.com/combiner/i?img=/i/leaguelogos/soccer/500/${c.logo}.png&h=80&w=80`,
  logoDark: `https://a.espncdn.com/combiner/i?img=/i/leaguelogos/soccer/500-dark/${c.logo}.png&h=80&w=80`,
}));

const bySlug = new Map(COMPETITIONS.map((c) => [c.slug, c]));
const byId = new Map(COMPETITIONS.map((c) => [c.id, c]));

export const competitionBySlug = (slug) => bySlug.get(slug);
export const competitionById = (id) => byId.get(String(id));
