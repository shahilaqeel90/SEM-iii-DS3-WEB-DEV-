const express = require('express');
const { ObjectId } = require('mongodb');
const {
  httpError,
  notFutureDate,
  numberValue,
  optionalText,
  recordId,
  requireBody,
  requiredText,
  validateRange,
} = require('../utils/validation');
const { publicRecord, requireOwnedRecord } = require('../utils/records');

const router = express.Router();

function exerciseValues(body, existing) {
  const name = body.name === undefined
    ? existing?.name
    : requiredText(body.name, 'Exercise name', 2, 80);
  const durationMinutes = body.durationMinutes === undefined
    ? existing?.durationMinutes
    : numberValue(body.durationMinutes, 'Duration', 1, 1440, true);
  const date = body.date === undefined ? existing?.date : notFutureDate(body.date);
  const notes = body.notes === undefined
    ? (existing?.notes ?? '')
    : optionalText(body.notes, 'Notes', 300);
  if (!name || !durationMinutes || !date) {
    throw httpError(400, 'Exercise name, durationMinutes and date are required.');
  }
  return { name, durationMinutes, date, notes };
}

async function listExercises(db, userId, filters = {}) {
  const query = { userId: new ObjectId(userId) };
  const dateFilter = {};
  if (filters.date) dateFilter.$eq = notFutureDate(filters.date);
  if (filters.from || filters.to) {
    const from = filters.from ? notFutureDate(filters.from, 'From date') : null;
    const to = filters.to ? notFutureDate(filters.to, 'To date') : null;
    if (from && to && from > to) throw httpError(400, 'From date must be on or before to date.');
    if (from) dateFilter.$gte = from;
    if (to) dateFilter.$lte = to;
  }
  if (Object.keys(dateFilter).length) query.date = dateFilter;
  const documents = await db.collection('exercises')
    .find(query)
    .sort({ date: -1, _id: -1 })
    .toArray();
  return documents.map(publicRecord);
}

router.get('/exercises', async (req, res) => {
  res.json({ records: await listExercises(req.app.locals.db, req.userId, req.query) });
});

router.post('/exercises', async (req, res) => {
  const exercise = exerciseValues(requireBody(req.body));
  const now = new Date();
  const result = await req.app.locals.db.collection('exercises').insertOne({
    userId: new ObjectId(req.userId),
    ...exercise,
    createdAt: now,
    updatedAt: now,
  });
  const document = await req.app.locals.db.collection('exercises').findOne({ _id: result.insertedId });
  res.status(201).json(publicRecord(document));
});

router.put('/exercises/:id', async (req, res) => {
  const id = recordId(req.params.id);
  const db = req.app.locals.db;
  const existing = await requireOwnedRecord(db, 'exercises', id, req.userId);
  const exercise = exerciseValues(requireBody(req.body), existing);
  await db.collection('exercises').updateOne(
    { _id: existing._id },
    { $set: { ...exercise, updatedAt: new Date() } },
  );
  const updated = await db.collection('exercises').findOne({ _id: existing._id });
  res.json(publicRecord(updated));
});

router.delete('/exercises/:id', async (req, res) => {
  const id = recordId(req.params.id);
  const existing = await requireOwnedRecord(req.app.locals.db, 'exercises', id, req.userId);
  await req.app.locals.db.collection('exercises').deleteOne({ _id: existing._id });
  res.status(204).end();
});

module.exports = { listExercises, router };
