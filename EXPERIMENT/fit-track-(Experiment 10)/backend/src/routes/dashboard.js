const express = require('express');
const { ObjectId } = require('mongodb');
const { getGoals } = require('./goals');
const { notFutureDate } = require('../utils/validation');

const router = express.Router();

async function dailyStats(db, userId, date) {
  const user = new ObjectId(userId);
  const [activities, exercises, waterRecords, sleep, goals] = await Promise.all([
    db.collection('activities').find({ userId: user, date }, { projection: { steps: 1 } }).toArray(),
    db.collection('exercises').find({ userId: user, date }, { projection: { durationMinutes: 1 } }).toArray(),
    db.collection('water_records').find({ userId: user, date }, { projection: { amountMl: 1 } }).toArray(),
    db.collection('sleep_records').findOne({ userId: user, date }, { projection: { durationHours: 1 } }),
    getGoals(db, userId),
  ]);
  const values = {
    steps: activities.reduce((sum, record) => sum + record.steps, 0),
    exerciseMinutes: exercises.reduce((sum, record) => sum + record.durationMinutes, 0),
    waterMl: waterRecords.reduce((sum, record) => sum + record.amountMl, 0),
    sleepHours: sleep?.durationHours ?? null,
  };
  const targets = [
    ['steps', goals.steps],
    ['exerciseMinutes', goals.exerciseMinutes],
    ['waterMl', goals.waterMl],
    ['sleepHours', goals.sleepHours],
  ].filter(([, target]) => Number(target) > 0);
  const goalCompletionPercent = targets.length
    ? Number((targets.reduce((sum, [key, target]) => sum
      + Math.min(100, ((values[key] || 0) / Number(target)) * 100), 0) / targets.length).toFixed(1))
    : null;
  return { ...values, goalCompletionPercent };
}

router.get('/dashboard', async (req, res) => {
  const date = req.query.date ? notFutureDate(req.query.date) : new Date().toISOString().slice(0, 10);
  res.json(await dailyStats(req.app.locals.db, req.userId, date));
});

module.exports = { dailyStats, router };
