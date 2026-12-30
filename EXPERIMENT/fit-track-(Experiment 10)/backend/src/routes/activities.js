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
const allowedTypes = new Set(['walking', 'running', 'cycling', 'other']);

function activityValues(body, existing) {
  const type = body.type === undefined ? existing?.type : requiredText(body.type, 'Activity type', 1, 20).toLowerCase();
  if (!allowedTypes.has(type)) {
    throw httpError(400, 'Activity type must be walking, running, cycling or other.');
  }
  const durationMinutes = body.durationMinutes === undefined
    ? existing?.durationMinutes
    : numberValue(body.durationMinutes, 'Duration', 1, 1440, true);
  const steps = body.steps === undefined
    ? (existing?.steps ?? 0)
    : numberValue(body.steps, 'Steps', 0, 200000, true);
  const date = body.date === undefined ? existing?.date : notFutureDate(body.date);
  if (!durationMinutes || !date) {
    throw httpError(400, 'Activity type, durationMinutes and date are required.');
  }
  return { type, durationMinutes, steps, date };
}

async function listActivities(db, userId, filters = {}) {
  const query = { userId: new ObjectId(userId) };
  const dateFilter = {};
  if (filters.date) dateFilter.$eq = notFutureDate(filters.date);
  const range = validateRange(filters.from, filters.to);
  if (range.from) dateFilter.$gte = range.from;
  if (range.to) dateFilter.$lte = range.to;
  if (Object.keys(dateFilter).length) query.date = dateFilter;
  if (filters.type) {
    const type = optionalText(filters.type, 'Activity type', 20).toLowerCase();
    if (!allowedTypes.has(type)) {
      throw httpError(400, 'Activity type must be walking, running, cycling or other.');
    }
    query.type = type;
  }
  const documents = await db.collection('activities')
    .find(query)
    .sort({ date: -1, _id: -1 })
    .toArray();
  return documents.map(publicRecord);
}

router.get('/activities', async (req, res) => {
  const records = await listActivities(req.app.locals.db, req.userId, req.query);
  res.json({ records });
});

router.post('/activities', async (req, res) => {
  const activity = activityValues(requireBody(req.body));
  const db = req.app.locals.db;
  const now = new Date();
  const result = await db.collection('activities').insertOne({
    userId: new ObjectId(req.userId),
    ...activity,
    createdAt: now,
    updatedAt: now,
  });
  const document = await db.collection('activities').findOne({ _id: result.insertedId });
  res.status(201).json(publicRecord(document));
});

router.put('/activities/:id', async (req, res) => {
  const id = recordId(req.params.id);
  const db = req.app.locals.db;
  const existing = await requireOwnedRecord(db, 'activities', id, req.userId);
  const activity = activityValues(requireBody(req.body), existing);
  await db.collection('activities').updateOne(
    { _id: existing._id, userId: new ObjectId(req.userId) },
    { $set: { ...activity, updatedAt: new Date() } },
  );
  const updated = await db.collection('activities').findOne({ _id: existing._id });
  res.json(publicRecord(updated));
});

router.delete('/activities/:id', async (req, res) => {
  const id = recordId(req.params.id);
  const db = req.app.locals.db;
  const existing = await requireOwnedRecord(db, 'activities', id, req.userId);
  await db.collection('activities').deleteOne({ _id: existing._id });
  res.status(204).end();
});

module.exports = { listActivities, router };
