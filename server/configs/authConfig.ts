import type { Request, Response, NextFunction } from 'express';
const { readSession } = require('../lib/session');

// Only for logged-in accounts. A database error ends up in the error handler (Express 5).
async function authenticationToken(req: Request, res: Response, next: NextFunction) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ error: 'No token provided', code: 'NO_TOKEN' });
    }

    const session = await readSession(token);
    if (!session.user) {
        // 401 = "log in again". 403 is kept for "logged in, but not allowed"
        // (e.g. an unfinished profile), so the client can tell them apart.
        return res.status(401).json({ error: session.error, code: session.code });
    }

    req.user = session.user;
    next();
}

module.exports = { authenticationToken };
