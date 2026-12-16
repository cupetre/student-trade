// What an admin may decide, and what each decision changes. No database here
// (tests/admin.test.js); controllers/adminController.js saves the result
// together with a row in the history (AdminAction).

const { AppError } = require('./errors');
const { isAdmin, isMember, approvedHost, approvedProvider } = require('./accounts');
const { approvalBadge, ServiceInputError } = require('./serviceRules');

const MAX_REASON = 300;

// The short reason an admin writes. The owner sees it on a rejected or removed
// post; for a blocked account only admins do.
function readReason(body, { required = true } = {}) {
    const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
    if (required && reason.length < 3) throw new AppError(400, 'Write a short reason.', { fields: { reason: 'Write a short reason.' } });
    if (reason.length > MAX_REASON) throw new AppError(400, `Keep the reason under ${MAX_REASON} characters.`, { fields: { reason: `Keep the reason under ${MAX_REASON} characters.` } });
    return reason || null;
}

// From which status each decision makes sense. Approving also brings back a
// post that was rejected or removed by mistake.
const POST_DECISIONS = {
    approve: { from: ['waiting', 'rejected', 'removed'], action: 'approve_post' },
    reject: { from: ['waiting'], action: 'reject_post' },
    remove: { from: ['waiting', 'live', 'paused', 'done', 'archived'], action: 'remove_post' },
};

// Why a waiting post can't go live yet, so the page can say it before anyone clicks:
// 'person' = its owner isn't approved for this, 'badge' = the court interpreter badge is needed
function approvalNeeds(post) {
    const needs = [];
    if (post.type === 'housing' && isMember(post.owner) && !approvedHost(post.owner)) needs.push('person');
    if (post.type === 'service' && !approvedProvider(post.owner)) needs.push('person');
    if (post.type === 'service' && post.category === 'certified_translation' && post.badge !== 'court_interpreter') needs.push('badge');
    return needs;
}

// { post, details, action, note }: what to save for a decision about a (flat) post
function decidePost(post, body, adminId, now = new Date()) {
    const decision = POST_DECISIONS[body?.decision];
    if (!decision) throw new AppError(400, 'Choose what to do with this post.');
    if (!decision.from.includes(post.status)) throw new AppError(409, 'Someone already decided about this one. Reload the page.');

    const reviewed = { reviewed_at: now, reviewed_by: adminId };
    if (body.decision !== 'approve') {
        const note = readReason(body);
        const status = body.decision === 'reject' ? 'rejected' : 'removed';
        return { post: { ...reviewed, status, admin_note: note }, details: {}, action: decision.action, note };
    }

    if (post.owner.blocked_at) throw new AppError(400, 'This person is blocked. Unblock them first.');
    if (post.type === 'housing' && approvalNeeds(post).includes('person')) {
        throw new AppError(400, 'Approve the person for renting out places first.');
    }
    const details = {};
    if (post.type === 'service') {
        try {
            details.badge = approvalBadge(post, body);
        } catch (err) {
            if (err instanceof ServiceInputError) throw new AppError(400, err.message);
            throw err;
        }
    }
    return { post: { ...reviewed, status: 'live', admin_note: null }, details, action: decision.action, note: null };
}

// A member's request to rent out places or offer services. An earlier decision can be changed.
function decideUse(row, body, adminId, now = new Date()) {
    const approve = body?.decision === 'approve';
    if (!approve && body?.decision !== 'reject') throw new AppError(400, 'Pick approve or reject.');
    const status = approve ? 'approved' : 'rejected';
    if (row.status === status) throw new AppError(409, 'Someone already decided about this one. Reload the page.');
    const note = approve ? null : readReason(body);
    return {
        data: { status, reject_reason: note, reviewed_at: now, reviewed_by: adminId },
        action: `${approve ? 'approve' : 'reject'}_${row.use}`,
        note,
    };
}

// Throws when this account can't be blocked
function checkBlock(person) {
    if (isAdmin(person)) throw new AppError(400, 'Admin accounts can’t be blocked.');
    if (person.blocked_at) throw new AppError(409, 'This account is already blocked.');
}

module.exports = { MAX_REASON, readReason, approvalNeeds, decidePost, decideUse, checkBlock };
