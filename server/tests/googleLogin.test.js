// "Continue with Google": members only, and nobody gets into an account they don't own
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.GOOGLE_CLIENT_ID = 'our-client-id';
require('./fakePrisma');

const { test } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');

// Google itself is never called: the token is the payload as JSON, "bad" is a forged one
OAuth2Client.prototype.verifyIdToken = async ({ idToken, audience }) => {
    assert.equal(audience, 'our-client-id', 'tokens made for other sites are refused');
    if (idToken === 'bad') throw new Error('Invalid token signature');
    if (idToken === 'offline') throw new Error('Failed to retrieve verification certificates');
    return { getPayload: () => JSON.parse(idToken) };
};

const prisma = require('../lib/prisma');
const { decideGoogleLogin, confirmsOwner, readGoogleCredential } = require('../lib/googleLogin');
const { googleLogin, loginUser, deleteAccount, changePassword, viewProfile } = require('../controllers/userController');

const silentLog = { info() {}, warn() {}, error() {} };
function fakeRes() {
    return {
        statusCode: 200, body: undefined,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; },
    };
}
const now = () => Math.floor(Date.now() / 1000);
const token = (over) => JSON.stringify({ sub: 'g-1', email: 'Petra@gmail.com', email_verified: true, name: 'Petra Kovač', iat: now(), ...over });
async function call(fn, body, user) {
    const res = fakeRes();
    await fn({ body, user, log: silentLog }, res);
    return res;
}
// The database: one account, found by Google id or email; remembers what was written
function withUser(user) {
    const db = { created: null, updated: null, deleted: null };
    prisma.user = {
        findUnique: async ({ where }) => (user && Object.entries(where).every(([k, v]) => user[k] === v) ? user : null),
        create: async ({ data }) => { db.created = data; return { id: 50, ...data }; },
        update: async (q) => { db.updated = q; return { ...user, ...q.data }; },
        delete: async (q) => { db.deleted = q; },
    };
    return db;
}

test('only a valid token with a confirmed email counts', async () => {
    assert.equal(await readGoogleCredential('bad'), null);
    assert.equal(await readGoogleCredential(undefined), null);
    assert.equal(await readGoogleCredential(token({ email_verified: false })), null);
    const google = await readGoogleCredential(token());
    assert.equal(google.email, 'petra@gmail.com');
    assert.equal(google.ownsInbox, true);
    assert.equal((await readGoogleCredential(token({ email: 'p@yahoo.com' }))).ownsInbox, false);
    assert.equal((await readGoogleCredential(token({ email: 'p@agency.si', hd: 'agency.si' }))).ownsInbox, true);
    await assert.rejects(readGoogleCredential('offline'), 'Google being unreachable is not a bad login');
});

test('who gets in', () => {
    const google = { googleId: 'g-1', ownsInbox: true };
    const member = { role: 'member', email_verified: true, google_id: null };
    assert.equal(decideGoogleLogin(google, null, null), 'new');
    assert.equal(decideGoogleLogin(google, { ...member, google_id: 'g-1' }, null), 'login');
    assert.equal(decideGoogleLogin(google, null, member), 'connect');
    assert.equal(decideGoogleLogin(google, null, { ...member, role: 'landlord' }), 'connect', 'older landlord accounts too');
    assert.equal(decideGoogleLogin(google, null, { ...member, email_verified: false }), 'claim');
    assert.equal(decideGoogleLogin(google, null, { ...member, google_id: 'someone-else' }), 'password');
    assert.equal(decideGoogleLogin({ ...google, ownsInbox: false }, null, member), 'password');
    assert.equal(decideGoogleLogin(google, null, { ...member, role: 'student' }), 'student');
    assert.equal(decideGoogleLogin(google, null, { ...member, role: 'admin' }), 'password');
});

