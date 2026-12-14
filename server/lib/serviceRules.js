// Services: anyone with an approved account offers services to students —
// students, professionals (member accounts) and Sidro itself. Lists, checks and
// the shape of an offer and a provider as the pages read them. No database here
// (tests/services.test.js). Who's who: lib/accounts.js.

const { providerKind, isMember, KIND_ROLES } = require('./accounts');

// Not offered on purpose: doing someone's exam, assignment or graded project
// (tutoring and help are fine), and health services such as massage or
// chiropractic until we know what proof of qualification to ask for.
const CATEGORIES = [
    'certified_translation', // only court interpreters: an admin checks the official register and gives the badge
    'translation',
    'tutoring',              // lessons and exam prep
    'it',                    // coding lessons, code review, websites and apps for businesses
    'creative',              // design, presentations, photo, video, music
    'paperwork',             // going with someone to the upravna enota, filling in forms
    'moving',
    'repairs',
    'other',
];
const PROVIDER_KINDS = ['sidro', 'student', 'professional'];
const PROVIDER_TYPES = ['individual', 'sole_trader', 'company'];
const PROVIDER_STATUSES = ['pending', 'approved', 'rejected'];
const SORTS = ['newest', 'price_asc', 'price_desc'];
const PRICE_TYPES = ['fixed', 'hourly', 'per_page', 'free', 'ask'];
const STATUSES = ['pending_review', 'active', 'paused', 'rejected'];
const BADGES = ['court_interpreter'];
// The same codes as the rental profile's languages (client/src/lib/profileOptions.js)
const LANGUAGES = [
    'sl', 'en', 'mk', 'hr', 'sr', 'bs', 'sq', 'it', 'de', 'fr', 'es', 'pt', 'nl', 'pl', 'cs', 'sk', 'hu',
    'ro', 'bg', 'el', 'tr', 'uk', 'ru', 'ar', 'zh', 'hi', 'ja', 'ko', 'fa',
];
const MAX_LANGUAGES = 8;
const MAX_MESSAGE = 1000;
const PAGE_SIZE = 30;

class ServiceInputError extends Error {
    constructor(message, field) { super(message); this.field = field; }
}
const fail = (message, field) => { throw new ServiceInputError(message, field); };

function text(value, max, field, { required = false, min = 0 } = {}) {
    const s = typeof value === 'string' ? value.trim() : '';
    if (!s) {
        if (required) fail('This field is required.', field);
        return null;
    }
    if (s.length < min) fail(`Write at least ${min} characters.`, field);
    if (s.length > max) fail(`Keep it under ${max} characters.`, field);
    return s;
}

// What a student sends from the offer form
function validateServiceInput(body = {}) {
    if (!CATEGORIES.includes(body.category)) fail('Pick a category.', 'category');
    const title = text(body.title, 120, 'title', { required: true, min: 5 });
    const description = text(body.description, 3000, 'description', { required: true, min: 20 });

    const rawLangs = Array.isArray(body.languages) ? body.languages : [];
    const languages = [...new Set(rawLangs.filter((l) => LANGUAGES.includes(l)))];
    if (!languages.length) fail('Pick at least one language.', 'languages');
    if (languages.length > MAX_LANGUAGES) fail(`Pick at most ${MAX_LANGUAGES} languages.`, 'languages');
    if (body.category === 'certified_translation' && languages.length < 2) {
        fail('Pick the languages you translate between (at least two).', 'languages');
    }

    const price_type = body.price_type || 'ask';
    if (!PRICE_TYPES.includes(price_type)) fail('Pick how you charge.', 'price_type');
    let price = null;
    if (['fixed', 'hourly', 'per_page'].includes(price_type)) {
        price = Number(body.price);
        if (body.price === '' || body.price == null || !Number.isFinite(price) || price <= 0 || price > 10000) {
            fail('Enter a price between 0 and 10,000 €.', 'price');
        }
        price = Math.round(price * 100) / 100;
    }

    const city = text(body.city, 100, 'city');
    const online = Boolean(body.online);
    if (!city && !online) fail('Add a city, or say it works online.', 'city');

    return { category: body.category, title, description, languages, price_type, price, city, online };
}

