const express = require('express');
const { ObjectId } = require('mongodb');
const { httpError, optionalNullableNumber, requireBody, requiredText } = require('../utils/validation');
const { publicUser } = require('./auth');

const router = express.Router();

function getUser(db, userId) {
  return db.collection('users').findOne({ _id: new ObjectId(userId) });
}

router.get('/profile', async (req, res) => {
  const user = await getUser(req.app.locals.db, req.userId);
  if (!user) throw httpError(404, 'User not found.');
  res.json(publicUser(user));
});

router.put('/profile', async (req, res) => {
  const body = requireBody(req.body);
  const db = req.app.locals.db;
  const existing = await getUser(db, req.userId);
  if (!existing) throw httpError(404, 'User not found.');
  const name = body.name === undefined ? existing.name : requiredText(body.name, 'Name', 2, 80);
  const email = body.email === undefined
    ? existing.email
    : requiredText(body.email, 'Email', 3, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw httpError(400, 'Please enter a valid email address.');
  }
  const heightCm = body.heightCm === undefined
    ? existing.heightCm
    : optionalNullableNumber(body.heightCm, 'Height', 1, 300);
  const weightKg = body.weightKg === undefined
    ? existing.weightKg
    : optionalNullableNumber(body.weightKg, 'Weight', 1, 700);
  await db.collection('users').updateOne(
    { _id: existing._id },
    { $set: { name, email, heightCm, weightKg, updatedAt: new Date() } },
  );
  res.json({ user: publicUser(await getUser(db, req.userId)) });
});

router.delete('/profile', async (req, res) => {
  const db = req.app.locals.db;
  const userId = new ObjectId(req.userId);
  const user = await db.collection('users').findOne({ _id: userId }, { projection: { _id: 1 } });
  if (!user) throw httpError(404, 'User not found.');

  await Promise.all([
    db.collection('activities').deleteMany({ userId }),
    db.collection('exercises').deleteMany({ userId }),
    db.collection('water_records').deleteMany({ userId }),
    db.collection('sleep_records').deleteMany({ userId }),
    db.collection('fitness_goals').deleteMany({ userId }),
  ]);
  await db.collection('users').deleteOne({ _id: userId });
  res.status(204).end();
});

module.exports = { router };
