// Services: lists shared by the pages (server copy: server/lib/serviceRules.js).
// English here; pages show them through t().
import { brandFor } from '../../lib/brand';

export const SERVICE_CATEGORIES = {
    certified_translation: 'Certified translation',
    translation: 'Translation',
    tutoring: 'Tutoring and lessons',
    it: 'Coding and IT',
    creative: 'Design, photo and presentations',
    paperwork: 'Help with paperwork',
    moving: 'Moving and transport',
    repairs: 'Repairs',
    other: 'Other',
};

export const SERVICE_CATEGORY_HINTS = {
    certified_translation: 'Only court interpreters. We check the Ministry of Justice register before it goes live.',
    translation: 'Ordinary translation, e.g. a CV or a letter. Not valid for the residence permit.',
    tutoring: 'Subjects, exam prep, language lessons. Not doing someone’s exam or graded work.',
    it: 'Coding lessons, code review, websites and apps. Not someone else’s graded project.',
    creative: 'Design, presentation coaching, photos, video, music lessons.',
    paperwork: 'Going with someone to the upravna enota, ZZZS or a bank, filling in forms.',
    moving: 'Carrying furniture, a car or van for a move.',
    repairs: 'Bikes, laptops, phones, small fixes.',
    other: 'Anything else people here could use.',
};

// "Offered by" — who stands behind a service
export const PROVIDER_KINDS = {
    sidro: 'By {brand}',
    student: 'Students',
    professional: 'Professionals',
};
// The tag on a card (singular)
export const KIND_TAGS = {
    sidro: '{brand}',
    student: 'Student',
    professional: 'Professional',
};

export const PROVIDER_TYPES = {
    individual: 'Just me, as a person',
    sole_trader: 'Sole trader (s.p.)',
    company: 'Company (d.o.o. or other)',
};
// Short form, on a provider's page
export const PROVIDER_TYPE_TAGS = {
    individual: 'Individual',
    sole_trader: 'Sole trader',
    company: 'Company',
};

export const PROVIDER_STATUS = {
    pending: 'Waiting for approval',
    approved: 'Approved',
    rejected: 'Not approved',
};

export const SORTS = {
    newest: 'Newest first',
    price_asc: 'Price: low to high',
    price_desc: 'Price: high to low',
};

export const PRICE_TYPES = {
    fixed: 'Fixed price',
    hourly: 'Per hour',
    per_page: 'Per page',
    free: 'Free',
    ask: 'Ask for a price',
};

export const SERVICE_STATUS = {
    pending_review: 'Waiting for review',
    active: 'Live',
    paused: 'Paused',
    rejected: 'Not approved',
    removed: 'Removed', // by an admin; the owner can only delete it
};

export const CITY_SUGGESTIONS = ['Koper', 'Ljubljana', 'Maribor', 'Nova Gorica', 'Novo mesto', 'Izola', 'Portorož', 'Celje', 'Kranj'];
export const COMMON_LANGUAGES = ['sl', 'en', 'mk', 'sr', 'hr', 'bs', 'sq', 'it', 'de', 'uk', 'ru', 'tr'];

// A kind label in the page's language: t(KIND_TAGS[kind]) with the brand filled in
export const kindLabel = (labels, kind, t) => t(labels[kind] || labels.student, { brand: brandFor(t.lang) });

// "15 €" · "12 € / hour" · "20 € / page" · "Free" · "Ask for a price"
export function servicePrice(s, t) {
    const lang = t.lang === 'sl' ? 'sl-SI' : 'en-GB';
    const amount = s.price != null ? `${Number(s.price).toLocaleString(lang, { maximumFractionDigits: 2 })} €` : '';
    if (s.price_type === 'free') return t('Free');
    if (s.price_type === 'ask' || !amount) return t('Ask for a price');
    if (s.price_type === 'hourly') return t('{amount} / hour', { amount });
    if (s.price_type === 'per_page') return t('{amount} / page', { amount });
    return amount;
}

// The name shown for a provider. Guests don't see students' names.
export function providerName(p, t) {
    if (!p) return '';
    if (p.kind === 'sidro') return brandFor(t.lang);
    return p.name || p.fullname || t('A student');
}
