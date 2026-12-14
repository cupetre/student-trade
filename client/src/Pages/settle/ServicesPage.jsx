import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import SettleLayout from './SettleLayout.jsx';
import { SERVICE_CATEGORIES, servicePrice } from './serviceOptions';
import { CITY_SUGGESTIONS } from './settleShared';
import Avatar from '../../components/Avatar.jsx';
import { apiRequest } from '../../lib/api';
import { isLoggedIn } from '../../lib/auth';
import { rememberReturn } from '../../lib/returnTo';
import { resolveMediaUrl } from '../../lib/media';
import { LANGUAGES } from '../../lib/profileOptions';
import { useT } from '../../lib/i18n';

// The badge on offers from checked court interpreters
export function InterpreterBadge() {
    const t = useT();
    return (
        <span className="si-badge">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            {t('Court interpreter')}
        </span>
    );
}

export function ServiceCard({ s }) {
    const t = useT();
    return (
        <Link to={`/services/${s.id}`} className="si-service-card">
            <span className="si-service-top">
                <span className="si-guide-card-meta">{t(SERVICE_CATEGORIES[s.category] || 'Other')}</span>
                {s.badge === 'court_interpreter' && <InterpreterBadge />}
            </span>
            <strong>{s.title}</strong>
            {s.summary && <span className="si-service-summary">{s.summary}</span>}
            <span className="si-service-langs">{s.languages.map(l => t(LANGUAGES[l] || l)).join(' · ')}</span>
            <span className="si-service-bottom">
                <span className="si-service-price">{servicePrice(s, t)}</span>
                <span className="si-muted">{[s.city, s.online && t('Online')].filter(Boolean).join(' · ')}</span>
            </span>
            {s.provider && (
                <span className="si-service-provider">
                    <Avatar src={resolveMediaUrl(s.provider.profile_picture)} name={s.provider.fullname} size={28} />
                    {s.provider.fullname}
                </span>
            )}
        </Link>
    );
}

// Settle In → Services (/settle-in/services). Open to guests (without names).
// Filters live in the address: ?category=&q=&language=&city=&online=1&page=
const ServicesPage = () => {
    const t = useT();
    const guest = !isLoggedIn();
    const [params, setParams] = useSearchParams();
    const [state, setState] = useState({ loading: true, error: '', services: [], total: 0, pages: 1 });
    const [q, setQ] = useState(params.get('q') || '');
    const [city, setCity] = useState(params.get('city') || '');
    const query = params.toString();

    useEffect(() => {
        let cancelled = false;
        setState(s => ({ ...s, loading: true }));
        apiRequest(`/api/services${query ? `?${query}` : ''}`).then(({ ok, data }) => {
            if (cancelled) return;
            setState(ok ? { loading: false, error: '', services: data.services, total: data.total, pages: data.pages } : { loading: false, error: data.error, services: [], total: 0, pages: 1 });
        });
        return () => { cancelled = true; };
    }, [query]);

    const set = (changes) => {
        const next = new URLSearchParams(params);
        for (const [k, v] of Object.entries(changes)) { if (v) next.set(k, v); else next.delete(k); }
        if (!('page' in changes)) next.delete('page');
        setParams(next, { replace: true });
    };

    // Text boxes update the address after a short pause, like the marketplace
    useEffect(() => {
        const id = setTimeout(() => {
            if ((params.get('q') || '') !== q.trim() || (params.get('city') || '') !== city.trim()) set({ q: q.trim(), city: city.trim() });
        }, 350);
        return () => clearTimeout(id);
    }, [q, city]); // eslint-disable-line react-hooks/exhaustive-deps

    const category = params.get('category') || '';
    const page = Number(params.get('page')) || 1;

    return (
        <SettleLayout wide>
            <div className="si-services">
                <div className="si-services-head">
                    <h1>{t('Services')}</h1>
                    <div className="si-row-actions">
                        {!guest && <Link to="/services/mine" className="si-link">{t('My services')}</Link>}
                        <Link
                            to={guest ? '/register' : '/services/new'}
                            className="si-btn"
                            onClick={() => guest && rememberReturn('/services/new')}
                        >
                            {t('Offer a service')}
                        </Link>
                    </div>
                </div>
                <p className="si-services-lede">{t('Help from students, for students: translations, tutoring, a hand with paperwork or a move. Agree on the details in Sidro messages.')}</p>

                <div className="si-services-tools">
                    <input type="search" className="si-search" value={q} onChange={e => setQ(e.target.value)} placeholder={t('Search: translation, maths, moving…')} aria-label={t('Search services')} />
                    <div className="si-services-filters">
                        <label className="si-field">
                            <span>{t('Language')}</span>
                            <select value={params.get('language') || ''} onChange={e => set({ language: e.target.value })}>
                                <option value="">{t('Any language')}</option>
                                {Object.entries(LANGUAGES).map(([code, name]) => <option key={code} value={code}>{t(name)}</option>)}
                            </select>
                        </label>
                        <label className="si-field">
                            <span>{t('City')}</span>
                            <input list="si-service-cities" value={city} onChange={e => setCity(e.target.value)} placeholder={t('Any city')} />
                            <datalist id="si-service-cities">{CITY_SUGGESTIONS.map(c => <option key={c} value={c} />)}</datalist>
                        </label>
                        <label className="si-check">
                            <input type="checkbox" checked={params.get('online') === '1'} onChange={e => set({ online: e.target.checked ? '1' : '' })} />
                            {t('Include online')}
                        </label>
                    </div>
                    <div className="si-chips" role="group" aria-label={t('Category')}>
                        <button type="button" className={`si-chip${!category ? ' is-on' : ''}`} aria-pressed={!category} onClick={() => set({ category: '' })}>{t('All')}</button>
                        {Object.entries(SERVICE_CATEGORIES).map(([k, label]) => (
                            <button key={k} type="button" className={`si-chip${category === k ? ' is-on' : ''}`} aria-pressed={category === k} onClick={() => set({ category: category === k ? '' : k })}>
                                {t(label)}
                            </button>
                        ))}
                    </div>
                </div>

                {state.error && <p className="si-error" role="alert">{state.error}</p>}
                {!state.loading && !state.error && (
                    <p className="si-muted si-services-count">{state.total === 1 ? t('1 service') : t('{n} services', { n: state.total })}</p>
                )}
                {!state.loading && !state.error && state.services.length === 0 && (
                    <div className="si-card si-empty">
                        <h2>{t('No services match yet')}</h2>
                        <p>{t('Try fewer filters, or be the first to offer this.')}</p>
                        <Link to={guest ? '/register' : '/services/new'} className="si-btn" onClick={() => guest && rememberReturn('/services/new')}>{t('Offer a service')}</Link>
                    </div>
                )}

                <ul className="si-service-grid" aria-busy={state.loading}>
                    {state.services.map(s => <li key={s.id}><ServiceCard s={s} /></li>)}
                </ul>

                {state.pages > 1 && (
                    <nav className="si-pager" aria-label={t('Pages')}>
                        <button type="button" className="si-btn si-btn--quiet si-btn--small" disabled={page <= 1} onClick={() => set({ page: String(page - 1) })}>{t('Previous')}</button>
                        <span>{t('Page {page} of {pages}', { page, pages: state.pages })}</span>
                        <button type="button" className="si-btn si-btn--quiet si-btn--small" disabled={page >= state.pages} onClick={() => set({ page: String(page + 1) })}>{t('Next')}</button>
                    </nav>
                )}
            </div>
        </SettleLayout>
    );
};

export default ServicesPage;
