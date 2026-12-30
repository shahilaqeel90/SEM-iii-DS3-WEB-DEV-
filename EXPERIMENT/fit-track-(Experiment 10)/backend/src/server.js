const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });
const { createApp } = require('./app');
const { connectDatabase } = require('./db/database');

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || jwtSecret.length < 32) {
  console.error('Set JWT_SECRET in backend/.env to a private value of at least 32 characters.');
  process.exit(1);
}

const corsOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
const port = Number(process.env.PORT || 5000);

async function startServer() {
  const { client, db } = await connectDatabase(process.env.MONGODB_URI);
  const app = createApp({ db, jwtSecret, corsOrigins });
  const server = app.listen(port, () => {
    console.log(`FitTrack is running. Open http://localhost:${port} in your browser.`);
    console.log(`MongoDB database: ${db.databaseName}`);
  });

  async function shutdown() {
    server.close(async () => {
      await client.close();
      process.exit(0);
    });
  }

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  server.on('error', async (error) => {
    if (error.code === 'EADDRINUSE') {
      console.error(`Port ${port} is already in use. Close the other FitTrack window, or change PORT in backend/.env.`);
    } else {
      console.error('Failed to start FitTrack API:', error);
    }
    await client.close();
    process.exit(1);
  });
}

startServer().catch((error) => {
  if (error.name === 'MongoServerSelectionError') {
    console.error('Could not connect to MongoDB. Start MongoDB or check MONGODB_URI in backend/.env.');
  } else {
    console.error('Failed to start FitTrack API:', error);
  }
  process.exit(1);
});
