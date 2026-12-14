// Services: offer checks, browse filters, providers, review rules, contact
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
require('./fakePrisma');

const { test } = require('node:test');
const assert = require('node:assert/strict');

const prisma = require('../lib/prisma');
const rules = require('../lib/serviceRules');
const { contactProvider, createServiceHandler, getServiceHandler, adminReviewService, getProvider, saveMyProviderProfile } = require('../controllers/serviceController');

function fakeRes() {
    return {
        statusCode: 200,
        body: undefined,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; },
    };
}
const silentLog = { info() {}, warn() {}, error() {} };

const offer = (over) => ({
    id: 3, owner_id: 9, category: 'certified_translation', title: 'Court translation MK–SL', description: 'Certified translations between Macedonian and Slovene.',
    languages: ['mk', 'sl'], price_type: 'per_page', price: 20, city: 'Koper', online: true, status: 'active', badge: 'court_interpreter',
    owner: { id: 9, fullname: 'Elena T.', profile_picture: null, role: 'student' }, created_at: new Date('2026-11-18'), ...over,
});

test('an offer needs a category, a real title and description, languages and a place', () => {
    const base = { category: 'tutoring', title: 'Maths tutoring', description: 'Calculus and linear algebra for first-year students.', languages: ['en', 'sl'], city: 'Koper' };
    const ok = rules.validateServiceInput(base);
    assert.equal(ok.price_type, 'ask');
    assert.equal(ok.price, null);
    assert.throws(() => rules.validateServiceInput({ ...base, category: 'magic' }), { field: 'category' });
    assert.throws(() => rules.validateServiceInput({ ...base, title: 'Hi' }), { field: 'title' });
    assert.throws(() => rules.validateServiceInput({ ...base, description: 'Short' }), { field: 'description' });
    assert.throws(() => rules.validateServiceInput({ ...base, languages: ['xx'] }), { field: 'languages' });
    assert.throws(() => rules.validateServiceInput({ ...base, city: '', online: false }), { field: 'city' });
    assert.equal(rules.validateServiceInput({ ...base, city: '', online: true }).online, true);
    assert.throws(() => rules.validateServiceInput({ ...base, price_type: 'hourly' }), { field: 'price' });
    assert.equal(rules.validateServiceInput({ ...base, price_type: 'hourly', price: '12.555' }).price, 12.56);
    assert.throws(() => rules.validateServiceInput({ ...base, category: 'certified_translation', languages: ['mk'] }), { field: 'languages' });
});

test('browse filters: only live offers from visible providers, by who offers, category, language, city or online, and words', () => {
    const q = rules.readServiceQuery({ category: 'translation', language: 'mk', city: 'Koper', online: '1', q: 'diploma', page: '2', by: 'professional', sort: 'price_asc' });
    assert.deepEqual(q, { category: 'translation', search: 'diploma', language: 'mk', city: 'Koper', online: true, by: 'professional', sort: 'price_asc', page: 2 });
    const where = rules.browseWhere(q).AND;
    assert.deepEqual(where[0], { status: 'active' });
    assert.equal(where[1], rules.VISIBLE_OWNER, 'professionals only once approved');
    assert.ok(where.some((w) => w.owner && w.owner.role && w.owner.role.in.includes('member') && w.owner.role.in.includes('landlord')));
    assert.ok(where.some((w) => w.languages && w.languages.has === 'mk'));
    assert.ok(where.some((w) => w.OR && w.OR.some((o) => o.online === true)), 'online offers count for any city');
    const fallback = rules.readServiceQuery({ category: 'nope', language: 'xx', page: '-4', by: 'aliens', sort: 'random' });
    assert.equal(fallback.category, null);
    assert.equal(fallback.by, null);
    assert.equal(fallback.sort, 'newest');
    assert.equal(rules.browseOrder('price_desc')[0].price.sort, 'desc');
});

