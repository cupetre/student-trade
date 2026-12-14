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

test('account helpers: older landlord accounts count as members', () => {
    assert.equal(accounts.isMember({ role: 'landlord' }), true);
    assert.equal(accounts.isMember({ role: 'member' }), true);
    assert.equal(accounts.isMember({ role: 'student' }), false);
    assert.equal(accounts.hostsPlaces({ role: 'member', landlord_status: null }), false);
    assert.equal(accounts.approvedHost({ role: 'landlord', landlord_status: 'approved' }), true);
    assert.equal(accounts.providerKind({ role: 'admin' }), 'sidro');
    assert.deepEqual(accounts.readUses('services,housing,spaceships'), ['services', 'housing']);
});

test('member sign-up: any email, says what it is for, gets a provider profile for services', async () => {
    let created = null;
    prisma.user = { create: async ({ data }) => { created = data; return { id: 30, ...data }; } };
    const body = (over) => ({ fullname: 'Petra Kovač', email: 'petra@gmail.com', password: 'longenough1', ...over });

    let res = fakeRes();
    await registerMember({ body: body({ uses: [] }), log: silentLog }, res);
    assert.equal(res.statusCode, 201, 'nothing chosen = rent out places, like the old landlord sign-up');
    assert.equal(created.role, 'member');
    assert.equal(created.landlord_status, 'pending');
    assert.equal(created.providerProfile, undefined);

    res = fakeRes();
    await registerMember({ body: body({ uses: ['services'] }), log: silentLog }, res);
    assert.equal(res.statusCode, 201);
    assert.equal(created.landlord_status, null);
    assert.deepEqual(created.providerProfile, { create: { status: 'pending' } });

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
    const people = { 5: { id: 5, role: 'student' }, 30: { id: 30, role: 'member', landlord_status: null, providerProfile: null } };
    prisma.user = { findUnique: async ({ where }) => people[where.id] };
    prisma.$transaction = async (fn) => fn({
        user: { updateMany: async (q) => { tx = { ...tx, housing: q }; } },
        providerProfile: { upsert: async (q) => { tx = { ...tx, services: q }; } },
    });
    let res = fakeRes();
    await turnOnMyUses({ body: { services: true }, user: { id: 5 }, log: silentLog }, res);
    assert.equal(res.statusCode, 400);

    res = fakeRes();
    await turnOnMyUses({ body: {}, user: { id: 30 }, log: silentLog }, res);
    assert.equal(res.statusCode, 400);

    res = fakeRes();
    await turnOnMyUses({ body: { housing: true, services: true }, user: { id: 30 }, log: silentLog }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(tx.housing.where.landlord_status, null, 'only sets it when it was off');
    assert.equal(tx.housing.data.landlord_status, 'pending');
    assert.equal(tx.services.create.status, 'pending');
    assert.ok('provider_status' in res.body);
});

test('posting housing: members need "rent out places" turned on and approved', () => {
    assert.match(postingProblem({ role: 'member', landlord_status: null }, 'rental').error, /Rent out places/);
    assert.equal(postingProblem({ role: 'member', landlord_status: 'pending' }, 'rental').status, 403);
    assert.equal(postingProblem({ role: 'member', landlord_status: 'approved' }, 'rental'), null);
    assert.equal(postingProblem({ role: 'landlord', landlord_status: 'approved' }, 'rental'), null, 'older accounts keep working');
    assert.equal(postingProblem({ role: 'member', landlord_status: 'approved' }, 'sublet').status, 400);
});
