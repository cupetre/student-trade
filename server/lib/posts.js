// Posts: everything people publish is a row in Post (what all three types have)
// plus one row in MarketDetails, HousingDetails or ServiceDetails. This file puts
// the two together and takes them apart, so the rest of the server works with one
// flat object. No database here (tests/posts.test.js).

const TYPES = ['market', 'housing', 'service'];
const STATUSES = ['waiting', 'live', 'paused', 'done', 'rejected', 'removed', 'archived'];

// The columns of Post itself; everything else an item, place or service has is in its details row
const POST_FIELDS = [
    'owner_id', 'title', 'description', 'price', 'city',
    'latitude', 'longitude', 'public_latitude', 'public_longitude',
    'status', 'admin_note', 'reviewed_at', 'reviewed_by', 'done_at', 'created_at',
];

// The housing form says what the price is: the rent per person, per month
const RENAMED = { rent_per_person: 'price' };

// { id, title, price, market: { category } } -> { id, title, price, category }
function flatPost(post) {
    if (!post) return post;
    const { market, housing, service, ...common } = post;
    const { post_id, ...details } = market || housing || service || {};
    return { ...details, ...common };
}

// The other way round: { title, category } -> { post: { title }, details: { category } }
function splitPost(data) {
    const post = {};
    const details = {};
    for (const [key, value] of Object.entries(data)) {
        const name = RENAMED[key] || key;
        (POST_FIELDS.includes(name) ? post : details)[name] = value;
    }
    return { post, details };
}

// The website's addresses answer with the words each page has always used:
// a desk is "available", a room "active". Only the words that differ are here.
const PAGE_WORDS = {
    market: { live: 'available', done: 'sold' },
    housing: { live: 'active', waiting: 'pending_review', done: 'filled' },
    service: { live: 'active', waiting: 'pending_review' },
};
const pageStatus = (type, status) => PAGE_WORDS[type]?.[status] || status;
// The word a page sent, as we store it; null when that type doesn't have it
const storedStatus = (type, word) => STATUSES.find((status) => pageStatus(type, status) === word) || null;

// Posts of a blocked account are hidden, whatever their status (nothing is
// changed on the post, so unblocking brings everything back)
const OWNER_NOT_BLOCKED = { owner: { blocked_at: null } };

// May anyone see this post? Sold items stay visible (likes and chats link to them).
function isPublic(post) {
    if (!post || post.owner?.blocked_at) return false;
    return post.status === 'live' || (post.type === 'market' && post.status === 'done');
}

// For an owner who tries to change a post an admin took down
const REMOVED_MESSAGE = 'We took this down, so it can’t be changed.';

module.exports = { TYPES, STATUSES, OWNER_NOT_BLOCKED, REMOVED_MESSAGE, flatPost, splitPost, pageStatus, storedStatus, isPublic };