// Browse filters from the address: ?category=&q=&language=&city=&online=1&page=
function readServiceQuery(q = {}) {
    const category = CATEGORIES.includes(q.category) ? q.category : null;
    const search = typeof q.q === 'string' ? q.q.trim().slice(0, 80) : '';
    const language = LANGUAGES.includes(q.language) ? q.language : null;
    const city = typeof q.city === 'string' ? q.city.trim().slice(0, 100) : '';
    const online = q.online === '1' || q.online === 'true';
    const by = PROVIDER_KINDS.includes(q.by) ? q.by : null;
    const sort = SORTS.includes(q.sort) ? q.sort : 'newest';
    const page = Math.max(1, Math.min(1000, parseInt(q.page, 10) || 1));
    return { category, search, language, city, online, by, sort, page };
}

// Only providers who may be shown: students and Sidro always, professionals
// once their provider profile is approved
const VISIBLE_OWNER = {
    OR: [
        { owner: { role: { in: ['student', 'admin'] } } },
        { owner: { providerProfile: { status: 'approved' } } },
    ],
};

// Prisma `where` for the browse page: live offers from visible providers only
function browseWhere({ category, search, language, city, online, by }) {
    const and = [{ status: 'active' }, VISIBLE_OWNER];
    if (by) and.push({ owner: { role: { in: KIND_ROLES[by] } } });
    if (category) and.push({ category });
    if (language) and.push({ languages: { has: language } });
    if (city && online) and.push({ OR: [{ city: { equals: city, mode: 'insensitive' } }, { online: true }] });
    else if (city) and.push({ city: { equals: city, mode: 'insensitive' } });
    else if (online) and.push({ online: true });
    if (search) {
        and.push({ OR: [
            { title: { contains: search, mode: 'insensitive' } },
            { description: { contains: search, mode: 'insensitive' } },
        ] });
    }
    return { AND: and };
}

// Newest first, or by price (offers without a price go last); court interpreters
// come first among the newest
function browseOrder(sort) {
    if (sort === 'price_asc') return [{ price: { sort: 'asc', nulls: 'last' } }, { created_at: 'desc' }];
    if (sort === 'price_desc') return [{ price: { sort: 'desc', nulls: 'last' } }, { created_at: 'desc' }];
    return [{ badge: { sort: 'asc', nulls: 'last' } }, { created_at: 'desc' }];
}

// An admin's decision on an offer. A certified translation can only go live
// with the court interpreter badge: we check the Ministry of Justice register first.
function reviewDecision(offer, body = {}) {
    const status = body.status;
    if (!['active', 'rejected', 'pending_review', 'paused'].includes(status)) fail('Pick approve or reject.', 'status');
    const badge = body.badge === undefined ? offer.badge : (body.badge || null);
    if (badge && !BADGES.includes(badge)) fail('Unknown badge.', 'badge');
    if (status === 'active' && offer.category === 'certified_translation' && badge !== 'court_interpreter') {
        fail('Check the register of court interpreters and give the badge first.', 'badge');
    }
    if (status === 'active' && isMember(offer.owner) && offer.owner.providerProfile?.status !== 'approved') {
        fail('Approve the provider first (Providers to review).', 'status');
    }
    return { status, badge, reviewed_at: new Date() };
}

// What an owner may switch to: pause and resume a live offer
function ownerStatusChange(offer, status) {
    if (status === 'paused' && offer.status === 'active') return 'paused';
    if (status === 'active' && offer.status === 'paused') return 'active';
    return null;
}

// After the owner edits: a rejected offer goes back to review; a certified
// translation that changes its languages or category loses its badge and is checked again.
function statusAfterEdit(offer, data) {
    if (offer.status === 'rejected') return { status: 'pending_review' };
    if (data.category !== offer.category && (data.category === 'certified_translation' || offer.category === 'certified_translation')) {
        return { status: 'pending_review', badge: null };
    }
    if (offer.category === 'certified_translation') {
        const before = [...(offer.languages || [])].sort().join(',');
        const after = [...data.languages].sort().join(',');
        if (before !== after) return { status: 'pending_review', badge: null };
    }
    return {};
}

function serviceMessage(offer, text) {
    const note = typeof text === 'string' ? text.trim() : '';
    if (!note) return '';
    return `About your service “${offer.title}”:\n\n${note}`;
}

// Who offers a service. Guests don't see students' names (like the marketplace);
// professionals and Sidro are businesses, so their names show to everyone.
function providerDto(user, { guest }) {
    if (!user) return null;
    const kind = providerKind(user);
    const p = user.providerProfile || {};
    if (guest && kind === 'student') return { kind };
    return {
        id: user.id,
        kind,
        name: p.display_name || user.fullname,
        fullname: user.fullname,
        headline: p.headline || null,
        profile_picture: user.profile_picture || null,
    };
}