test('a certified translation only goes live with the court interpreter badge', () => {
    const o = offer({ status: 'pending_review', badge: null });
    assert.throws(() => rules.reviewDecision(o, { status: 'active' }), { field: 'badge' });
    assert.equal(rules.reviewDecision(o, { status: 'active', badge: 'court_interpreter' }).badge, 'court_interpreter');
    assert.equal(rules.reviewDecision(offer({ category: 'tutoring', badge: null }), { status: 'active' }).status, 'active');
    assert.throws(() => rules.reviewDecision(o, { status: 'active', badge: 'astronaut' }), { field: 'badge' });
});

test('owners can only pause and resume; edits send some offers back to review', () => {
    assert.equal(rules.ownerStatusChange(offer(), 'paused'), 'paused');
    assert.equal(rules.ownerStatusChange(offer({ status: 'paused' }), 'active'), 'active');
    assert.equal(rules.ownerStatusChange(offer({ status: 'pending_review' }), 'active'), null, 'no approving yourself');
    assert.equal(rules.ownerStatusChange(offer({ status: 'rejected' }), 'active'), null);

    assert.deepEqual(rules.statusAfterEdit(offer({ status: 'rejected', category: 'tutoring' }), { category: 'tutoring', languages: ['en'] }), { status: 'pending_review' });
    assert.deepEqual(rules.statusAfterEdit(offer(), { category: 'certified_translation', languages: ['sl', 'mk'] }), {}, 'same languages keep the badge');
    assert.deepEqual(rules.statusAfterEdit(offer(), { category: 'certified_translation', languages: ['mk', 'en'] }), { status: 'pending_review', badge: null });
    assert.deepEqual(rules.statusAfterEdit(offer({ category: 'tutoring', badge: null }), { category: 'certified_translation', languages: ['mk', 'sl'] }), { status: 'pending_review', badge: null });
});

test('every service says who offers it; guests don’t see students’ names, but do see businesses', () => {
    const long = offer({ description: 'x'.repeat(400) });
    const guest = rules.toServiceDto(long, { guest: true, full: true });
    assert.deepEqual(guest.provider, { kind: 'student' });
    assert.ok(guest.description.length < 230);
    const member = rules.toServiceDto(long, { viewerId: 5, full: true });
    assert.equal(member.provider.name, 'Elena T.');
    assert.equal(member.provider.kind, 'student');
    assert.equal(member.status, undefined, 'status only for the owner and admins');
    assert.equal(rules.toServiceDto(long, { viewerId: 9 }).status, 'active');

    const business = offer({ owner: { id: 11, fullname: 'Petra K.', role: 'member', providerProfile: { display_name: 'Prevodi Petra s.p.', headline: 'Court interpreter since 2015', status: 'approved' } } });
    const seen = rules.toServiceDto(business, { guest: true });
    assert.equal(seen.provider.kind, 'professional');
    assert.equal(seen.provider.name, 'Prevodi Petra s.p.');
    assert.equal(rules.toServiceDto(offer({ owner: { id: 1, fullname: 'Admin', role: 'admin' } }), { guest: true }).provider.kind, 'sidro');
    assert.equal(rules.toServiceDto(offer({ owner: { id: 12, fullname: 'Old L.', role: 'landlord' } }), {}).provider.kind, 'professional', 'older landlord accounts are members');
});

test('provider profiles: businesses need a name and a registration number; who they are changing means a new check', () => {
    assert.equal(rules.validateProviderProfile({}).provider_type, 'individual');
    assert.throws(() => rules.validateProviderProfile({ provider_type: 'sole_trader' }), { field: 'display_name' });
    assert.throws(() => rules.validateProviderProfile({ provider_type: 'company', display_name: 'Lingua d.o.o.', registration_number: '12' }), { field: 'registration_number' });
    const ok = rules.validateProviderProfile({ provider_type: 'company', display_name: 'Lingua d.o.o.', registration_number: '1234567000', website: 'lingua.si', languages: ['mk', 'sl', 'xx'] });
    assert.equal(ok.website, 'https://lingua.si/');
    assert.deepEqual(ok.languages, ['mk', 'sl']);
    assert.equal(rules.validateProviderProfile({ provider_type: 'individual', registration_number: '999999' }).registration_number, null);
    assert.throws(() => rules.validateProviderProfile({ website: 'not a site' }), { field: 'website' });

    const member = { role: 'member' };
    assert.equal(rules.providerStatusAfterSave({ role: 'student' }, null, ok), 'approved', 'students need no check');
    assert.equal(rules.providerStatusAfterSave(member, null, ok), 'pending');
    const approved = { ...ok, status: 'approved' };
    assert.equal(rules.providerStatusAfterSave(member, approved, { ...ok, headline: 'New line' }), 'approved', 'a new headline keeps the approval');
    assert.equal(rules.providerStatusAfterSave(member, approved, { ...ok, display_name: 'Other d.o.o.' }), 'pending');
    assert.equal(rules.providerStatusAfterSave(member, { ...ok, status: 'rejected' }, ok), 'pending');
});

