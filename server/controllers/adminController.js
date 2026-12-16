// The admin page (/admin): what waits for a decision, reports, people and the
// history. Every address here is behind requireAdmin (routes/adminRoutes.js).
// Errors are thrown as AppError and answered by lib/errors.js.
// Private chats are never shown here, on purpose.
const models = require('../models/adminModels');
const { approvalNeeds, decidePost, decideUse, checkBlock, readReason } = require('../lib/adminRules');
const { USES } = require('../lib/accounts');
const { AppError } = require('../lib/errors');
const { flatPost } = require('../lib/posts');
const { toId } = require('../lib/parse');
const { userRoom } = require('../services/messageService');

const MAX_LIST = 200;
const PEOPLE_PAGE = 30;
const HISTORY_PAGE = 50;

const number = (value) => (value === null || value === undefined ? null : Number(value));

function readId(value) {
    const id = toId(value);
    if (!id) throw new AppError(404, 'Not found');
    return id;
}
const readPage = (value) => Math.max(1, Math.min(1000, parseInt(value, 10) || 1));

function personDto(p) {
    return p && {
        id: p.id, fullname: p.fullname, email: p.email, phone: p.phone || null, role: p.role, profile_picture: p.profile_picture || null,
        email_verified: p.email_verified, created_at: p.created_at, blocked: Boolean(p.blocked_at),
        uses: p.uses || [],
    };
}

// Everything needed to judge a post without opening it. Admins see the street:
// checking that a place is real is the point.
function postDto(p) {
    return p && {
        id: p.id, type: p.type, title: p.title, description: p.description || '', price: number(p.price), price_type: p.price_type || null,
        city: p.city || null, status: p.status, admin_note: p.admin_note || null, created_at: p.created_at,
        photos: (p.photos || []).map((photo) => photo.url),
        category: p.category || null, condition: p.condition || null,
        listing_type: p.listing_type || null, property_type: p.property_type || null,
        street: p.street || null, postal_code: p.postal_code || null, deposit: number(p.deposit),
        languages: p.languages || [], online: Boolean(p.online), badge: p.badge || null,
        needs: approvalNeeds(p),
        owner: personDto(p.owner),
    };
}

// GET /api/admin/counts: the numbers in the menu
async function counts(req, res) {
    res.json(await models.countWaiting());
}

// GET /api/admin/review: waiting posts and waiting members in one list, oldest first
async function review(req, res) {
    const [posts, uses] = await Promise.all([models.listWaitingPosts(MAX_LIST), models.listWaitingUses(MAX_LIST)]);
    const items = [
        ...posts.map((p) => ({ kind: 'post', created_at: p.created_at, post: postDto(p) })),
        ...uses.map((u) => ({ kind: 'use', created_at: u.created_at, use: u.use, person: personDto(u.user), profile: u.user.providerProfile || null })),
    ].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    res.json({ items });
}

// POST /api/admin/posts/:id/decision { decision: 'approve' | 'reject' | 'remove', reason, badge }
async function reviewPost(req, res) {
    const post = await models.findPost(readId(req.params.id));
    if (!post) throw new AppError(404, 'This post no longer exists.');
    const result = decidePost(post, req.body, req.user.id);
    await models.savePostDecision(post, result, req.user.id);
    req.log.info({ postId: post.id, action: result.action, admin: req.user.id }, 'admin decided about a post');
    res.json({ ok: true, status: result.post.status });
}

// POST /api/admin/people/:id/uses/:use { decision: 'approve' | 'reject', reason }
async function reviewUse(req, res) {
    const row = USES.includes(req.params.use) ? await models.findUse(readId(req.params.id), req.params.use) : null;
    if (!row) throw new AppError(404, 'Not found');
    const result = decideUse(row, req.body, req.user.id);
    await models.saveUseDecision(row, result, req.user.id);
    req.log.info({ userId: row.user_id, action: result.action, admin: req.user.id }, 'admin decided about a member');
    res.json({ ok: true, status: result.data.status });
}

