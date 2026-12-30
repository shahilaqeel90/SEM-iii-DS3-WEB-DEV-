const express = require('express');
const { ObjectId } = require('mongodb');
const { notFutureDate } = require('../utils/validation');

const router = express.Router();

async function weeklyProgress(db, userId, endDate = new Date().toISOString().slice(0, 10)) {
  const today = new Date(`${endDate}T00:00:00.000Z`);
  const firstDay = new Date(today);
  firstDay.setUTCDate(firstDay.getUTCDate() - 6);
  const start = firstDay.toISOString().slice(0, 10);
  const end = today.toISOString().slice(0, 10);
  const user = new ObjectId(userId);
  const filter = { userId: user, date: { $gte: start, $lte: end } };
  const [steps, exercise, water, sleep] = await Promise.all([
    db.collection('activities').find(filter, { projection: { date: 1, steps: 1 } }).toArray(),
    db.collection('exercises').find(filter, { projection: { date: 1, durationMinutes: 1 } }).toArray(),
    db.collection('water_records').find(filter, { projection: { date: 1, amountMl: 1 } }).toArray(),
    db.collection('sleep_records').find(filter, { projection: { date: 1, durationHours: 1 } }).toArray(),
  ]);
  const hasData = steps.length + exercise.length + water.length + sleep.length > 0;
  const byDate = new Map();
  for (let offset = 0; offset < 7; offset += 1) {
    const date = new Date(firstDay);
    date.setUTCDate(date.getUTCDate() + offset);
    const day = date.toISOString().slice(0, 10);
    byDate.set(day, { date: day, steps: 0, exerciseMinutes: 0, waterMl: 0, sleepHours: null });
  }
  for (const record of steps) byDate.get(record.date).steps += record.steps;
  for (const record of exercise) byDate.get(record.date).exerciseMinutes += record.durationMinutes;
  for (const record of water) byDate.get(record.date).waterMl += record.amountMl;
  for (const record of sleep) byDate.get(record.date).sleepHours = record.durationHours;

  const days = hasData ? Array.from(byDate.values()) : [];
  const totalSteps = days.reduce((sum, day) => sum + day.steps, 0);
  const exerciseMinutes = days.reduce((sum, day) => sum + day.exerciseMinutes, 0);
  const waterMl = days.reduce((sum, day) => sum + day.waterMl, 0);
  const sleepDays = days.filter((day) => day.sleepHours != null);
  const averageSleepHours = sleepDays.length
    ? Number((sleepDays.reduce((sum, day) => sum + day.sleepHours, 0) / sleepDays.length).toFixed(2))
    : null;

  return { days, summary: { totalSteps, exerciseMinutes, waterMl, averageSleepHours } };
}

router.get('/progress/weekly', async (req, res) => {
  const endDate = req.query.to
    ? notFutureDate(req.query.to, 'To date')
    : new Date().toISOString().slice(0, 10);
  res.json(await weeklyProgress(req.app.locals.db, req.userId, endDate));
});

module.exports = { router, weeklyProgress };
