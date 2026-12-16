// Database access for the admin page (/admin). Every decision is saved together
// with its row in the history, in one transaction.
const prisma = require('../lib/prisma');
const { USES_FIELDS } = require('../lib/accounts');
const { flatPost, OWNER_NOT_BLOCKED } = require('../lib/posts');

const PERSON = {
    id: true, fullname: true, email: true, phone: true, role: true, profile_picture: true,
    email_verified: true, created_at: true, blocked_at: true, uses: USES_FIELDS,
};
const PROVIDER = {
    select: {
        display_name: true, headline: true, about: true, provider_type: true, registration_number: true,
        website: true, city: true, languages: true,
    },
};
const POST = {
    market: true, housing: true, service: true,
    photos: { orderBy: [{ position: 'asc' }, { id: 'asc' }], select: { url: true } },
    owner: { select: PERSON },
};

const WAITING_POST = { status: 'waiting', ...OWNER_NOT_BLOCKED };
const WAITING_USE = { status: 'waiting', user: { blocked_at: null } };

async function countWaiting() {
    const [posts, uses, reports] = await Promise.all([
        prisma.post.count({ where: WAITING_POST }),
        prisma.memberUse.count({ where: WAITING_USE }),
        prisma.report.count({ where: { status: 'open' } }),
    ]);
    return { review: posts + uses, reports };
}

async function listWaitingPosts(take) {
    const posts = await prisma.post.findMany({ where: WAITING_POST, orderBy: { created_at: 'asc' }, take, include: POST });
    return posts.map(flatPost);
}

const listWaitingUses = (take) => prisma.memberUse.findMany({
    where: WAITING_USE,
    orderBy: { created_at: 'asc' },
    take,
    include: { user: { select: { ...PERSON, providerProfile: PROVIDER } } },
});

const findPost = async (id) => flatPost(await prisma.post.findUnique({ where: { id }, include: POST }));

// `from` is the status the decision was made on: if it changed meanwhile, nothing is saved (P2025)
function savePostDecision(target, { post, details, action, note }, adminId) {
    return prisma.$transaction([
        prisma.post.update({
            where: { id: target.id, status: target.status },
            data: { ...post, ...(Object.keys(details).length ? { [target.type]: { update: details } } : {}) },
        }),
        prisma.adminAction.create({
            data: { admin_id: adminId, action, post_id: target.id, target_user_id: target.owner_id, target_label: target.title, note },
        }),
    ]);
}

const findUse = (user_id, use) => prisma.memberUse.findUnique({
    where: { user_id_use: { user_id, use } },
    include: { user: { select: { fullname: true } } },
});

function saveUseDecision(row, { data, action, note }, adminId) {
    return prisma.$transaction([
        prisma.memberUse.update({ where: { user_id_use: { user_id: row.user_id, use: row.use }, status: row.status }, data }),
        prisma.adminAction.create({
            data: { admin_id: adminId, action, target_user_id: row.user_id, target_label: row.user.fullname, note },
        }),
    ]);
}

// ---------- reports ----------

const listReports = (open, take) => prisma.report.findMany({
    where: open ? { status: 'open' } : { status: { not: 'open' } },
    orderBy: open ? { created_at: 'asc' } : { handled_at: 'desc' },
    take,
    include: {
        reporter: { select: PERSON },
        reported: { select: PERSON },
        post: { include: POST },
        handler: { select: { fullname: true } },
    },
});

const findReport = (id) => prisma.report.findUnique({ where: { id }, include: { reported: { select: { fullname: true } } } });

function closeReport(report, status, adminId) {
    return prisma.$transaction([
        prisma.report.update({ where: { id: report.id, status: 'open' }, data: { status, handled_at: new Date(), handled_by: adminId } }),
        prisma.adminAction.create({
            data: {
                admin_id: adminId, action: status === 'handled' ? 'handle_report' : 'dismiss_report', report_id: report.id,
                post_id: report.post_id, target_user_id: report.reported_id, target_label: report.reported.fullname,
            },
        }),
    ]);
}

// ---------- people ----------

const COUNTS = { _count: { select: { posts: true, reportsReceived: true } } };

async function searchPeople({ search, blocked, skip, take }) {
    const where = {
        ...(blocked ? { blocked_at: { not: null } } : {}),
        ...(search ? { OR: [
            { fullname: { contains: search, mode: 'insensitive' } },
            { email: { contains: search, mode: 'insensitive' } },
        ] } : {}),
    };
    const [total, people] = await Promise.all([
        prisma.user.count({ where }),
        prisma.user.findMany({ where, orderBy: { created_at: 'desc' }, skip, take, select: { ...PERSON, ...COUNTS } }),
    ]);
    return { total, people };
}

const findPerson = (id) => prisma.user.findUnique({
    where: { id },
    select: {
        ...PERSON,
        ...COUNTS,
        blocked_reason: true,
        uses: { select: { use: true, status: true, reject_reason: true, created_at: true } },
        providerProfile: PROVIDER,
        posts: {
            orderBy: { created_at: 'desc' },
            take: 50,
            select: {
                id: true, type: true, title: true, status: true, price: true, city: true, created_at: true, admin_note: true,
                service: { select: { category: true, badge: true } },
            },
        },
        reportsReceived: {
            orderBy: { created_at: 'desc' },
            take: 20,
            select: { id: true, description: true, status: true, created_at: true, reporter: { select: { fullname: true } } },
        },
    },
});

function setBlocked(person, reason, adminId) {
    const blocking = reason !== null;
    return prisma.$transaction([
        prisma.user.update({
            where: { id: person.id },
            data: blocking ? { blocked_at: new Date(), blocked_reason: reason } : { blocked_at: null, blocked_reason: null },
        }),
        prisma.adminAction.create({
            data: {
                admin_id: adminId, action: blocking ? 'block_user' : 'unblock_user',
                target_user_id: person.id, target_label: person.fullname, note: reason,
            },
        }),
    ]);
}

// ---------- history ----------

async function listHistory({ skip, take }) {
    const [total, actions] = await Promise.all([
        prisma.adminAction.count(),
        prisma.adminAction.findMany({
            orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
            skip,
            take,
            include: { admin: { select: { fullname: true } }, post: { select: { type: true } } },
        }),
    ]);
    return { total, actions };
}

module.exports = {
    countWaiting, listWaitingPosts, listWaitingUses, findPost, savePostDecision, findUse, saveUseDecision,
    listReports, findReport, closeReport, searchPeople, findPerson, setBlocked, listHistory,
};
