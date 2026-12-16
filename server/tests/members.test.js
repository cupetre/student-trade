// Member accounts (everyone who isn't a student): sign-up with what they'll
// use Sidro for, turning more on later, and what they may post
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
delete process.env.EMAIL_FROM; // emails are only logged
require('./fakePrisma');

const { test } = require('node:test');
const assert = require('node:assert/strict');

const prisma = require('../lib/prisma');
const accounts = require('../lib/accounts');
const { registerMember, registerUser, turnOnMyUses } = require('../controllers/userController');
const { postingProblem } = require('../controllers/housingController');

function fakeRes() {
    return {
        statusCode: 200,
        body: undefined,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; },
    };
}
const silentLog = { info() {}, warn() {}, error() {} };

test('account helpers: each use of a member is approved on its own', () => {
    assert.equal(accounts.isMember({ role: 'member' }), true);
    assert.equal(accounts.isMember({ role: 'student' }), false);
    assert.equal(accounts.hostsPlaces({ role: 'member', uses: [] }), false);
    const both = { role: 'member', uses: [{ use: 'housing', status: 'approved' }, { use: 'services', status: 'waiting' }] };
    assert.equal(accounts.approvedHost(both), true);
    assert.equal(accounts.approvedProvider(both), false);
    assert.equal(accounts.approvedProvider({ role: 'student' }), true, 'students need no approval');
    assert.equal(accounts.approvedHost({ role: 'student', uses: both.uses }), false);
    assert.equal(accounts.providerKind({ role: 'admin' }), 'sidro');
    assert.deepEqual(accounts.readUses('services,housing,spaceships'), ['services', 'housing']);
});

test('member sign-up: any email, says what it is for, each use waits for approval', async () => {
    let created = null;
    prisma.user = { create: async ({ data }) => { created = data; return { id: 30, ...data }; } };
    const body = (over) => ({ fullname: 'Petra Kovač', email: 'petra@gmail.com', password: 'longenough1', ...over });

    let res = fakeRes();
    await registerMember({ body: body({ uses: [] }), log: silentLog }, res);
    assert.equal(res.statusCode, 201, 'nothing chosen = rent out places, like the old landlord sign-up');
    assert.equal(created.role, 'member');
    assert.deepEqual(created.uses, { create: [{ use: 'housing', status: 'waiting' }] });

    res = fakeRes();
    await registerMember({ body: body({ uses: ['services'] }), log: silentLog }, res);
    assert.equal(res.statusCode, 201);
    assert.deepEqual(created.uses, { create: [{ use: 'services', status: 'waiting' }] });

    res = fakeRes();
    await registerMember({ body: body({ uses: ['services', 'housing'], email: 'not-an-email' }), log: silentLog }, res);
    assert.equal(res.body.field, 'email');

    // students still need a university email
    res = fakeRes();
    await registerUser({ body: body({}), log: silentLog }, res);
    assert.equal(res.body.field, 'email');
});

test('turning on more later: members only', async () => {
    let tx = null;
    const people = { 5: { id: 5, role: 'student' }, 30: { id: 30, role: 'member', uses: [{ use: 'services', status: 'rejected', reject_reason: 'No such company' }], providerProfile: null } };
    prisma.user = { findUnique: async ({ where }) => people[where.id] };
    prisma.memberUse = { createMany: async (q) => { tx = q; } };
    let res = fakeRes();
    await turnOnMyUses({ body: { services: true }, user: { id: 5 }, log: silentLog }, res);
    assert.equal(res.statusCode, 400);

    res = fakeRes();
    await turnOnMyUses({ body: {}, user: { id: 30 }, log: silentLog }, res);
    assert.equal(res.statusCode, 400);

    res = fakeRes();
    await turnOnMyUses({ body: { housing: true, services: true }, user: { id: 30 }, log: silentLog }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(tx.skipDuplicates, true, 'something already on keeps its status');
    assert.deepEqual(tx.data, [{ user_id: 30, use: 'housing', status: 'waiting' }, { user_id: 30, use: 'services', status: 'waiting' }]);
    assert.equal(res.body.provider_status, 'rejected');
    assert.equal(res.body.provider_reason, 'No such company');
    assert.equal(res.body.landlord_status, null);
    assert.equal('uses' in res.body, false);
});

test('posting housing: members need "rent out places" turned on and approved', () => {
    const member = (status) => ({ role: 'member', uses: status ? [{ use: 'housing', status }] : [] });
    assert.match(postingProblem(member(null), 'rental').error, /Rent out places/);
    assert.equal(postingProblem(member('waiting'), 'rental').status, 403);
    assert.equal(postingProblem(member('approved'), 'rental'), null);
    assert.equal(postingProblem(member('approved'), 'sublet').status, 400);
});
