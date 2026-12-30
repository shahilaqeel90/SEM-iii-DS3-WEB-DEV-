const express = require('express');
const { ObjectId } = require('mongodb');
const { numberValue, requireBody } = require('../utils/validation');
const { publicRecord } = require('../utils/records');

const router = express.Router();

async function getGoals(db, userId) {
  const goals = await db.collection('fitness_goals').findOne({ userId: new ObjectId(userId) });
  return goals
    ? publicRecord(goals)
    : { id: null, steps: null, exerciseMinutes: null, waterMl: null, sleepHours: null };
}

function goalValues(body) {
  return {
    steps: numberValue(body.steps, 'Steps goal', 1, 100000, true),
    exerciseMinutes: numberValue(body.exerciseMinutes, 'Exercise goal', 1, 1440, true),
    waterMl: numberValue(body.waterMl, 'Water goal', 1, 20000, true),
    sleepHours: numberValue(body.sleepHours, 'Sleep goal', 0.1, 24, false),
  };
}

router.get('/goals', async (req, res) => {
  res.json(await getGoals(req.app.locals.db, req.userId));
});

router.put('/goals', async (req, res) => {
  const goals = goalValues(requireBody(req.body));
  const userId = new ObjectId(req.userId);
  const now = new Date();
  await req.app.locals.db.collection('fitness_goals').updateOne(
    { userId },
    {
      $set: { ...goals, updatedAt: now },
      $setOnInsert: { userId, createdAt: now },
    },
    { upsert: true },
  );
  res.json(await getGoals(req.app.locals.db, req.userId));
});

router.delete('/goals', async (req, res) => {
  const result = await req.app.locals.db.collection('fitness_goals')
    .deleteOne({ userId: new ObjectId(req.userId) });
  if (!result.deletedCount) return res.status(404).json({ message: 'Goals not found.' });
  return res.status(204).end();
});

module.exports = { getGoals, router };