// One offer as the pages read it.
function toServiceDto(o, { guest = false, viewerId = null, full = false, admin = false } = {}) {
    const own = viewerId != null && o.owner_id === viewerId;
    const dto = {
        id: o.id,
        category: o.category,
        title: o.title,
        languages: o.languages || [],
        price_type: o.price_type,
        price: o.price == null ? null : Number(o.price),
        city: o.city || null,
        online: o.online,
        badge: o.badge || null,
        provider: providerDto(o.owner, { guest }),
        own,
        created_at: o.created_at,
    };
    if (full) dto.description = guest ? `${String(o.description).slice(0, 220)}${o.description.length > 220 ? '…' : ''}` : o.description;
    else dto.summary = `${String(o.description).slice(0, 160)}${o.description.length > 160 ? '…' : ''}`;
    if (own || admin) dto.status = o.status;
    return dto;
}

// ---------- provider profiles ----------

function httpUrl(value, field) {
    const s = text(value, 300, field);
    if (!s) return null;
    let u;
    try { u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`); } catch { fail('Enter a website address.', field); }
    if (!['http:', 'https:'].includes(u.protocol) || !u.hostname.includes('.')) fail('Enter a website address.', field);
    return u.toString();
}

// What a provider writes about themselves (Services → Your provider profile)
function validateProviderProfile(body = {}) {
    const provider_type = body.provider_type || 'individual';
    if (!PROVIDER_TYPES.includes(provider_type)) fail('Pick who you offer services as.', 'provider_type');
    const display_name = text(body.display_name, 120, 'display_name');
    const registration_number = text(body.registration_number, 30, 'registration_number');
    if (provider_type !== 'individual') {
        if (!display_name) fail('Add the business name, as registered.', 'display_name');
        if (!registration_number || !/^[0-9A-Za-z\- ]{6,30}$/.test(registration_number)) {
            fail('Add the registration or tax number, so we can find the business in the register.', 'registration_number');
        }
    }
    const rawLangs = Array.isArray(body.languages) ? body.languages : [];
    const languages = [...new Set(rawLangs.filter((l) => LANGUAGES.includes(l)))].slice(0, MAX_LANGUAGES);
    return {
        provider_type,
        display_name,
        registration_number: provider_type === 'individual' ? null : registration_number,
        headline: text(body.headline, 160, 'headline'),
        about: text(body.about, 3000, 'about'),
        website: httpUrl(body.website, 'website'),
        city: text(body.city, 100, 'city'),
        languages,
    };
}

// After a member edits their profile: who they are (name, type, registration
// number) changing sends an approved or rejected profile back to review.
// Students' profiles need no review.
function providerStatusAfterSave(user, existing, data) {
    if (!isMember(user)) return 'approved';
    if (!existing) return 'pending';
    const identityChanged = ['provider_type', 'display_name', 'registration_number']
        .some((k) => (existing[k] || null) !== (data[k] || null));
    if (existing.status === 'rejected') return 'pending';
    if (existing.status === 'approved' && identityChanged) return 'pending';
    return existing.status;
}

// A provider's public page: who they are and their live services
function toProviderDto(user, { guest = false, offers = [], viewerId = null } = {}) {
    const p = user.providerProfile || {};
    return {
        ...providerDto(user, { guest }),
        about: p.about || null,
        provider_type: p.provider_type || 'individual',
        website: p.website || null,
        city: p.city || null,
        languages: p.languages || [],
        member_since: user.created_at,
        own: viewerId === user.id,
        services: offers.map((o) => toServiceDto({ ...o, owner: user }, { guest, viewerId })),
    };
}

module.exports = {
    CATEGORIES, PRICE_TYPES, STATUSES, BADGES, LANGUAGES, MAX_MESSAGE, PAGE_SIZE,
    PROVIDER_KINDS, PROVIDER_TYPES, PROVIDER_STATUSES, SORTS, VISIBLE_OWNER,
    ServiceInputError, validateServiceInput, readServiceQuery, browseWhere, browseOrder,
    reviewDecision, ownerStatusChange, statusAfterEdit, serviceMessage, toServiceDto,
    validateProviderProfile, providerStatusAfterSave, toProviderDto, providerDto,
};
