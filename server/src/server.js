const app = require('./app');
const config = require('./config');
const migrate = require('./db/migrate');
const { pool } = require('./db/pool');

async function start() {
  await migrate();
  const server = app.listen(config.port, () => console.log(`SeatSync API listening on :${config.port}`));

  const shutdown = () => {
    server.close(() => pool.end().then(() => process.exit(0)));
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

start().catch((err) => {
  console.error('Failed to start', err);
  process.exit(1);
});
