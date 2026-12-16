import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { refreshAdminCounts } from '../../lib/adminCounts';
import { localeFor } from '../../lib/i18n';
import { LISTING_TYPES, PROPERTY_TYPES } from '../../lib/housingOptions';
import { LANGUAGES } from '../../lib/profileOptions';
import { CATEGORIES, CONDITIONS, formatEuro, priceText } from '../marketplace/marketOptions';
import { SERVICE_CATEGORIES, servicePrice } from '../services/serviceOptions';

// The admin page works with the words the database stores (server/lib/posts.js),
// not with each page's own ones: waiting, live, paused, done ...
export const POST_STATUS = {
    waiting: { label: 'Waiting for review', tone: 'waiting' },
    live: { label: 'Live', tone: 'good' },
    paused: { label: 'Paused', tone: 'quiet' },
    done: { label: 'Sold or filled', tone: 'quiet' },
    archived: { label: 'Archived', tone: 'quiet' },
    rejected: { label: 'Not approved', tone: 'bad' },
    removed: { label: 'Removed', tone: 'bad' },
};
export const USE_STATUS = {
    waiting: { label: 'Waiting for approval', tone: 'waiting' },
    approved: { label: 'Approved', tone: 'good' },
    rejected: { label: 'Not approved', tone: 'bad' },
};
export const REPORT_STATUS = {
    open: { label: 'Open', tone: 'waiting' },
    handled: { label: 'Handled', tone: 'good' },
    dismissed: { label: 'Dismissed', tone: 'quiet' },
};
export const USES = { housing: 'Rent out places', services: 'Offer services' };
export const ACCOUNTS = { student: 'Student account', member: 'Member account', admin: 'Admin' };
export const POST_TYPES = { market: 'Marketplace', housing: 'Housing', service: 'Services' };

const PATHS = { market: 'marketplace', housing: 'housing', service: 'services' };
export const postPath = (p) => `/${PATHS[p.type]}/${p.id}`;

// "Housing · Sublet · Studio": what kind of post it is
export function postKind(p, t) {
    const parts = {
        market: [CATEGORIES[p.category], CONDITIONS[p.condition]?.label],
        housing: [LISTING_TYPES[p.listing_type]?.badge, PROPERTY_TYPES[p.property_type]],
        service: [SERVICE_CATEGORIES[p.category]],
    }[p.type];
    return [POST_TYPES[p.type], ...parts].filter(Boolean).map(s => t(s)).join(' · ');
}

// Price, place and languages in one line
export function postFacts(p, t) {
    const facts = {
        market: () => [priceText(p.price, t), p.city],
        housing: () => [
            `${formatEuro(p.price)}${t(' / person')}`,
            [p.street, [p.postal_code, p.city].filter(Boolean).join(' ')].filter(Boolean).join(', '),
            p.deposit !== null && t('deposit {price}', { price: formatEuro(p.deposit) }),
        ],
        service: () => [servicePrice(p, t), p.city, p.online && t('Online'), p.languages.map(l => t(LANGUAGES[l] || l)).join(', ')],
    }[p.type]();
    return facts.filter(Boolean).join(' · ');
}

export function when(value, t) {
    if (!value) return '';
    return new Date(value).toLocaleString(localeFor(t.lang), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// Loads one admin address; reload() asks again and keeps the old answer on screen meanwhile
export function useAdminData(url) {
    const [state, setState] = useState({ url: '', data: null, error: '' });
    const [round, setRound] = useState(0);
    useEffect(() => {
        let cancelled = false;
        apiRequest(url).then(({ ok, data }) => {
            if (cancelled) return;
            setState(prev => (ok ? { url, data, error: '' } : { url, data: prev.url === url ? prev.data : null, error: data.error }));
        });
        return () => { cancelled = true; };
    }, [url, round]);
    const reload = useCallback(() => setRound(n => n + 1), []);
    return { data: state.data, error: state.error, loading: state.url !== url, reload };
}

// Sends one decision. Resolves to an error message, or '' when it was saved.
export async function decide(url, body = {}) {
    const { ok, data } = await apiRequest(url, { method: 'POST', body });
    // Also after a refusal: "someone already decided" means the numbers moved
    refreshAdminCounts();
    return ok ? '' : data.error;
}
