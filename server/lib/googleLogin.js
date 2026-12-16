// "Continue with Google", for members only (everyone who isn't a student).
// Students log in with their university email: a Google account says nothing
// about whether someone studies here, and the universities don't use Google.
//
// The browser gets a signed ID token from Google and sends it here. We check
// the signature, that it was made for our site, and that it hasn't expired.

const { OAuth2Client } = require('google-auth-library');
const { normalizeEmail } = require('./emailDomain');
const { isMember } = require('./accounts');

const FRESH_SECONDS = 10 * 60; // deleting an account needs a Google login this recent

const googleClientId = () => (process.env.GOOGLE_CLIENT_ID || '').trim() || null;

const client = new OAuth2Client();

// Who the token belongs to, or null when it isn't valid.
// `verify` is replaced in tests, which never call Google.
async function readGoogleCredential(credential, verify = (options) => client.verifyIdToken(options)) {
    const audience = googleClientId();
    if (!audience || typeof credential !== 'string' || !credential || credential.length > 5000) return null;
    let payload;
    try {
        payload = (await verify({ idToken: credential, audience })).getPayload();
    } catch (err) {
        // No answer from Google (its public keys couldn't be loaded) is our problem, not a bad token
        if (err && (err.response || /certificates|ENOTFOUND|ECONN|ETIMEDOUT|network/i.test(String(err.message)))) throw err;
        return null;
    }
    const email = normalizeEmail(payload && payload.email);
    if (!payload || !payload.sub || !email || payload.email_verified !== true) return null;
    return {
        googleId: payload.sub,
        email,
        fullname: String(payload.name || '').trim().slice(0, 100),
        issuedAt: payload.iat,
        // Google can only vouch for who owns the inbox *today* for Gmail and
        // for company accounts it hosts (hd). Any other address was checked once, maybe years ago.
        ownsInbox: email.endsWith('@gmail.com') || Boolean(payload.hd),
    };
}

// What to do with someone Google vouches for:
//   login   — already connected
//   connect — an account with this email exists: connect it, then log in
//   claim   — same, but its email was never confirmed. Whoever made it may not own
//             the inbox, so its password stops working
//   new     — no account yet: ask what they'll use Sidro for
//   student / password — not through Google (see the messages in the controller)
function decideGoogleLogin(google, byGoogleId, byEmail) {
    const user = byGoogleId || byEmail;
    if (!user) return 'new';
    if (!isMember(user)) return user.role === 'student' ? 'student' : 'password';
    if (byGoogleId) return 'login';
    if (byEmail.google_id || !google.ownsInbox) return 'password';
    return byEmail.email_verified ? 'connect' : 'claim';
}

// For deleting an account that has no password: the same Google account, logged in just now
function confirmsOwner(google, user, now = Date.now()) {
    return Boolean(google && user && user.google_id)
        && google.googleId === user.google_id
        && now / 1000 - google.issuedAt <= FRESH_SECONDS;
}

module.exports = { googleClientId, readGoogleCredential, decideGoogleLogin, confirmsOwner };
