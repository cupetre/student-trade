// Services database access (tables: ServiceOffer, ProviderProfile)
const prisma = require('../lib/prisma');
const { VISIBLE_OWNER } = require('../lib/serviceRules');

const PROVIDER_FIELDS = {
    display_name: true, headline: true, about: true, provider_type: true, website: true,
    city: true, languages: true, status: true,
};
// Who offers a service: enough to tell students, professionals and Sidro apart
const OWNER = {
    select: {
        id: true, fullname: true, profile_picture: true, role: true, created_at: true,
        providerProfile: { select: PROVIDER_FIELDS },
    },
};

const findUserRole = (id) => prisma.user.findUnique({
    where: { id },
    select: { id: true, role: true, email_verified: true, landlord_status: true, providerProfile: { select: { status: true } } },
});

async function browseServices(where, { page, pageSize, orderBy }) {
    const [total, offers] = await Promise.all([
        prisma.serviceOffer.count({ where }),
        prisma.serviceOffer.findMany({ where, include: { owner: OWNER }, orderBy, skip: (page - 1) * pageSize, take: pageSize }),
    ]);
    return { total, offers };
}

// Sidro's own services, shown in a band on top of the browse page
const listSidroServices = () => prisma.serviceOffer.findMany({
    where: { status: 'active', owner: { role: 'admin' } },
    include: { owner: OWNER },
    orderBy: { created_at: 'asc' },
    take: 6,
});

const findService = (id) => prisma.serviceOffer.findUnique({ where: { id }, include: { owner: OWNER } });
const listMyServices = (owner_id) => prisma.serviceOffer.findMany({ where: { owner_id }, include: { owner: OWNER }, orderBy: { created_at: 'desc' } });
const createService = (owner_id, data) => prisma.serviceOffer.create({ data: { ...data, owner_id }, include: { owner: OWNER } });
const updateService = (id, data) => prisma.serviceOffer.update({ where: { id }, data, include: { owner: OWNER } });
const deleteService = (id) => prisma.serviceOffer.delete({ where: { id } });
const countMyOpenServices = (owner_id) => prisma.serviceOffer.count({ where: { owner_id, status: { in: ['pending_review', 'active', 'paused'] } } });

const listServicesForReview = () => prisma.serviceOffer.findMany({
    where: { status: { in: ['pending_review', 'active', 'paused', 'rejected'] } },
    include: { owner: { select: { ...OWNER.select, email: true } } },
    orderBy: [{ status: 'asc' }, { created_at: 'desc' }],
    take: 200,
});

// ---------- provider profiles ----------

const findMyProviderProfile = (user_id) => prisma.providerProfile.findUnique({ where: { user_id } });
const saveProviderProfile = (user_id, data) => prisma.providerProfile.upsert({
    where: { user_id },
    create: { user_id, ...data },
    update: data,
});

// A provider's public page: the person, their profile and their live services
const findProvider = (id) => prisma.user.findUnique({ where: { id }, select: OWNER.select });
const listProviderServices = (owner_id) => prisma.serviceOffer.findMany({
    where: { owner_id, status: 'active', ...VISIBLE_OWNER },
    orderBy: [{ badge: { sort: 'asc', nulls: 'last' } }, { created_at: 'desc' }],
});
const countLiveServices = (owner_id) => prisma.serviceOffer.count({ where: { owner_id, status: 'active' } });

const listProvidersForReview = () => prisma.providerProfile.findMany({
    where: { user: { role: { in: ['member', 'landlord'] } } },
    include: { user: { select: { id: true, fullname: true, email: true, phone: true, created_at: true, email_verified: true } } },
    orderBy: [{ status: 'asc' }, { created_at: 'desc' }],
    take: 200,
});
const setProviderStatus = (user_id, status) => prisma.providerProfile.update({
    where: { user_id },
    data: { status, reviewed_at: new Date() },
});

module.exports = {
    findUserRole, browseServices, listSidroServices, findService, listMyServices, createService, updateService,
    deleteService, countMyOpenServices, listServicesForReview,
    findMyProviderProfile, saveProviderProfile, findProvider, listProviderServices, countLiveServices,
    listProvidersForReview, setProviderStatus,
};
