const { readSession } = require('./session');

// For pages open to guests that show more to logged-in people (e.g. who offers
// a service). A missing, expired or blocked login just means "guest".
async function optionalAuth(req, res, next) {
    const token = (req.headers.authorization || '').split(' ')[1];
    if (token) {
        const { user } = await readSession(token);
        if (user) req.user = user;
    }
    next();
}

module.exports = { optionalAuth };