test('a member’s service only goes live once the member is an approved provider', () => {
    const pendingMember = offer({ category: 'tutoring', badge: null, owner: { id: 11, role: 'member', providerProfile: { status: 'pending' } } });
    assert.throws(() => rules.reviewDecision(pendingMember, { status: 'active' }), { field: 'status' });
    const approvedMember = offer({ category: 'tutoring', badge: null, owner: { id: 11, role: 'member', providerProfile: { status: 'approved' } } });
    assert.equal(rules.reviewDecision(approvedMember, { status: 'active' }).status, 'active');
});

test('contacting: not your own, not hidden ones; anyone logged in can write; opens the chat with the topic', async () => {
    let topic = null; let sent = null;
    prisma.serviceOffer = { findUnique: async ({ where }) => (where.id === 3 ? offer() : where.id === 4 ? offer({ id: 4, status: 'paused' })
        : where.id === 6 ? offer({ id: 6, owner_id: 11, owner: { id: 11, role: 'member', providerProfile: { status: 'pending' } } }) : null) };
    prisma.chat = { findFirst: async () => null, create: async () => ({ id: 41 }), findUnique: async () => ({ id: 41, user1_id: 7, user2_id: 9 }) };
    prisma.chatTopic = { findFirst: async () => null, create: async ({ data }) => { topic = data; return data; } };
    prisma.message = { create: async ({ data }) => { sent = data; return { id: 1, ...data }; } };
    const req = (id, user, message = 'Hi, can you translate my criminal record certificate?') => ({ params: { id: String(id) }, body: { message }, user: { id: user }, log: silentLog });

    let res = fakeRes();
    await contactProvider(req(3, 9), res);
    assert.equal(res.statusCode, 400, 'own service');
    res = fakeRes();
    await contactProvider(req(4, 5), res);
    assert.equal(res.statusCode, 404, 'paused service');
    res = fakeRes();
    await contactProvider(req(6, 5), res);
    assert.equal(res.statusCode, 404, 'provider not approved yet');

    res = fakeRes();
    await contactProvider(req(3, 7), res);
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    assert.equal(res.body.chat_id, 41);
    assert.equal(topic.service_offer_id, 3);
    assert.match(sent.content, /^About your service “Court translation MK–SL”/);
});

test('who can offer: students and admins straight away, members once they have a provider profile', async () => {
    let created = null;
    const accounts = {
        5: { id: 5, role: 'student' },
        7: { id: 7, role: 'member', providerProfile: null },
        8: { id: 8, role: 'member', providerProfile: { status: 'pending' } },
        10: { id: 10, role: 'member', providerProfile: { status: 'rejected' } },
    };
    prisma.user = { findUnique: async ({ where }) => accounts[where.id] };
    prisma.serviceOffer = {
        count: async () => 0,
        create: async ({ data }) => { created = data; return { id: 10, ...data, owner: { id: data.owner_id, fullname: 'Ana', role: accounts[data.owner_id].role }, created_at: new Date() }; },
    };
    const body = { category: 'paperwork', title: 'I come with you to the upravna enota', description: 'I speak Slovene and Macedonian and have done it three times.', languages: ['sl', 'mk'], city: 'Koper', price_type: 'fixed', price: 15 };
    const run = async (id) => { const res = fakeRes(); await createServiceHandler({ body, user: { id }, log: silentLog }, res); return res; };

    assert.equal((await run(7)).body.code, 'NOT_A_PROVIDER');
    assert.equal((await run(10)).statusCode, 403);
    let res = await run(8);
    assert.equal(res.statusCode, 201, 'a pending provider can prepare services');
    res = await run(5);
    assert.equal(res.statusCode, 201);
    assert.equal(created.status, 'pending_review');
    assert.equal(res.body.service.status, 'pending_review');
});

