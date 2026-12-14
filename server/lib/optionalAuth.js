const jwt = require('jsonwebtoken');

// For pages open to guests that show more to logged-in people (e.g. who offers
// a service). A missing or expired token just means "guest".
function optionalAuth(req, res, next) {
    const token = (req.headers.authorization || '').split(' ')[1];
    if (!token) return next();
    jwt.verify(token, process.env.JWT_SECRET, (err, payload) => {
        if (!err && payload && payload.id) req.user = { id: payload.id, email: payload.email };
        next();
    });
}

module.exports = { optionalAuth };