// GET /api/admin/reports?closed=1
async function reports(req, res) {
    const rows = await models.listReports(req.query.closed !== '1', MAX_LIST);
    res.json({
        reports: rows.map((r) => ({
            id: r.id, description: r.description || '', status: r.status, created_at: r.created_at,
            handled_at: r.handled_at, handled_by: r.handler?.fullname || null,
            reporter: personDto(r.reporter),
            reported: personDto(r.reported),
            post: r.post ? postDto(flatPost(r.post)) : null,
        })),
    });
}

// POST /api/admin/reports/:id/close { status: 'handled' | 'dismissed' }
async function closeReport(req, res) {
    const status = req.body?.status;
    if (!['handled', 'dismissed'].includes(status)) throw new AppError(400, 'Choose handled or dismissed.');
    const report = await models.findReport(readId(req.params.id));
    if (!report) throw new AppError(404, 'Not found');
    if (report.status !== 'open') throw new AppError(409, 'Someone already decided about this one. Reload the page.');
    await models.closeReport(report, status, req.user.id);
    req.log.info({ reportId: report.id, status, admin: req.user.id }, 'report closed');
    res.json({ ok: true, status });
}

const peopleRow = (p) => ({ ...personDto(p), posts: p._count.posts, reports: p._count.reportsReceived });

// GET /api/admin/people?q=&blocked=1&page=
async function people(req, res) {
    const search = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    const page = readPage(req.query.page);
    const result = await models.searchPeople({ search, blocked: req.query.blocked === '1', skip: (page - 1) * PEOPLE_PAGE, take: PEOPLE_PAGE });
    res.json({ people: result.people.map(peopleRow), total: result.total, page, pages: Math.max(1, Math.ceil(result.total / PEOPLE_PAGE)) });
}

// GET /api/admin/people/:id
async function person(req, res) {
    const p = await models.findPerson(readId(req.params.id));
    if (!p) throw new AppError(404, 'This account no longer exists.');
    res.json({
        person: { ...peopleRow(p), blocked_reason: p.blocked_reason || null, profile: p.providerProfile || null },
        posts: p.posts.map(({ service, ...post }) => ({
            ...post,
            price: number(post.price),
            needs_badge: service?.category === 'certified_translation' && service.badge !== 'court_interpreter',
        })),
        reports: p.reportsReceived.map((r) => ({ ...r, reporter: r.reporter.fullname })),
    });
}

// POST /api/admin/people/:id/block { reason }: logged out everywhere, posts hidden
async function block(req, res) {
    const p = await models.findPerson(readId(req.params.id));
    if (!p) throw new AppError(404, 'This account no longer exists.');
    checkBlock(p);
    await models.setBlocked(p, readReason(req.body), req.user.id);
    if (req.io) req.io.in(userRoom(p.id)).disconnectSockets(true);
    req.log.info({ userId: p.id, admin: req.user.id }, 'account blocked');
    res.json({ ok: true });
}

// POST /api/admin/people/:id/unblock: everything comes back as it was
async function unblock(req, res) {
    const p = await models.findPerson(readId(req.params.id));
    if (!p) throw new AppError(404, 'This account no longer exists.');
    if (!p.blocked_at) throw new AppError(409, 'This account isn’t blocked.');
    await models.setBlocked(p, null, req.user.id);
    req.log.info({ userId: p.id, admin: req.user.id }, 'account unblocked');
    res.json({ ok: true });
}

// GET /api/admin/history?page=: read only, newest first
async function history(req, res) {
    const page = readPage(req.query.page);
    const { total, actions } = await models.listHistory({ skip: (page - 1) * HISTORY_PAGE, take: HISTORY_PAGE });
    res.json({
        actions: actions.map((a) => ({
            id: a.id, action: a.action, label: a.target_label, note: a.note, created_at: a.created_at,
            admin: a.admin?.fullname || null, user_id: a.target_user_id, post_type: a.post?.type || null,
        })),
        page,
        pages: Math.max(1, Math.ceil(total / HISTORY_PAGE)),
    });
}

module.exports = { counts, review, reviewPost, reviewUse, reports, closeReport, people, person, block, unblock, history };
