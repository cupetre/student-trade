// Who a login token belongs to. The token itself only says who logged in (up to
// 3 hours ago), so every request also looks the account up: one that was blocked
// or deleted in the meantime is out straight away.
const jwt = require('jsonwebtoken');
const prisma = require('./prisma');

const BLOCKED_MESSAGE = 'This account is blocked. If you think that’s a mistake, write to us.';

// { user: { id, email } } or { error, code }. Throws only when the database can't be reached.
async function readSession(token) {
    let payload;
    try {
        payload = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
        payload = null;
    }
    const account = payload && payload.id
        ? await prisma.user.findUnique({ where: { id: payload.id }, select: { blocked_at: true } })
        : null;
    if (!account) return { error: 'Your session has expired. Please log in again.', code: 'INVALID_TOKEN' };
    if (account.blocked_at) return { error: BLOCKED_MESSAGE, code: 'ACCOUNT_BLOCKED' };
    return { user: { id: payload.id, email: payload.email } };
}

module.exports = { readSession, BLOCKED_MESSAGE };
