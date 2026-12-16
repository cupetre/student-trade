// Marketplace items: posts of type "market" (see lib/posts.js)
const prisma = require('../lib/prisma');
const { flatPost, splitPost, OWNER_NOT_BLOCKED } = require('../lib/posts');

const OWNER_PUBLIC = { select: { id: true, fullname: true, profile_picture: true } };
const PHOTOS = { orderBy: [{ position: 'asc' }, { id: 'asc' }], select: { id: true, url: true, position: true } };
const COVER = { ...PHOTOS, take: 1 };

// Only this viewer's "liked" row, to know whether the heart is filled.
// Guests (no viewer) get no row at all.
function likedBy(viewerId) {
    return { where: { user_id: viewerId ?? -1 }, select: { user_id: true } };
}

// Sold, or back for sale. Only from one of those two: an item an admin took down stays down.
async function setItemStatus({ id, owner_id, status }) {
    return prisma.post.updateMany({
        where: { id, owner_id, type: 'market', status: { in: ['live', 'done'] } },
        data: { status, done_at: status === 'done' ? new Date() : null },
    });
}

// A new item with its photos (the first one is the cover). Items go live straight away.
async function addListing(data, photoUrls = []) {
    const { post, details } = splitPost(data);
    return flatPost(await prisma.post.create({
        data: {
            ...post,
            type: 'market',
            status: 'live',
            market: { create: details },
            photos: { create: photoUrls.map((url, position) => ({ url, position })) },
        },
        include: { market: true, photos: PHOTOS },
    }));
}

// Edits an item: removes the chosen photos and adds the new ones at the end. One transaction.
async function updateItemWithPhotos({ id, owner_id, data, removePhotoIds = [], newPhotoUrls = [] }) {
    const { post, details } = splitPost(data);
    return prisma.$transaction(async (tx) => {
        const item = await tx.post.findFirst({ where: { id, owner_id, type: 'market' }, select: { id: true } });
        if (!item) return { count: 0 };
        if (removePhotoIds.length) await tx.postPhoto.deleteMany({ where: { post_id: id, id: { in: removePhotoIds } } });
        if (newPhotoUrls.length) {
            const last = await tx.postPhoto.aggregate({ where: { post_id: id }, _max: { position: true } });
            const start = (last._max.position ?? -1) + 1;
            await tx.postPhoto.createMany({ data: newPhotoUrls.map((url, i) => ({ post_id: id, url, position: start + i })) });
        }
        await tx.post.update({ where: { id }, data: { ...post, market: { update: details } } });
        return { count: 1 };
    });
}

// Browse: everyone else's items, filtered, one page at a time
async function searchListings({ where, orderBy, skip, take, viewerId }) {
    const [items, total] = await Promise.all([
        prisma.post.findMany({ where, orderBy, skip, take, include: { market: true, owner: OWNER_PUBLIC, savedBy: likedBy(viewerId), photos: COVER } }),
        prisma.post.count({ where }),
    ]);
    return { items: items.map(flatPost), total };
}

async function fetchMyListings({ owner_id }) {
    const items = await prisma.post.findMany({
        where: { owner_id, type: 'market' },
        orderBy: { created_at: 'desc' },
        include: { market: true, owner: OWNER_PUBLIC, photos: COVER },
    });
    return items.map(flatPost);
}

// One item with what the item window shows about the seller
async function findListing(id, viewerId) {
    return flatPost(await prisma.post.findUnique({
        where: { id, type: 'market' },
        include: {
            market: true,
            savedBy: likedBy(viewerId),
            photos: PHOTOS,
            owner: {
                select: {
                    id: true, fullname: true, profile_picture: true, role: true, blocked_at: true,
                    studentProfile: { select: { university: true, faculty: true, birth_date: true } },
                },
            },
        },
    }));
}

// Only what's needed to check a pin change and to write the first message
async function findListingBasics(id) {
    return prisma.post.findUnique({
        where: { id, type: 'market' },
        select: {
            id: true, type: true, owner_id: true, title: true, status: true,
            latitude: true, longitude: true, public_latitude: true, public_longitude: true,
            photos: PHOTOS,
            owner: { select: { blocked_at: true } },
        },
    });
}

async function removeListing({ id, owner_id }) {
    return prisma.post.deleteMany({ where: { id, owner_id, type: 'market' } });
}

// What I liked, newest like first (sold ones stay in the list, marked as sold)
async function listSavedItems(user_id) {
    const rows = await prisma.savedPost.findMany({
        where: { user_id, post: { type: 'market', status: { in: ['live', 'done'] }, ...OWNER_NOT_BLOCKED } },
        orderBy: [{ created_at: 'desc' }, { post_id: 'desc' }],
        include: { post: { include: { market: true, owner: OWNER_PUBLIC, savedBy: likedBy(user_id), photos: COVER } } },
    });
    return rows.map((row) => flatPost(row.post));
}

module.exports = {
    setItemStatus,
    addListing,
    searchListings,
    fetchMyListings,
    findListing,
    findListingBasics,
    removeListing,
    listSavedItems,
    updateItemWithPhotos,
};
