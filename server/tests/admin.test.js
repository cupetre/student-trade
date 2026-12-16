// The admin page: what may be decided, that every decision lands in the history,
// and that a blocked account is out on its next request
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
require('./fakePrisma');

const { test } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

const prisma = require('../lib/prisma');
const rules = require('../lib/adminRules');
const { readSession } = require('../lib/session');
const { optionalAuth } = require('../lib/optionalAuth');
const { loginUser } = require('../controllers/userController');
const { submitReport } = require('../controllers/rrController');
const { changeStatus } = require('../controllers/housingController');
const { reviewPost, reviewUse, block, unblock, closeReport } = require('../controllers/adminController');

const silentLog = { info() {}, warn() {}, error() {} };
function fakeRes() {
    return {
        statusCode: 200,
        body: undefined,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; },
    };
}
const now = new Date('2026-12-16T10:00:00Z');
const student = { id: 5, role: 'student', blocked_at: null, uses: [] };
const member = (use, status) => ({ id: 30, role: 'member', blocked_at: null, uses: [{ use, status }] });

test('approving a post puts it live and clears the old reason', () => {
    const post = { type: 'market', status: 'removed', admin_note: 'mistake', owner: student };
    const result = rules.decidePost(post, { decision: 'approve' }, 1, now);
    assert.deepEqual(result.post, { status: 'live', admin_note: null, reviewed_at: now, reviewed_by: 1 });
    assert.equal(result.action, 'approve_post');
});

test('rejecting and removing need a reason, which the owner sees', () => {
    const waiting = { type: 'housing', status: 'waiting', owner: student };
    assert.throws(() => rules.decidePost(waiting, { decision: 'reject', reason: ' ' }, 1), { status: 400 });
    assert.throws(() => rules.decidePost(waiting, { decision: 'reject', reason: 'x'.repeat(301) }, 1), { status: 400 });
    const rejected = rules.decidePost(waiting, { decision: 'reject', reason: ' The photos show another place. ' }, 1, now);
    assert.equal(rejected.post.status, 'rejected');
    assert.equal(rejected.post.admin_note, 'The photos show another place.');
    assert.equal(rejected.note, 'The photos show another place.');

    const live = { ...waiting, status: 'live' };
    assert.throws(() => rules.decidePost(live, { decision: 'reject', reason: 'Too late' }, 1), { status: 409 }, 'a live post is removed, not rejected');
    assert.equal(rules.decidePost(live, { decision: 'remove', reason: 'A scam' }, 1).post.status, 'removed');
    assert.throws(() => rules.decidePost(live, { decision: 'sing' }, 1), { status: 400 });
});

test('nothing goes live before its owner is approved, or a certified translation without the badge', () => {
    const place = (status) => ({ type: 'housing', status: 'waiting', owner: member('housing', status) });
    assert.deepEqual(rules.approvalNeeds(place('waiting')), ['person']);
    assert.throws(() => rules.decidePost(place('waiting'), { decision: 'approve' }, 1), /renting out places first/);
    assert.equal(rules.decidePost(place('approved'), { decision: 'approve' }, 1).post.status, 'live');

    const service = { type: 'service', status: 'waiting', category: 'certified_translation', badge: null, owner: member('services', 'approved') };
    assert.deepEqual(rules.approvalNeeds(service), ['badge']);
    assert.throws(() => rules.decidePost(service, { decision: 'approve' }, 1), { status: 400 });
    assert.equal(rules.decidePost(service, { decision: 'approve', badge: 'court_interpreter' }, 1).details.badge, 'court_interpreter');
    assert.throws(() => rules.decidePost({ ...service, category: 'tutoring', owner: member('services', 'waiting') }, { decision: 'approve' }, 1), /Approve the person/);
    assert.throws(() => rules.decidePost({ type: 'market', status: 'removed', owner: { ...student, blocked_at: now } }, { decision: 'approve' }, 1), /blocked/);
});

test('each use of a member is decided on its own, and a decision can be changed', () => {
    assert.equal(rules.decideUse({ use: 'housing', status: 'waiting' }, { decision: 'approve' }, 1).action, 'approve_housing');
    const no = rules.decideUse({ use: 'services', status: 'approved' }, { decision: 'reject', reason: 'Not in the register' }, 1, now);
    assert.deepEqual(no.data, { status: 'rejected', reject_reason: 'Not in the register', reviewed_at: now, reviewed_by: 1 });
    assert.equal(rules.decideUse({ use: 'services', status: 'rejected' }, { decision: 'approve' }, 1).data.reject_reason, null);
    assert.throws(() => rules.decideUse({ use: 'services', status: 'approved' }, { decision: 'approve' }, 1), { status: 409 });
});

// Remembers what a transaction writes
function withDatabase(rows) {
    const saved = { history: [] };
    const keep = (name) => async (q) => { saved[name] = q; return {}; };
    Object.assign(prisma, {
        $transaction: async (list) => Promise.all(list),
        post: { findUnique: async () => rows.post || null, update: keep('post') },
        memberUse: { findUnique: async () => rows.use || null, update: keep('use') },
        user: { findUnique: async () => rows.user || null, update: keep('user') },
        report: { findUnique: async () => rows.report || null, update: keep('report') },
        adminAction: { create: async ({ data }) => { saved.history.push(data); } },
    });
    return saved;
}
const req = (params, body, extra) => ({ params, body, user: { id: 1 }, log: silentLog, ...extra });