test('provider pages: none for members not yet approved, none for students to guests', async () => {
    const people = {
        9: { id: 9, fullname: 'Elena T.', role: 'student', created_at: new Date(), providerProfile: null },
        11: { id: 11, fullname: 'Petra K.', role: 'member', created_at: new Date(), providerProfile: { status: 'pending' } },
        12: { id: 12, fullname: 'Marko', role: 'member', created_at: new Date(), providerProfile: { status: 'approved', display_name: 'Selitve Marko s.p.' } },
    };
    prisma.user = { findUnique: async ({ where }) => people[where.id] };
    prisma.serviceOffer = { findMany: async ({ where }) => [offer({ id: 20, owner_id: where.owner_id, owner: undefined })] };
    const ask = async (id, user) => { const res = fakeRes(); await getProvider({ params: { id: String(id) }, user, log: silentLog }, res); return res; };

    assert.equal((await ask(11, { id: 5 })).statusCode, 404);
    assert.equal((await ask(11, { id: 11 })).statusCode, 200, 'they can see their own page');
    assert.equal((await ask(9, undefined)).statusCode, 404);
    assert.equal((await ask(9, { id: 5 })).statusCode, 200);
    const pro = await ask(12, undefined);
    assert.equal(pro.body.provider.name, 'Selitve Marko s.p.');
    assert.equal(pro.body.provider.services.length, 1);
    assert.equal(pro.body.provider.services[0].provider.kind, 'professional');
});

test('saving a provider profile: members wait for approval, students don’t', async () => {
    let saved = null;
    prisma.providerProfile = { findUnique: async () => null, upsert: async ({ create }) => { saved = create; return create; } };
    prisma.user = { findUnique: async ({ where }) => ({ id: where.id, role: where.id === 5 ? 'student' : 'member' }) };
    let res = fakeRes();
    await saveMyProviderProfile({ body: { headline: 'Maths tutor' }, user: { id: 5 }, log: silentLog }, res);
    assert.equal(saved.status, 'approved');
    assert.equal(res.body.needs_approval, false);
    res = fakeRes();
    await saveMyProviderProfile({ body: { provider_type: 'sole_trader', display_name: 'Masaže Ana s.p.', registration_number: '87654321' }, user: { id: 7 }, log: silentLog }, res);
    assert.equal(saved.status, 'pending');
    assert.equal(res.body.profile.status, 'pending');
});

test('hidden offers are visible to their owner only; admin review checks the badge', async () => {
    prisma.serviceOffer = {
        findUnique: async () => offer({ status: 'pending_review', badge: null }),
        update: async ({ data }) => offer({ ...data }),
    };
    prisma.user = { findUnique: async ({ where }) => ({ id: where.id, role: where.id === 1 ? 'admin' : 'student' }) };
    let res = fakeRes();
    await getServiceHandler({ params: { id: '3' }, user: { id: 5 }, log: silentLog }, res);
    assert.equal(res.statusCode, 404);
    res = fakeRes();
    await getServiceHandler({ params: { id: '3' }, user: { id: 9 }, log: silentLog }, res);
    assert.equal(res.statusCode, 200);
    res = fakeRes();
    await getServiceHandler({ params: { id: '3' }, user: { id: 1 }, log: silentLog }, res);
    assert.equal(res.statusCode, 200, 'admins see it to review it');

    res = fakeRes();
    await adminReviewService({ params: { id: '3' }, body: { status: 'active' }, user: { id: 1 }, log: silentLog }, res);
    assert.equal(res.statusCode, 400);
    res = fakeRes();
    await adminReviewService({ params: { id: '3' }, body: { status: 'active', badge: 'court_interpreter' }, user: { id: 1 }, log: silentLog }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.service.badge, 'court_interpreter');
});
