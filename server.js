import { existsSync } from 'node:fs';

if (existsSync('.env')) process.loadEnvFile('.env');

const { createApp } = await import('./src/app.js');
const { openDb } = await import('./src/db.js');

const port = Number(process.env.PORT) || 3000;
const app = createApp({ db: openDb(process.env.DB_FILE || './data/footstats.db') });

app.listen(port, (err) => {
  if (err) {
    console.error(err.code === 'EADDRINUSE'
      ? `Port ${port} is in use. Set PORT to another number and try again.`
      : err);
    process.exit(1);
  }
  console.log(`FootStats is running at http://localhost:${port}`);
});
