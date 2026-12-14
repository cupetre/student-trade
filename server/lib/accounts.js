// Kinds of accounts, in one place.
//
//   student  — signed up with a university email (verified). Uses everything for students.
//   member   — anyone else (any email). Chooses what they use Sidro for:
//                renting out places → landlord_status (pending / approved / rejected)
//                offering services  → a ProviderProfile (pending / approved / rejected)
//              Accounts made before 30 Nov 2026 have role 'landlord': they are
//              members who rent out places, and every check below treats them the same.
//   admin    — you. Services offered by an admin show as "By Sidro".

const MEMBER_ROLES = ['member', 'landlord'];
const USES = ['housing', 'services'];

const isStudent = (user) => Boolean(user) && user.role === 'student';
const isAdmin = (user) => Boolean(user) && user.role === 'admin';
const isMember = (user) => Boolean(user) && MEMBER_ROLES.includes(user.role);

// Turned on "rent out places" (approved or not)
const hostsPlaces = (user) => isMember(user) && Boolean(user.landlord_status);
const approvedHost = (user) => isMember(user) && user.landlord_status === 'approved';

// Who stands behind a service: shown as a tag on every service card
function providerKind(user) {
    if (isAdmin(user)) return 'sidro';
    if (isStudent(user)) return 'student';
    return 'professional';
}

// The roles to filter on for each kind (browse filter "Offered by")
const KIND_ROLES = {
    sidro: ['admin'],
    student: ['student'],
    professional: MEMBER_ROLES,
};

// What a new member account turns on at sign-up: ['housing'], ['services'] or both
function readUses(value) {
    const list = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
    return [...new Set(list.map(String).filter((u) => USES.includes(u)))];
}

module.exports = {
    MEMBER_ROLES, USES, KIND_ROLES,
    isStudent, isAdmin, isMember, hostsPlaces, approvedHost, providerKind, readUses,
};
