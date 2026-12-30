const { ObjectId } = require('mongodb');

function sameValue(left, right) {
  if (left instanceof ObjectId && right instanceof ObjectId) return left.equals(right);
  return left === right;
}

function matches(document, filter) {
  return Object.entries(filter).every(([key, expected]) => {
    const actual = document[key];
    if (expected && typeof expected === 'object' && !(expected instanceof ObjectId) && !(expected instanceof Date)) {
      return Object.entries(expected).every(([operator, value]) => {
        if (operator === '$eq') return sameValue(actual, value);
        if (operator === '$ne') return !sameValue(actual, value);
        if (operator === '$gte') return actual >= value;
        if (operator === '$lte') return actual <= value;
        throw new Error(`Unsupported test query operator: ${operator}`);
      });
    }
    return sameValue(actual, expected);
  });
}

function project(document, projection = {}) {
  const included = Object.keys(projection).filter((key) => projection[key]);
  if (!included.length) return document;
  return Object.fromEntries(['_id', ...included]
    .filter((key) => document[key] !== undefined)
    .map((key) => [key, document[key]]));
}

class MemoryCollection {
  constructor() {
    this.documents = [];
  }

  ensureUnique(document, ignoredId) {
    const uniqueFields = this.name === 'users'
      ? [['email']]
      : this.name === 'sleep_records'
        ? [['userId', 'date']]
        : this.name === 'fitness_goals'
          ? [['userId']]
          : [];
    for (const fields of uniqueFields) {
      const duplicate = this.documents.some((existing) => !sameValue(existing._id, ignoredId)
        && fields.every((field) => sameValue(existing[field], document[field])));
      if (duplicate) {
        const error = new Error('Duplicate key');
        error.code = 11000;
        throw error;
      }
    }
  }

  async insertOne(document) {
    const inserted = { ...document, _id: document._id || new ObjectId() };
    this.ensureUnique(inserted);
    this.documents.push(inserted);
    return { insertedId: inserted._id };
  }

  async findOne(filter, options = {}) {
    const document = this.documents.find((item) => matches(item, filter));
    return document ? project(document, options.projection) : null;
  }

  find(filter, options = {}) {
    const cursor = {
      documents: this.documents.filter((item) => matches(item, filter)).map((item) => project(item, options.projection)),
      sort(sortOptions) {
        this.documents.sort((left, right) => {
          for (const [field, direction] of Object.entries(sortOptions)) {
            const a = left[field] instanceof ObjectId ? left[field].toString() : left[field];
            const b = right[field] instanceof ObjectId ? right[field].toString() : right[field];
            if (a < b) return -direction;
            if (a > b) return direction;
          }
          return 0;
        });
        return this;
      },
      async toArray() {
        return this.documents;
      },
    };
    return cursor;
  }

  async updateOne(filter, update, options = {}) {
    let document = this.documents.find((item) => matches(item, filter));
    if (!document && options.upsert) {
      document = Object.fromEntries(Object.entries(filter).filter(([, value]) => (
        !value || typeof value !== 'object' || value instanceof ObjectId || value instanceof Date
      )));
      Object.assign(document, update.$setOnInsert || {});
      Object.assign(document, update.$set || {});
      document._id = new ObjectId();
      this.ensureUnique(document);
      this.documents.push(document);
      return { upsertedId: document._id, matchedCount: 0, modifiedCount: 0 };
    }
    if (!document) return { matchedCount: 0, modifiedCount: 0 };
    const changed = { ...document, ...(update.$set || {}) };
    this.ensureUnique(changed, document._id);
    Object.assign(document, update.$set || {});
    return { matchedCount: 1, modifiedCount: 1 };
  }

  async deleteOne(filter) {
    const index = this.documents.findIndex((item) => matches(item, filter));
    if (index < 0) return { deletedCount: 0 };
    this.documents.splice(index, 1);
    return { deletedCount: 1 };
  }

  async deleteMany(filter) {
    const before = this.documents.length;
    this.documents = this.documents.filter((item) => !matches(item, filter));
    return { deletedCount: before - this.documents.length };
  }

  async countDocuments(filter = {}) {
    return this.documents.filter((item) => matches(item, filter)).length;
  }
}

function createMemoryDatabase() {
  const collections = new Map();
  return {
    collection(name) {
      if (!collections.has(name)) {
        const collection = new MemoryCollection();
        collection.name = name;
        collections.set(name, collection);
      }
      return collections.get(name);
    },
  };
}

module.exports = { createMemoryDatabase };
