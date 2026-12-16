// Posts: one shared row plus a details row, and the words the pages use for a status
const { test } = require('node:test');
const assert = require('node:assert/strict');

const { STATUSES, flatPost, splitPost, pageStatus, storedStatus, isPublic } = require('../lib/posts');

test('a post and its details become one object, and go back apart', () => {
    const row = { id: 7, type: 'market', title: 'Desk', price: '15.00', market: { post_id: 7, category: 'furniture' }, housing: null, service: null };
    assert.deepEqual(flatPost(row), { category: 'furniture', id: 7, type: 'market', title: 'Desk', price: '15.00' });
    assert.equal(flatPost(null), null);

    const { post, details } = splitPost({ title: 'Room', rent_per_person: 300, city: 'Koper', street: 'Ulica 1', spots_open: 1, status: 'live' });
    assert.deepEqual(post, { title: 'Room', price: 300, city: 'Koper', status: 'live' }, 'the rent is the price of a place');
    assert.deepEqual(details, { street: 'Ulica 1', spots_open: 1 });
});

test('each page keeps its own words for a status, both ways', () => {
    assert.equal(pageStatus('market', 'live'), 'available');
    assert.equal(pageStatus('housing', 'done'), 'filled');
    assert.equal(pageStatus('service', 'waiting'), 'pending_review');
    assert.equal(pageStatus('service', 'removed'), 'removed');
    for (const type of ['market', 'housing', 'service']) {
        for (const status of STATUSES) assert.equal(storedStatus(type, pageStatus(type, status)), status);
    }
    assert.equal(storedStatus('housing', 'sold'), null);
    assert.equal(storedStatus('housing', undefined), null);
});

test('everyone sees live posts, and sold items; nothing from a blocked account', () => {
    const owner = { blocked_at: null };
    assert.equal(isPublic({ type: 'housing', status: 'live', owner }), true);
    assert.equal(isPublic({ type: 'housing', status: 'done', owner }), false);
    assert.equal(isPublic({ type: 'market', status: 'done', owner }), true);
    assert.equal(isPublic({ type: 'market', status: 'removed', owner }), false);
    assert.equal(isPublic({ type: 'market', status: 'live', owner: { blocked_at: new Date() } }), false);
    assert.equal(isPublic(null), false);
});
