// Kinds of accounts, in one place.
//
//   student  — signed up with a university email (verified). Uses everything for students.
//   member   — anyone else (any email). Chooses what they use Sidro for, one
//              MemberUse row each, approved by an admin (waiting / approved / rejected):
//                housing  — renting out places
//                services — offering services
//   admin    — you. Services offered by an admin show as "By Sidro".
//
// `user.uses` has to be loaded for the checks about uses (USES_FIELDS below).

const USES = ['housing', 'services'];
const USES_FIELDS = { select: { use: true, status: true } };

const isStudent = (user) => Boolean(user) && user.role === 'student';
const isAdmin = (user) => Boolean(user) && user.role === 'admin';
const isMember = (user) => Boolean(user) && user.role === 'member';

// waiting | approved | rejected, or null when the member doesn't use Sidro for it
function useStatus(user, use) {
    if (!isMember(user)) return null;
    return (user.uses || []).find((u) => u.use === use)?.status || null;
}

// Turned on "rent out places" (approved or not)
const hostsPlaces = (user) => Boolean(useStatus(user, 'housing'));
const approvedHost = (user) => useStatus(user, 'housing') === 'approved';
// Students and Sidro itself need no approval to offer services, members do
const approvedProvider = (user) => Boolean(user) && (!isMember(user) || useStatus(user, 'services') === 'approved');

// The pages call a use that waits for an admin "pending"
const pageUseStatus = (status) => (status === 'waiting' ? 'pending' : status || null);

// Who stands behind a service: shown as a tag on every service card
function providerKind(user) {
    if (isAdmin(user)) return 'sidro';
    if (isStudent(user)) return 'student';
    return 'professional';
}

// The role to filter on for each kind (browse filter "Offered by")
const KIND_ROLES = { sidro: 'admin', student: 'student', professional: 'member' };

// What a new member account turns on at sign-up: ['housing'], ['services'] or both
function readUses(value) {
    const list = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
    return [...new Set(list.map(String).filter((u) => USES.includes(u)))];
}

// The MemberUse rows for what someone turned on. In development renting out
// places is approved straight away (HOUSING_AUTO_APPROVE=true); services always wait.
function newUseRows(uses) {
    const now = process.env.HOUSING_AUTO_APPROVE === 'true';
    return uses.map((use) => ({ use, status: use === 'housing' && now ? 'approved' : 'waiting' }));
}

module.exports = {
    USES, USES_FIELDS, KIND_ROLES,
    isStudent, isAdmin, isMember, useStatus, hostsPlaces, approvedHost, approvedProvider,
    pageUseStatus, providerKind, readUses, newUseRows,
};
