// Services: posts of type "service" (see lib/posts.js), and provider profiles
const prisma = require('../lib/prisma');
const { USES_FIELDS } = require('../lib/accounts');
const { flatPost, splitPost } = require('../lib/posts');
const { VISIBLE_OWNER } = require('../lib/serviceRules');

const PROVIDER_FIELDS = {
    display_name: true, headline: true, about: true, provider_type: true, website: true,
    city: true, languages: true,
};
// Who offers a service: enough to tell students, professionals and Sidro apart
const OWNER = {
    select: {
        id: true, fullname: true, profile_picture: true, role: true, created_at: true, blocked_at: true,
        uses: USES_FIELDS,
        providerProfile: { select: PROVIDER_FIELDS },
    },
};

const findUserRole = (id) => prisma.user.findUnique({
    where: { id },
    select: { id: true, role: true, email_verified: true, uses: USES_FIELDS },
});

const WITH_OWNER = { service: true, owner: OWNER };

async function browseServices(where, { page, pageSize, orderBy }) {
    const [total, offers] = await Promise.all([
        prisma.post.count({ where }),
        prisma.post.findMany({ where, include: WITH_OWNER, orderBy, skip: (page - 1) * pageSize, take: pageSize }),
    ]);
    return { total, offers: offers.map(flatPost) };
}

// Sidro's own services, shown in a band on top of the browse page
async function listSidroServices() {
    const offers = await prisma.post.findMany({
        where: { type: 'service', status: 'live', owner: { role: 'admin' } },
        include: WITH_OWNER,
        orderBy: { created_at: 'asc' },
        take: 6,
    });
    return offers.map(flatPost);
}

const findService = async (id) => flatPost(await prisma.post.findUnique({ where: { id, type: 'service' }, include: WITH_OWNER }));

async function listMyServices(owner_id) {
    const offers = await prisma.post.findMany({ where: { owner_id, type: 'service' }, include: WITH_OWNER, orderBy: { created_at: 'desc' } });
    return offers.map(flatPost);
}

async function createService(owner_id, data) {
    const { post, details } = splitPost(data);
    return flatPost(await prisma.post.create({ data: { ...post, type: 'service', owner_id, service: { create: details } }, include: WITH_OWNER }));
}

async function updateService(id, data) {
    const { post, details } = splitPost(data);
    return flatPost(await prisma.post.update({ where: { id }, data: { ...post, service: { update: details } }, include: WITH_OWNER }));
}

const deleteService = (id) => prisma.post.delete({ where: { id } });
const countMyOpenServices = (owner_id) => prisma.post.count({ where: { owner_id, type: 'service', status: { in: ['waiting', 'live', 'paused'] } } });

// ---------- provider profiles ----------

const findMyProviderProfile = (user_id) => prisma.providerProfile.findUnique({ where: { user_id } });

// The profile and, for a member, whether it waits for an admin: in one transaction,
// so a changed business name can never stay approved
async function saveProviderProfile(user_id, data, useStatus) {
    return prisma.$transaction(async (tx) => {
        if (useStatus) {
            const review = useStatus === 'waiting' ? { status: 'waiting', reject_reason: null } : { status: useStatus };
            await tx.memberUse.upsert({
                where: { user_id_use: { user_id, use: 'services' } },
                create: { user_id, use: 'services', ...review },
                update: review,
            });
        }
        return tx.providerProfile.upsert({ where: { user_id }, create: { user_id, ...data }, update: data });
    });
}

// A provider's public page: the person, their profile and their live services
const findProvider = (id) => prisma.user.findUnique({ where: { id }, select: OWNER.select });
async function listProviderServices(owner_id) {
    const offers = await prisma.post.findMany({
        where: { owner_id, type: 'service', status: 'live', ...VISIBLE_OWNER },
        include: { service: true },
        orderBy: [{ service: { badge: { sort: 'asc', nulls: 'last' } } }, { created_at: 'desc' }],
    });
    return offers.map(flatPost);
}

module.exports = {
    findUserRole, browseServices, listSidroServices, findService, listMyServices, createService, updateService,
    deleteService, countMyOpenServices,
    findMyProviderProfile, saveProviderProfile, findProvider, listProviderServices,
};
