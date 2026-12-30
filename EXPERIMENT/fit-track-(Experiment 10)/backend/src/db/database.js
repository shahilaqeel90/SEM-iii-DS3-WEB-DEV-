const { MongoClient } = require('mongodb');

async function connectDatabase(uri) {
  if (!uri) {
    throw new Error('Set MONGODB_URI in backend/.env to connect to MongoDB.');
  }

  const client = new MongoClient(uri);
  try {
    await client.connect();
    const db = client.db();

    await Promise.all([
      db.collection('users').createIndex({ email: 1 }, { unique: true }),
      db.collection('activities').createIndex({ userId: 1, date: -1 }),
      db.collection('exercises').createIndex({ userId: 1, date: -1 }),
      db.collection('water_records').createIndex({ userId: 1, date: -1 }),
      db.collection('sleep_records').createIndex({ userId: 1, date: -1 }),
      db.collection('sleep_records').createIndex({ userId: 1, date: 1 }, { unique: true }),
      db.collection('fitness_goals').createIndex({ userId: 1 }, { unique: true }),
    ]);

    return { client, db };
  } catch (error) {
    await client.close();
    throw error;
  }
}

module.exports = { connectDatabase };
