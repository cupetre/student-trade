// Services: students, professionals (member accounts) and Sidro offer services
// to students. Members are approved as providers once; every new service is
// approved too. People get in touch through Sidro messages, and Sidro takes no
// part in the payment.
const models = require('../models/serviceModels');
const {
    ServiceInputError, validateServiceInput, readServiceQuery, browseWhere, browseOrder,
    ownerStatusChange, statusAfterEdit, serviceMessage, toServiceDto,
    validateProviderProfile, providerStatusAfterSave, toProviderDto,
    PAGE_SIZE, MAX_MESSAGE,
} = require('../lib/serviceRules');
const { isMember, isAdmin, isStudent, useStatus, approvedProvider, pageUseStatus } = require('../lib/accounts');
const { REMOVED_MESSAGE, isPublic, storedStatus } = require('../lib/posts');
const { openChat, addChatTopic } = require('../models/messageModels');
const { sendChatMessage, userRoom } = require('../services/messageService');
const { toId } = require('../lib/parse');

const MAX_OPEN_OFFERS = 10; // per account, so nobody floods the list

function inputError(res, err) {
    if (err instanceof ServiceInputError) {
        res.status(400).json({ error: err.message, field: err.field });
        return true;
    }
    return false;
}

// A live service everyone may see: members' services only once they're approved providers
function publiclyVisible(offer) {
    return isPublic(offer) && approvedProvider(offer.owner);
}

// Whether someone may offer services, as the pages read it: a member's approval
// (pending / approved / rejected); students need none, so theirs is approved
// as soon as they wrote a profile
function providerStatus(user, profile) {
    if (isMember(user)) return pageUseStatus(useStatus(user, 'services'));
    return profile ? 'approved' : null;
}

// GET /api/services (guests too: students' names hidden)
async function browseServicesHandler(req, res) {
    const query = readServiceQuery(req.query);
    try {
        const guest = !req.user;
        const filtered = Boolean(query.category || query.search || query.language || query.city || query.online || query.by);
        const [{ total, offers }, sidro] = await Promise.all([
            models.browseServices(browseWhere(query), { page: query.page, pageSize: PAGE_SIZE, orderBy: browseOrder(query.sort) }),
            // Sidro's own services sit in a band on top of the first, unfiltered page
            !filtered && query.page === 1 ? models.listSidroServices() : [],
        ]);
        res.json({
            services: offers.map((o) => toServiceDto(o, { guest, viewerId: req.user?.id })),
            featured: sidro.map((o) => toServiceDto(o, { guest, viewerId: req.user?.id })),
            total,
            page: query.page,
            pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
        });
    } catch (err) {
        req.log.error({ err }, 'failed to browse services');
        res.status(500).json({ error: 'Could not load the services' });
    }
}

async function viewerIsAdmin(req) {
    if (!req.user) return false;
    return isAdmin(await models.findUserRole(req.user.id));
}

// GET /api/services/:id: live services for everyone, any status for its owner and admins
async function getServiceHandler(req, res) {
    const id = toId(req.params.id);
    if (!id) return res.status(404).json({ error: 'This service isn’t available.' });
    try {
        const offer = await models.findService(id);
        const own = Boolean(offer && req.user && offer.owner_id === req.user.id);
        const admin = offer && !own && !publiclyVisible(offer) ? await viewerIsAdmin(req) : false;
        if (!offer || !(publiclyVisible(offer) || own || admin)) return res.status(404).json({ error: 'This service isn’t available.' });
        res.json({ service: toServiceDto(offer, { guest: !req.user, viewerId: req.user?.id, full: true, admin }) });
    } catch (err) {
        req.log.error({ err }, 'failed to load service');
        res.status(500).json({ error: 'Could not load the service' });
    }
}

async function myServices(req, res) {
    try {
        const [offers, profile, user] = await Promise.all([
            models.listMyServices(req.user.id),
            models.findMyProviderProfile(req.user.id),
            models.findUserRole(req.user.id),
        ]);
        res.json({
            services: offers.map((o) => toServiceDto(o, { viewerId: req.user.id })),
            provider_status: providerStatus(user, profile),
            needs_approval: isMember(user),
        });
    } catch (err) {
        req.log.error({ err }, 'failed to list my services');
        res.status(500).json({ error: 'Could not load your services' });
    }
}

// Who may offer services: students and admins straight away; members once they
// have a provider profile that wasn't rejected (it can still be waiting)
function offeringProblem(user) {
    if (!user) return 'Account not found';
    if (isStudent(user) || isAdmin(user)) return null;
    if (!isMember(user)) return 'This account can’t offer services.';
    const status = useStatus(user, 'services');
    if (!status) return 'Turn on “Offer services” first: fill in your provider profile.';
    if (status === 'rejected') return 'Your provider profile wasn’t approved. Update it and it will be checked again.';
    return null;
}