test('someone new: asked what it is for first, then gets a confirmed member account', async () => {
    const db = withUser(null);
    let res = await call(googleLogin, { credential: token() });
    assert.deepEqual(res.body, { new_account: true, email: 'petra@gmail.com', fullname: 'Petra Kovač' });
    assert.equal(db.created, null, 'nothing is created without asking');

    res = await call(googleLogin, { credential: token(), uses: [], fullname: 'Petra' });
    assert.equal(res.body.field, 'uses');

    res = await call(googleLogin, { credential: token(), uses: ['services'], fullname: 'Petra K.', email: 'other@gmail.com', role: 'admin' });
    assert.equal(res.statusCode, 201);
    assert.equal(db.created.role, 'member');
    assert.equal(db.created.email, 'petra@gmail.com', 'the email comes from Google, not from the form');
    assert.equal(db.created.email_verified, true);
    assert.equal(db.created.hashedpassword, null);
    assert.equal(db.created.landlord_status, null);
    assert.deepEqual(db.created.providerProfile, { create: { status: 'pending' } });
    assert.equal(jwt.verify(res.body.token, process.env.JWT_SECRET).id, 50);
});

test('an existing member is connected; an unconfirmed one loses the old password', async () => {
    let db = withUser({ id: 30, email: 'petra@gmail.com', role: 'member', email_verified: true, google_id: null });
    let res = await call(googleLogin, { credential: token() });
    assert.ok(res.body.token);
    assert.deepEqual(db.updated.data, { google_id: 'g-1' });

    db = withUser({ id: 31, email: 'petra@gmail.com', role: 'member', email_verified: false, google_id: null, hashedpassword: 'trap' });
    res = await call(googleLogin, { credential: token() });
    assert.ok(res.body.token);
    assert.equal(db.updated.data.hashedpassword, null);
    assert.equal(db.updated.data.verification_token_hash, null);
    assert.equal(db.updated.data.email_verified, true);
});

test('students and forged tokens get no login', async () => {
    withUser({ id: 5, email: 'petra@gmail.com', role: 'student', email_verified: true, google_id: null });
    let res = await call(googleLogin, { credential: token() });
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.token, undefined);
    res = await call(googleLogin, { credential: 'bad' });
    assert.equal(res.body.code, 'GOOGLE_INVALID');
});

test('accounts without a password: password login and change say no, without crashing', async () => {
    withUser({ id: 30, email: 'petra@gmail.com', role: 'member', email_verified: true, google_id: 'g-1', hashedpassword: null });
    assert.equal((await call(loginUser, { email: 'petra@gmail.com', password: 'anything1' })).statusCode, 401);
    assert.equal((await call(changePassword, { current_password: 'anything1', new_password: 'anything2' }, { id: 30 })).statusCode, 400);
    const profile = (await call(viewProfile, {}, { id: 30 })).body;
    assert.equal(profile.has_password, false);
    assert.equal('hashedpassword' in profile, false, 'the hash never leaves the server');
});

test('deleting an account without a password needs a fresh login with the same Google account', async () => {
    const user = { id: 30, role: 'member', google_id: 'g-1', hashedpassword: null, listings: [], housingListings: [] };
    const db = withUser(user);
    for (const body of [{ password: 'guess' }, { google_credential: token({ sub: 'g-2' }) }, { google_credential: token({ iat: now() - 3000 }) }]) {
        assert.equal((await call(deleteAccount, body, { id: 30 })).statusCode, 400);
    }
    assert.equal(db.deleted, null);
    assert.equal((await call(deleteAccount, { google_credential: token() }, { id: 30 })).statusCode, 200);
    assert.deepEqual(db.deleted, { where: { id: 30 } });
    assert.equal(confirmsOwner({ googleId: 'g-1', issuedAt: now() }, { google_id: null }), false);

    // an account with a password still needs the password
    const bcrypt = require('bcrypt');
    const db2 = withUser({ ...user, hashedpassword: await bcrypt.hash('my-password', 4) });
    assert.equal((await call(deleteAccount, { google_credential: token() }, { id: 30 })).statusCode, 400);
    assert.equal(db2.deleted, null);
});
