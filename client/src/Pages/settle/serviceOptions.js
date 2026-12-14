// Settle In → Services: lists shared by the pages (server copy: server/lib/serviceRules.js).
// English here; pages show them through t().

export const SERVICE_CATEGORIES = {
    certified_translation: 'Certified translation',
    translation: 'Translation',
    tutoring: 'Tutoring and lessons',
    paperwork: 'Help with paperwork',
    moving: 'Moving and transport',
    repairs: 'Repairs and IT help',
    creative: 'Photos, design and music',
    other: 'Other',
};

export const SERVICE_CATEGORY_HINTS = {
    certified_translation: 'Only court interpreters. We check the Ministry of Justice register before it goes live.',
    translation: 'Ordinary translation, e.g. a CV or a letter. Not valid for the residence permit.',
    tutoring: 'Subjects, exam prep, language lessons.',
    paperwork: 'Going with someone to the upravna enota, ZZZS or a bank, filling in forms.',
    moving: 'Carrying furniture, a car or van for a move.',
    repairs: 'Bikes, laptops, phones, small fixes.',
    creative: 'Photos, design, video, music lessons.',
    other: 'Anything else students can help each other with.',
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
};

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
