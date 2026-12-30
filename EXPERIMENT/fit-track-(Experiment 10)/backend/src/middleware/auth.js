const jwt = require('jsonwebtoken');
const { ObjectId } = require('mongodb');

function createAuthMiddleware(secret) {
  return async function authenticate(req, res, next) {
    const authorization = req.get('authorization') || '';
    const [scheme, token] = authorization.split(' ');
    if (scheme !== 'Bearer' || !token) {
      return res.status(401).json({ message: 'A valid Bearer token is required.' });
    }

    let payload;
    try {
      payload = jwt.verify(token, secret);
    } catch {
      return res.status(401).json({ message: 'The authentication token is invalid or expired.' });
    }

    if (typeof payload.sub !== 'string' || !/^[\da-f]{24}$/i.test(payload.sub)) {
      return res.status(401).json({ message: 'The authentication token is invalid or expired.' });
    }
    const user = await req.app.locals.db.collection('users')
      .findOne({ _id: new ObjectId(payload.sub) }, { projection: { _id: 1 } });
    if (!user) {
      return res.status(401).json({ message: 'The authentication token is invalid or expired.' });
    }
    req.userId = payload.sub;
    return next();
  };
}

module.exports = { createAuthMiddleware };