// POST /api/services
async function createServiceHandler(req, res) {
    let data;
    try { data = validateServiceInput(req.body); } catch (err) { if (inputError(res, err)) return; throw err; }
    try {
        const problem = offeringProblem(await models.findUserRole(req.user.id));
        if (problem) return res.status(403).json({ error: problem, code: 'NOT_A_PROVIDER' });
        if (await models.countMyOpenServices(req.user.id) >= MAX_OPEN_OFFERS) {
            return res.status(400).json({ error: `You can have up to ${MAX_OPEN_OFFERS} services at once.` });
        }
        const offer = await models.createService(req.user.id, { ...data, status: 'waiting' });
        req.log.info({ serviceId: offer.id, category: offer.category }, 'service offered, waiting for review');
        res.status(201).json({ service: toServiceDto(offer, { viewerId: req.user.id, full: true }) });
    } catch (err) {
        req.log.error({ err }, 'failed to create service');
        res.status(500).json({ error: 'Could not save your service' });
    }
}

async function ownOffer(req, res) {
    const id = toId(req.params.id);
    const offer = id ? await models.findService(id) : null;
    if (!offer || offer.owner_id !== req.user.id) {
        res.status(404).json({ error: 'Service not found' });
        return null;
    }
    return offer;
}

async function updateServiceHandler(req, res) {
    let data;
    try { data = validateServiceInput(req.body); } catch (err) { if (inputError(res, err)) return; throw err; }
    try {
        const offer = await ownOffer(req, res);
        if (!offer) return;
        if (offer.status === 'removed') return res.status(400).json({ error: REMOVED_MESSAGE });
        const saved = await models.updateService(offer.id, { ...data, ...statusAfterEdit(offer, data) });
        res.json({ service: toServiceDto(saved, { viewerId: req.user.id, full: true }) });
    } catch (err) {
        req.log.error({ err }, 'failed to update service');
        res.status(500).json({ error: 'Could not save your service' });
    }
}

// PATCH /api/services/:id/status { status: 'paused' | 'active' }
async function changeServiceStatus(req, res) {
    try {
        const offer = await ownOffer(req, res);
        if (!offer) return;
        const next = ownerStatusChange(offer, storedStatus('service', req.body?.status));
        if (!next) return res.status(400).json({ error: 'You can pause a live service, or put a paused one back.' });
        const saved = await models.updateService(offer.id, { status: next });
        res.json({ service: toServiceDto(saved, { viewerId: req.user.id }) });
    } catch (err) {
        req.log.error({ err }, 'failed to change service status');
        res.status(500).json({ error: 'Could not update your service' });
    }
}

async function deleteServiceHandler(req, res) {
    try {
        const offer = await ownOffer(req, res);
        if (!offer) return;
        await models.deleteService(offer.id);
        res.json({ ok: true });
    } catch (err) {
        req.log.error({ err }, 'failed to delete service');
        res.status(500).json({ error: 'Could not delete your service' });
    }
}

// Opens (or finds) the chat with a provider and sends the first message, if any
async function openChatWith(req, providerId, { postId = null, content = '' }) {
    const chatId = await openChat({ user1_id: req.user.id, user2_id: providerId });
    if (postId) await addChatTopic({ chat_id: chatId, post_id: postId, started_by: req.user.id });
    if (content) {
        const { message, receiverId } = await sendChatMessage({ chatId, senderId: req.user.id, content });
        if (req.io) req.io.to(userRoom(receiverId)).emit('new_message', message);
    }
    return chatId;
}

function readMessage(req, res) {
    const text = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (text.length > MAX_MESSAGE) {
        res.status(400).json({ error: `Keep the message under ${MAX_MESSAGE} characters` });
        return null;
    }
    return text;
}

// POST /api/services/:id/contact { message }: any logged-in account can write to a provider
async function contactProvider(req, res) {
    const id = toId(req.params.id);
    if (!id) return res.status(404).json({ error: 'This service isn’t available.' });
    const text = readMessage(req, res);
    if (text === null) return;
    try {
        const offer = await models.findService(id);
        if (!publiclyVisible(offer)) return res.status(404).json({ error: 'This service isn’t available.' });
        if (offer.owner_id === req.user.id) return res.status(400).json({ error: 'This is your own service' });
        const chatId = await openChatWith(req, offer.owner_id, { postId: offer.id, content: serviceMessage(offer, text) });
        req.log.info({ serviceId: id, chatId, sent: Boolean(text) }, 'service contact opened');
        res.json({ chat_id: chatId, sent: Boolean(text) });
    } catch (err) {
        req.log.error({ err, serviceId: id }, 'failed to contact provider');
        res.status(500).json({ error: 'Could not open the chat. Please try again.' });
    }
}

