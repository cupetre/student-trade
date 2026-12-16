// Places: posts of type "housing" (see lib/posts.js)
const prisma = require('../lib/prisma');
const { USES_FIELDS } = require('../lib/accounts');
const { flatPost, splitPost, OWNER_NOT_BLOCKED } = require('../lib/posts');

const OWNER_PUBLIC = { select: { id: true, fullname: true, profile_picture: true, role: true, blocked_at: true, uses: USES_FIELDS } };
const PHOTOS = { orderBy: [{ position: 'asc' }, { id: 'asc' }] };

function withViewer(viewerId) {
    return {
        housing: true,
        owner: OWNER_PUBLIC,
        photos: PHOTOS,
        // Only this viewer's "saved" row, to know whether the heart is filled
        savedBy: { where: { user_id: viewerId }, select: { user_id: true } },
    };
}

async function findUserForHousing(id) {
    return prisma.user.findUnique({
        where: { id },
        select: { id: true, role: true, uses: USES_FIELDS, email_verified: true },
    });
}

async function createListing(data, photoUrls) {
    const { post, details } = splitPost(data);
    return flatPost(await prisma.post.create({
        data: {
            ...post,
            type: 'housing',
            housing: { create: details },
            photos: { create: photoUrls.map((url, position) => ({ url, position })) },
        },
        include: { housing: true, photos: PHOTOS },
    }));
}

async function findListing(id, viewerId) {
    return flatPost(await prisma.post.findUnique({ where: { id, type: 'housing' }, include: withViewer(viewerId) }));
}

async function findListingOwnerAndStatus(id) {
    return flatPost(await prisma.post.findUnique({
        where: { id, type: 'housing' },
        select: {
            id: true, type: true, owner_id: true, status: true, title: true, photos: { select: { id: true, position: true } },
            owner: { select: { blocked_at: true } },
            // to tell whether the address or the pin moved
            city: true, latitude: true, longitude: true, public_latitude: true, public_longitude: true,
            // listing_type is for the wording of the first message
            housing: { select: { listing_type: true, street: true, postal_code: true } },
        },
    }));
}

async function searchListings({ where, orderBy, skip, take, viewerId }) {
    const [items, total] = await prisma.$transaction([
        prisma.post.findMany({ where, orderBy, skip, take, include: withViewer(viewerId) }),
        prisma.post.count({ where }),
    ]);
    return { items: items.map(flatPost), total };
}

async function listOwnListings(ownerId) {
    const rows = await prisma.post.findMany({
        where: { owner_id: ownerId, type: 'housing' },
        orderBy: { created_at: 'desc' },
        include: withViewer(ownerId),
    });
    return rows.map(flatPost);
}

async function listSavedListings(userId) {
    const rows = await prisma.savedPost.findMany({
        where: { user_id: userId, post: { type: 'housing', status: 'live', ...OWNER_NOT_BLOCKED } },
        orderBy: [{ created_at: 'desc' }, { post_id: 'desc' }],
        include: { post: { include: withViewer(userId) } },
    });
    return rows.map((r) => flatPost(r.post));
}

// Edits the listing, removes chosen photos and appends new ones in one transaction
async function updateListing(id, data, { removePhotoIds = [], newPhotoUrls = [], startPosition = 0 }) {
    const { post, details } = splitPost(data);
    return prisma.$transaction(async (tx) => {
        if (removePhotoIds.length) {
            await tx.postPhoto.deleteMany({ where: { post_id: id, id: { in: removePhotoIds } } });
        }
        if (newPhotoUrls.length) {
            await tx.postPhoto.createMany({
                data: newPhotoUrls.map((url, i) => ({ post_id: id, url, position: startPosition + i })),
            });
        }
        return tx.post.update({ where: { id }, data: { ...post, housing: { update: details } } });
    });
}

async function setListingStatus(id, status) {
    return prisma.post.update({ where: { id }, data: { status, done_at: status === 'done' ? new Date() : null } });
}

async function deleteListing(id) {
    return prisma.post.delete({ where: { id } });
}

module.exports = {
    findUserForHousing,
    createListing,
    findListing,
    findListingOwnerAndStatus,
    searchListings,
    listOwnListings,
    listSavedListings,
    updateListing,
    setListingStatus,
    deleteListing,
};
