const express = require('express');
const { ObjectId } = require('mongodb');
const {
  httpError,
  notFutureDate,
  numberValue,
  recordId,
  requireBody,
  validateRange,
} = require('../utils/validation');
const { publicRecord, requireOwnedRecord } = require('../utils/records');

const router = express.Router();

async function listWater(db, userId, filters = {}) {
  const query = { userId: new ObjectId(userId) };
  const dateFilter = {};
  if (filters.date) dateFilter.$eq = notFutureDate(filters.date);
  const range = validateRange(filters.from, filters.to);
  if (range.from) dateFilter.$gte = range.from;
  if (range.to) dateFilter.$lte = range.to;
  if (Object.keys(dateFilter).length) query.date = dateFilter;

  const documents = await db.collection('water_records')
    .find(query)
    .sort({ date: -1, _id: -1 })
    .toArray();
  const records = documents.map((document) => ({
    ...publicRecord(document),
    time: document.createdAt,
  }));
  return { records, totalMl: records.reduce((sum, record) => sum + record.amountMl, 0) };
}

async function listSleep(db, userId, filters = {}) {
  const query = { userId: new ObjectId(userId) };
  const dateFilter = {};
  if (filters.date) dateFilter.$eq = notFutureDate(filters.date);
  if (filters.days !== undefined) {
    const days = numberValue(filters.days, 'Days', 1, 365, true);
    const end = filters.to ? notFutureDate(filters.to, 'To date') : new Date().toISOString().slice(0, 10);
    const start = new Date(`${end}T00:00:00.000Z`);
    start.setUTCDate(start.getUTCDate() - days + 1);
    dateFilter.$gte = start.toISOString().slice(0, 10);
    dateFilter.$lte = end;
  } else {
    const range = validateRange(filters.from, filters.to);
    if (range.from) dateFilter.$gte = range.from;
    if (range.to) dateFilter.$lte = range.to;
  }
  if (Object.keys(dateFilter).length) query.date = dateFilter;

  const documents = await db.collection('sleep_records')
    .find(query)
    .sort({ date: -1, _id: -1 })
    .toArray();
  const records = documents.map(publicRecord);
  const averageHours = records.length
    ? Number((records.reduce((sum, record) => sum + record.durationHours, 0) / records.length).toFixed(2))
    : null;
  return { records, averageHours };
}

function validateWater(body, existing) {
  const amountMl = body.amountMl === undefined
    ? existing?.amountMl
    : numberValue(body.amountMl, 'Amount', 1, 10000, true);
  const date = body.date === undefined ? existing?.date : notFutureDate(body.date);
  if (!amountMl || !date) throw httpError(400, 'amountMl and date are required.');
  return { amountMl, date };
}

function validateSleep(body, existing) {
  const durationHours = body.durationHours === undefined
    ? existing?.durationHours
    : numberValue(body.durationHours, 'Sleep duration', 0.1, 24, false);
  const date = body.date === undefined ? existing?.date : notFutureDate(body.date);
  if (!durationHours || !date) throw httpError(400, 'durationHours and date are required.');
  return { durationHours, date };
}

router.get('/water', async (req, res) => {
  res.json(await listWater(req.app.locals.db, req.userId, req.query));
});

router.post('/water', async (req, res) => {
  const water = validateWater(requireBody(req.body));
  const now = new Date();
  const result = await req.app.locals.db.collection('water_records').insertOne({
    userId: new ObjectId(req.userId),
    ...water,
    createdAt: now,
    updatedAt: now,
  });
  const document = await req.app.locals.db.collection('water_records').findOne({ _id: result.insertedId });
  res.status(201).json(publicRecord(document));
});

router.put('/water/:id', async (req, res) => {
  const id = recordId(req.params.id);
  const db = req.app.locals.db;
  const existing = await requireOwnedRecord(db, 'water_records', id, req.userId);
  const water = validateWater(requireBody(req.body), existing);
  await db.collection('water_records').updateOne(
    { _id: existing._id },
    { $set: { ...water, updatedAt: new Date() } },
  );
  const updated = await db.collection('water_records').findOne({ _id: existing._id });
  res.json(publicRecord(updated));
});

router.delete('/water/:id', async (req, res) => {
  const id = recordId(req.params.id);
  const existing = await requireOwnedRecord(req.app.locals.db, 'water_records', id, req.userId);
  await req.app.locals.db.collection('water_records').deleteOne({ _id: existing._id });
  res.status(204).end();
});

router.get('/sleep', async (req, res) => {
  res.json(await listSleep(req.app.locals.db, req.userId, req.query));
});

router.post('/sleep', async (req, res) => {
  const sleep = validateSleep(requireBody(req.body));
  const userId = new ObjectId(req.userId);
  const now = new Date();
  await req.app.locals.db.collection('sleep_records').updateOne(
    { userId, date: sleep.date },
    { $set: { ...sleep, updatedAt: now }, $setOnInsert: { userId, createdAt: now } },
    { upsert: true },
  );
  res.status(201).json((await listSleep(req.app.locals.db, req.userId, { date: sleep.date })).records[0]);
});

router.put('/sleep/:id', async (req, res) => {
  const id = recordId(req.params.id);
  const db = req.app.locals.db;
  const existing = await requireOwnedRecord(db, 'sleep_records', id, req.userId);
  const sleep = validateSleep(requireBody(req.body), existing);
  const duplicate = await db.collection('sleep_records').findOne({
    userId: new ObjectId(req.userId),
    date: sleep.date,
    _id: { $ne: existing._id },
  }, { projection: { _id: 1 } });
  if (duplicate) throw httpError(409, 'A sleep record already exists for this date.');
  await db.collection('sleep_records').updateOne(
    { _id: existing._id },
    { $set: { ...sleep, updatedAt: new Date() } },
  );
  const updated = await db.collection('sleep_records').findOne({ _id: existing._id });
  res.json(publicRecord(updated));
});

router.delete('/sleep/:id', async (req, res) => {
  const id = recordId(req.params.id);
  const existing = await requireOwnedRecord(req.app.locals.db, 'sleep_records', id, req.userId);
  await req.app.locals.db.collection('sleep_records').deleteOne({ _id: existing._id });
  res.status(204).end();
});

module.exports = { listSleep, listWater, router };
