const { initDb } = require('./db');
const { createApp } = require('./app');

const PORT = Number(process.env.PORT || 4000);

async function start() {
  const db = await initDb();
  const app = createApp(db);

  app.listen(PORT, () => {
    console.log(`Backend running on http://127.0.0.1:${PORT}`);
  });
}

start().catch((error) => {
  console.error('Failed to start backend:', error);
  process.exit(1);
});