test('every decision is written to the history, and only counts for the status it was made on', async () => {
    let db = withDatabase({ post: { id: 8, type: 'service', title: 'Maths', status: 'waiting', owner_id: 30, owner: member('services', 'approved'), service: { post_id: 8, category: 'tutoring', badge: null } } });
    await reviewPost(req({ id: '8' }, { decision: 'approve' }), fakeRes());
    assert.deepEqual(db.post.where, { id: 8, status: 'waiting' });
    assert.equal(db.post.data.status, 'live');
    assert.deepEqual(db.history, [{ admin_id: 1, action: 'approve_post', post_id: 8, target_user_id: 30, target_label: 'Maths', note: null }]);

    db = withDatabase({ use: { user_id: 30, use: 'housing', status: 'waiting', user: { fullname: 'Petra K.' } } });
    await reviewUse(req({ id: '30', use: 'housing' }, { decision: 'reject', reason: 'No such address' }), fakeRes());
    assert.equal(db.use.data.status, 'rejected');
    assert.equal(db.history[0].action, 'reject_housing');
    assert.equal(db.history[0].target_label, 'Petra K.');
    await assert.rejects(reviewUse(req({ id: '30', use: 'spaceships' }, {}), fakeRes()), { status: 404 });

    db = withDatabase({ report: { id: 2, status: 'open', reported_id: 30, post_id: null, reported: { fullname: 'Petra K.' } } });
    await closeReport(req({ id: '2' }, { status: 'dismissed' }), fakeRes());
    assert.equal(db.report.data.status, 'dismissed');
    assert.equal(db.history[0].action, 'dismiss_report');
});

test('blocking needs a reason, never works on an admin, and ends open connections', async () => {
    let db = withDatabase({ user: { id: 30, fullname: 'Petra K.', role: 'member', blocked_at: null } });
    await assert.rejects(block(req({ id: '30' }, {}), fakeRes()), { status: 400 });
    let cut = null;
    const io = { in: (room) => ({ disconnectSockets: () => { cut = room; } }) };
    await block(req({ id: '30' }, { reason: 'Scam listings' }, { io }), fakeRes());
    assert.ok(db.user.data.blocked_at instanceof Date);
    assert.equal(db.history[0].action, 'block_user');
    assert.equal(cut, 'user:30');

    db = withDatabase({ user: { id: 2, fullname: 'Admin', role: 'admin', blocked_at: null } });
    await assert.rejects(block(req({ id: '2' }, { reason: 'Hello' }), fakeRes()), /Admin accounts/);

    db = withDatabase({ user: { id: 30, fullname: 'Petra K.', role: 'member', blocked_at: now } });
    await unblock(req({ id: '30' }, {}), fakeRes());
    assert.deepEqual(db.user.data, { blocked_at: null, blocked_reason: null });
    assert.equal(db.history[0].action, 'unblock_user');
});

test('a blocked or deleted account is out on its next request; on open pages it is a guest', async () => {
    const token = jwt.sign({ id: 30, email: 'p@x.si' }, process.env.JWT_SECRET);
    const account = (row) => { prisma.user = { findUnique: async () => row }; };
    account({ blocked_at: null });
    assert.deepEqual(await readSession(token), { user: { id: 30, email: 'p@x.si' } });
    account({ blocked_at: now });
    assert.equal((await readSession(token)).code, 'ACCOUNT_BLOCKED');
    const open = { headers: { authorization: `Bearer ${token}` } };
    let passed = false;
    await optionalAuth(open, {}, () => { passed = true; });
    assert.equal(passed, true);
    assert.equal(open.user, undefined);
    account(null);
    assert.equal((await readSession(token)).code, 'INVALID_TOKEN');
    assert.equal((await readSession('forged')).code, 'INVALID_TOKEN');
});

test('a blocked account can’t log in, and only learns that with the right password', async () => {
    const hashedpassword = await require('bcrypt').hash('my-password', 4);
    prisma.user = { findUnique: async () => ({ id: 30, email: 'p@x.si', hashedpassword, email_verified: true, blocked_at: now }) };
    let res = fakeRes();
    await loginUser({ body: { email: 'p@x.si', password: 'my-password' }, log: silentLog }, res);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.code, 'ACCOUNT_BLOCKED');
    res = fakeRes();
    await loginUser({ body: { email: 'p@x.si', password: 'wrong-one' }, log: silentLog }, res);
    assert.equal(res.statusCode, 401);
});

test('a report names the post only when it belongs to the reported person', async () => {
    let saved = null;
    prisma.post = { findUnique: async () => ({ owner_id: 30 }) };
    prisma.report = { create: async ({ data }) => { saved = data; } };
    const send = async (reported_id) => {
        const res = fakeRes();
        await submitReport({ body: { reported_id, item_id: 8, description: 'Fake photos' }, user: { id: 5 }, log: silentLog }, res);
        return res;
    };
    assert.equal((await send(31)).statusCode, 404);
    assert.equal(saved, null);
    assert.equal((await send(30)).statusCode, 201);
    assert.deepEqual(saved, { reporter_id: 5, reported_id: 30, post_id: 8, description: 'Fake photos' });
});

test('an owner can’t put a removed place back, and an admin can’t skip the history', async () => {
    const place = { id: 8, type: 'housing', status: 'removed', owner_id: 30, housing: {} };
    prisma.post = { findUnique: async () => place, update: async () => assert.fail('nothing may be saved') };
    const ask = async (user) => {
        prisma.user = { findUnique: async () => user };
        const res = fakeRes();
        await changeStatus({ params: { id: '8' }, body: { status: 'active' }, user: { id: user.id }, log: silentLog }, res);
        return res;
    };
    assert.equal((await ask(member('housing', 'approved'))).statusCode, 400);
    assert.equal((await ask({ id: 1, role: 'admin' })).statusCode, 404);
});
