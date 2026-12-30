const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { httpError, passwordValue, requiredText, requireBody } = require('../utils/validation');

const router = express.Router();

function publicUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    heightCm: user.heightCm,
    weightKg: user.weightKg,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function createToken(userId, secret) {
  return jwt.sign({ sub: String(userId) }, secret, { expiresIn: '7d' });
}

router.post('/register', async (req, res) => {
  const body = requireBody(req.body);
  const name = requiredText(body.name, 'Name', 2, 80);
  const email = requiredText(body.email, 'Email', 3, 254).toLowerCase();
  const password = passwordValue(body.password);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw httpError(400, 'Please enter a valid email address.');
  }

  const db = req.app.locals.db;
  const passwordHash = await bcrypt.hash(password, 12);
  const now = new Date();
  const result = await db.collection('users').insertOne({
    name,
    email,
    passwordHash,
    heightCm: null,
    weightKg: null,
    createdAt: now,
    updatedAt: now,
  });
  const user = await db.collection('users').findOne({ _id: result.insertedId });
  const token = createToken(user._id, req.app.locals.jwtSecret);
  res.status(201).json({ token, user: publicUser(user) });
});

router.post('/login', async (req, res) => {
  const body = requireBody(req.body);
  const email = requiredText(body.email, 'Email', 3, 254).toLowerCase();
  const password = passwordValue(body.password);
  const db = req.app.locals.db;
  const user = await db.collection('users').findOne({ email });

  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw httpError(401, 'Email or password is incorrect.');
  }

  res.json({ token: createToken(user._id, req.app.locals.jwtSecret), user: publicUser(user) });
});

module.exports = { publicUser, router };