// ---------- provider profiles ----------

// GET /api/services/providers/:id: a provider's page with their live services.
// Students' pages need a login (their names are for members only); a provider
// with nothing live has no page.
async function getProvider(req, res) {
    const id = toId(req.params.id);
    if (!id) return res.status(404).json({ error: 'Provider not found' });
    try {
        const user = await models.findProvider(id);
        const own = Boolean(req.user && req.user.id === id);
        const hidden = user && (user.blocked_at || !approvedProvider(user));
        if (!user || (hidden && !own) || (!req.user && isStudent(user))) return res.status(404).json({ error: 'Provider not found' });
        const offers = await models.listProviderServices(id);
        if (!offers.length && !own) return res.status(404).json({ error: 'Provider not found' });
        res.json({ provider: toProviderDto(user, { guest: !req.user, offers, viewerId: req.user?.id }) });
    } catch (err) {
        req.log.error({ err }, 'failed to load provider');
        res.status(500).json({ error: 'Could not load this provider' });
    }
}

// POST /api/services/providers/:id/contact { message }: write to a provider from their page
async function contactProviderDirect(req, res) {
    const id = toId(req.params.id);
    if (!id) return res.status(404).json({ error: 'Provider not found' });
    if (id === req.user.id) return res.status(400).json({ error: 'This is your own page' });
    const text = readMessage(req, res);
    if (text === null) return;
    try {
        // Only people offering something live can be written to this way
        if (!(await models.listProviderServices(id)).length) return res.status(404).json({ error: 'Provider not found' });
        const chatId = await openChatWith(req, id, { content: text });
        res.json({ chat_id: chatId, sent: Boolean(text) });
    } catch (err) {
        req.log.error({ err }, 'failed to contact provider directly');
        res.status(500).json({ error: 'Could not open the chat. Please try again.' });
    }
}

// A member who turned on "offer services" has a status before they wrote anything
function myProfileDto(saved, user, status = providerStatus(user, saved)) {
    const profile = saved || {};
    return {
        profile: status ? {
            display_name: profile.display_name || '', headline: profile.headline || '', about: profile.about || '',
            provider_type: profile.provider_type || 'individual', registration_number: profile.registration_number || '',
            website: profile.website || '', city: profile.city || '', languages: profile.languages || [],
            status,
        } : null,
        needs_approval: isMember(user),
    };
}

// GET /api/services/profile/me
async function getMyProviderProfile(req, res) {
    try {
        const [profile, user] = await Promise.all([models.findMyProviderProfile(req.user.id), models.findUserRole(req.user.id)]);
        res.json(myProfileDto(profile, user));
    } catch (err) {
        req.log.error({ err }, 'failed to load provider profile');
        res.status(500).json({ error: 'Could not load your provider profile' });
    }
}

// PUT /api/services/profile/me: create or update it. Members' profiles are
// checked by an admin (again, when who they are changes).
async function saveMyProviderProfile(req, res) {
    let data;
    try { data = validateProviderProfile(req.body); } catch (err) { if (inputError(res, err)) return; throw err; }
    try {
        const [existing, user] = await Promise.all([models.findMyProviderProfile(req.user.id), models.findUserRole(req.user.id)]);
        if (!user || !(isStudent(user) || isMember(user) || isAdmin(user))) return res.status(403).json({ error: 'This account can’t offer services.' });
        const status = providerStatusAfterSave(user, existing, data);
        const saved = await models.saveProviderProfile(req.user.id, data, status);
        req.log.info({ userId: req.user.id, status }, 'provider profile saved');
        res.json(myProfileDto(saved, user, status ? pageUseStatus(status) : 'approved'));
    } catch (err) {
        req.log.error({ err }, 'failed to save provider profile');
        res.status(500).json({ error: 'Could not save your provider profile' });
    }
}

module.exports = {
    browseServicesHandler, getServiceHandler, myServices, createServiceHandler, updateServiceHandler,
    changeServiceStatus, deleteServiceHandler, contactProvider,
    getProvider, contactProviderDirect, getMyProviderProfile, saveMyProviderProfile,
    publiclyVisible, offeringProblem, MAX_OPEN_OFFERS,
};
