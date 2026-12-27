# FootStats

Live football scores, league tables, lineups, players and coaches from 26 competitions, including the Premier League, LALIGA, the Champions League, the Indian Super League and MLS. Everything on screen comes from live data. There is no database to fill and no API key to get.

## Run it

You need [Node.js](https://nodejs.org) 22.13 or newer.

```bash
git clone https://github.com/AspectCR07/FootStats.git
cd FootStats
npm install
npm start
```

Open http://localhost:3000.

## What you can do

- **Matches**: every match for any day, in your own time zone. Live scores refresh about every 15 seconds, with a notice when a goal goes in.
- **Match pages**: timeline, 16 team stats, lineups drawn on the pitch, live commentary and previous meetings.
- **Competitions**: tables, fixtures, top scorers and assists, a points-by-match chart, and earlier seasons.
- **Teams**: fixtures and results in all competitions, squad stats, form and head coach.
- **Players**: this season by competition, recent appearances and full career.
- **All-time greats**: Pelé, Maradona, Zidane, Marta and many more. Search finds other past players too, with clubs, appearances, goals and awards.
- **Coaches**: who is in charge, and for how long, in 16 leagues.
- **Accounts**: follow teams to see their next matches on the home page.
- Search, light and dark themes, and layouts for phones.

## Where the data comes from

| Source | Used for |
| --- | --- |
| ESPN public JSON feeds | Scores, tables, stats, lineups, squads, news |
| [Wikidata](https://www.wikidata.org) | Head coaches, club founding years, player careers, past players |
| [Wikipedia](https://en.wikipedia.org) | Short biographies of past players |
| [TheSportsDB](https://www.thesportsdb.com) | Player photos, stadiums, club descriptions |

ESPN's feeds are public but undocumented. They can change without notice and have no published terms for reuse, so check your position before running FootStats commercially. All ESPN access is in `src/espn.js` and `src/normalize.js`, so another provider can be swapped in there.

The server caches every response, shares one request between visitors, and keeps showing the last good data for up to six hours if a source goes down.

## Settings

All optional. Copy `.env.example` to `.env` to change them.

| Name | Default | Meaning |
| --- | --- | --- |
| `PORT` | `3000` | Port to listen on |
| `DB_FILE` | `./data/footstats.db` | Where accounts are stored |
| `SPORTSDB_KEY` | `123` | TheSportsDB key (this is its free public one) |
| `SECURE_COOKIES` | `0` | Set to `1` when serving over HTTPS |

## Development

```bash
npm run dev   # restarts when a server file changes
npm test
```

- `server.js` starts the app.
- `src/` holds the API, data sources, cache and accounts. Accounts use Node's built-in SQLite, with scrypt-hashed passwords and HTTP-only session cookies.
- `public/` holds the site: plain JavaScript modules and CSS, with no build step.

## License

[MIT](LICENSE). The Sofia Sans fonts are under the [SIL Open Font License](public/fonts/LICENSE).
