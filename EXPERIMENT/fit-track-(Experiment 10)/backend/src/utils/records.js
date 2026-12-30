const { httpError } = require('./validation');
const { ObjectId } = require('mongodb');

async function requireOwnedRecord(db, table, id, userId) {
  const allowedTables = new Set(['activities', 'exercises', 'water_records', 'sleep_records']);
  if (!allowedTables.has(table)) {
    throw new Error('Unsupported record table.');
  }
  const record = await db.collection(table).findOne({
    _id: new ObjectId(id),
    userId: new ObjectId(userId),
  });
  if (!record) {
    throw httpError(404, 'Record not found.');
  }
  return record;
}

function publicRecord(document) {
  if (!document) return null;
  const { _id, userId, ...record } = document;
  return { ...record, id: _id.toString() };
}

module.exports = { publicRecord, requireOwnedRecord };
