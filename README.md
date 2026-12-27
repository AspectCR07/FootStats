# FootStats

Live football scores, tables, lineups, players and coaches from 26 competitions, in one fast site you can run yourself. No API key and no database setup.

[![A 37-second tour of FootStats: live scores, a match page, lineups, the points chart and a legend's career](docs/demo.gif)](docs/demo.mp4)

[Watch the tour in full quality (MP4)](docs/demo.mp4)

## Run it

You need [Node.js](https://nodejs.org) 22.13 or newer.

```bash
git clone https://github.com/AspectCR07/FootStats.git
cd FootStats
npm install
npm start
```

Open http://localhost:3000.

## Features

- **Live scores**: every match for any day, in your own time zone. Scores refresh about every 15 seconds, with a notice when a goal goes in.
- **Match pages**: timeline, team stats, lineups drawn on the pitch, commentary and previous meetings, in the two clubs' colours.
- **Competitions**: tables, fixtures, top scorers and assists, a points-by-match chart, and earlier seasons.
- **Teams**: fixtures and results in all competitions, squad stats, form and head coach.
- **Players**: this season by competition, recent appearances and full career.
- **All-time greats**: 69 legends from Pelé and Maradona to Marta and Bhaichung Bhutia. Search finds many more past players.
- **Coaches**: who is in charge, and for how long, in 16 leagues.
- **Accounts**: follow teams to see their next matches on the home page.
- **Any screen**: light and dark themes, and layouts for phones.

## Screenshots

| Match page | Lineups |
| --- | --- |
| ![Aston Villa 2-0 Leeds United with a timeline of goals and cards](docs/match.jpg) | ![Both starting lineups drawn on a pitch, in the dark theme](docs/lineups.jpg) |
| **Points chart** | **All-time greats** |
| ![Line chart of points after each match for the top five Premier League teams](docs/stats.jpg) | ![Zinedine Zidane's page with biography, career and awards](docs/legend.jpg) |

<img src="docs/phone.jpg" width="280" alt="The match page on a phone">

## Competitions covered

| Region | Competitions |
| --- | --- |
| England | Premier League, Championship, FA Cup, Carabao Cup, Women's Super League |
| Rest of Europe | LALIGA, Bundesliga, Serie A, Ligue 1, Eredivisie, Primeira Liga, Scottish Premiership, Süper Lig |
| European cups | Champions League, Europa League, Conference League, Women's Champions League |
| Asia and Australia | Indian Super League, Saudi Pro League, A-League Men |
| Americas | MLS, Liga MX, Brasileirão, Liga Profesional |
| International | World Cup, Nations League |

The daily match list also includes many other leagues, without their own pages.

## Where the data comes from

| Source | Used for |
| --- | --- |
| ESPN public JSON feeds | Scores, tables, stats, lineups, squads, news |
| [Wikidata](https://www.wikidata.org) | Head coaches, club founding years, player careers, past players |
| [Wikipedia](https://en.wikipedia.org) | Short biographies of past players |
| [TheSportsDB](https://www.thesportsdb.com) and [Wikimedia Commons](https://commons.wikimedia.org) | Photos, stadiums, club descriptions |

**Before you use this commercially:** ESPN's feeds are public but undocumented. They can change without notice, and ESPN does not publish terms for reusing them. All ESPN access is in `src/espn.js` and `src/normalize.js`, so you can swap in another provider there.

Career figures from Wikidata are usually league matches only, and can have gaps for older players.

## Settings

All optional. Copy `.env.example` to `.env` to change them.

| Name | Default | Meaning |
| --- | --- | --- |
| `PORT` | `3000` | Port to listen on |
| `DB_FILE` | `./data/footstats.db` | Where accounts are stored |
| `SPORTSDB_KEY` | `123` | TheSportsDB key (this is its free public one) |
| `SECURE_COOKIES` | `0` | Set to `1` when serving over HTTPS |

## How it works

Node.js and Express fetch from the sources above, turn the responses into small, consistent shapes, and cache them. Visitors share requests, and if a source goes down the last good data is shown for up to six hours. The site itself is plain JavaScript modules and CSS, with no build step.

```
server.js     starts the app
src/          API routes, data sources, cache and accounts
public/       the site
test/         automated tests
docs/         README images and video
```

Accounts are kept in Node's built-in SQLite, with scrypt-hashed passwords and HTTP-only session cookies.

```bash
npm run dev   # restarts when a server file changes
npm test
```

## License

[MIT](LICENSE) for the code. The Sofia Sans fonts are under the [SIL Open Font License](public/fonts/LICENSE). Club crests, photos and data belong to their owners. FootStats is not affiliated with any club, league or data provider.
