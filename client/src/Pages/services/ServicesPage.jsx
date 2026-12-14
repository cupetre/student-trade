import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AppNav from '../../components/AppNav.jsx';
import GuestStrip from '../../components/GuestStrip.jsx';
import ServiceIcon from './ServiceIcon.jsx';
import { ServiceCard } from './ServiceBits.jsx';
import { SERVICE_CATEGORIES, PROVIDER_KINDS, SORTS, CITY_SUGGESTIONS, COMMON_LANGUAGES, kindLabel } from './serviceOptions';
import { apiRequest } from '../../lib/api';
import { isLoggedIn } from '../../lib/auth';
import { rememberReturn } from '../../lib/returnTo';
import { brandFor } from '../../lib/brand';
import { LANGUAGES } from '../../lib/profileOptions';
import { useT } from '../../lib/i18n';
import '../SettleInPage.css';
import './Services.css';

const FILTER_KEYS = ['by', 'category', 'language', 'city', 'online', 'q'];
const EMPTY = { loading: true, error: '', services: [], featured: [], total: 0, page: 1, pages: 1 };

// 1 … 4 5 [6] 7 8 … 20
function pageList(page, pages) {
    const out = [];
    for (let n = 1; n <= pages; n += 1) {
        if (n === 1 || n === pages || Math.abs(n - page) <= 2) out.push(n);
        else if (out[out.length - 1] !== '…') out.push('…');
    }
    return out;
}

// The languages people here ask for most come first, then the rest
const LANGUAGE_ORDER = [...COMMON_LANGUAGES, ...Object.keys(LANGUAGES).filter(l => !COMMON_LANGUAGES.includes(l))];

// Services (/services): open to everyone, guests without students' names.
// Filters on the left take effect at once (each is one choice, so there is
// nothing to "apply"); search on top. Everything is in the address:
// ?by=&category=&language=&city=&online=1&q=&sort=&page=
const ServicesPage = () => {
    const t = useT();
    const guest = !isLoggedIn();
    const [params, setParams] = useSearchParams();
    const [state, setState] = useState(EMPTY);
    const [q, setQ] = useState(params.get('q') || '');
    const [city, setCity] = useState(params.get('city') || '');
    const [filtersOpen, setFiltersOpen] = useState(false); // phones: the sidebar folds away
    const topRef = useRef(null);
    const query = params.toString();

    useEffect(() => {
        let cancelled = false;
        setState(s => ({ ...s, loading: true }));
        apiRequest(`/api/services${query ? `?${query}` : ''}`).then(({ ok, data }) => {
            if (cancelled) return;
            setState(ok
                ? { loading: false, error: '', services: data.services, featured: data.featured || [], total: data.total, page: data.page, pages: data.pages }
                : { ...EMPTY, loading: false, error: data.error || t('Could not load the services') });
        });
        return () => { cancelled = true; };
    }, [query]); // eslint-disable-line react-hooks/exhaustive-deps

    // Back / forward or "Clear": the text boxes follow the address, but only when
    // the address value itself changed, so clicking a filter mid-word keeps the typing
    const urlQ = params.get('q') || '';
    const urlCity = params.get('city') || '';
    const lastUrl = useRef({ q: urlQ, city: urlCity });
    useEffect(() => {
        // (the box already says it, maybe with a trailing space: leave it alone)
        if (lastUrl.current.q !== urlQ && q.trim() !== urlQ) setQ(urlQ);
        if (lastUrl.current.city !== urlCity && city.trim() !== urlCity) setCity(urlCity);
        lastUrl.current = { q: urlQ, city: urlCity };
    }, [urlQ, urlCity]); // eslint-disable-line react-hooks/exhaustive-deps

    const set = (changes) => {
        const next = new URLSearchParams(params);
        for (const [k, v] of Object.entries(changes)) { if (v) next.set(k, v); else next.delete(k); }
        if (!('page' in changes)) next.delete('page');
        setParams(next, { replace: !('page' in changes) });
    };

    // Text boxes update the address after a short pause, like the marketplace
    useEffect(() => {
        const id = setTimeout(() => {
            if ((params.get('q') || '') !== q.trim() || (params.get('city') || '') !== city.trim()) set({ q: q.trim(), city: city.trim() });
        }, 350);
        return () => clearTimeout(id);
    }, [q, city]); // eslint-disable-line react-hooks/exhaustive-deps

    const goToPage = (n) => {
        set({ page: n > 1 ? String(n) : '' });
        topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    const by = params.get('by') || '';
    const category = params.get('category') || '';
    const sort = params.get('sort') || 'newest';
    const hasFilters = FILTER_KEYS.some(k => params.get(k));
    const sidebarCount = ['by', 'category', 'language', 'city', 'online'].filter(k => params.get(k)).length;
    const clearFilters = () => {
        setQ(''); setCity('');
        set(Object.fromEntries(FILTER_KEYS.map(k => [k, ''])));
    };

    const { loading, error, services, featured, total, page, pages } = state;
    const pageSize = 30; // PAGE_SIZE in server/lib/serviceRules.js
    const from = (page - 1) * pageSize + 1;
    const to = from + services.length - 1;
    const brand = brandFor(t.lang);
    const offerLink = guest ? '/register' : '/services/new';

    return (
        <div className="si-shell sv-shell">
            <AppNav />
            <main className="si-page sv-page" ref={topRef}>
                {guest && <GuestStrip text={t('You’re browsing as a guest. Sign up to see who offers a service and message them.')} />}

                <div className="sv-head">
                    <h1>{t('Services')}</h1>
                    {!guest && <Link to="/services/mine" className="si-link">{t('My services')}</Link>}
                </div>

                <div className="sv-browse">
                    {/* ---- left: who, what, language, where ---- */}
                    <aside className="sv-side">
                        <button
                            type="button"
                            className="sv-side-toggle"
                            aria-expanded={filtersOpen}
                            aria-controls="sv-side-panel"
                            onClick={() => setFiltersOpen(open => !open)}
                        >
                            {t('Filters')}{sidebarCount ? ` (${sidebarCount})` : ''}
                        </button>
                        <div id="sv-side-panel" className={`sv-side-panel${filtersOpen ? ' is-open' : ''}`}>
                            <fieldset className="sv-side-group">
                                <legend>{t('Offered by')}</legend>
                                <label className="sv-option">
                                    <input type="radio" name="sv-by" checked={!by} onChange={() => set({ by: '' })} />
                                    <span>{t('Everyone')}</span>
                                </label>
                                {Object.keys(PROVIDER_KINDS).map(kind => (
                                    <label key={kind} className="sv-option">
                                        <input type="radio" name="sv-by" checked={by === kind} onChange={() => set({ by: kind })} />
                                        <span>{kindLabel(PROVIDER_KINDS, kind, t)}</span>
                                    </label>
                                ))}
                            </fieldset>

                            <fieldset className="sv-side-group">
                                <legend>{t('Category')}</legend>
                                <ul className="sv-cats">
                                    <li>
                                        <button type="button" className={`sv-cat${!category ? ' is-on' : ''}`} aria-pressed={!category} onClick={() => set({ category: '' })}>
                                            <span className="sv-cat-all" aria-hidden="true" />{t('All categories')}
                                        </button>
                                    </li>
                                    {Object.entries(SERVICE_CATEGORIES).map(([key, label]) => (
                                        <li key={key}>
                                            <button type="button" className={`sv-cat${category === key ? ' is-on' : ''}`} aria-pressed={category === key} onClick={() => set({ category: category === key ? '' : key })}>
                                                <ServiceIcon category={key} />{t(label)}
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            </fieldset>

                            <label className="si-field sv-side-group">
                                <span className="sv-side-label">{t('Language')}</span>
                                <select value={params.get('language') || ''} onChange={e => set({ language: e.target.value })}>
                                    <option value="">{t('Any language')}</option>
                                    {LANGUAGE_ORDER.map(code => <option key={code} value={code}>{t(LANGUAGES[code])}</option>)}
                                </select>
                            </label>

                            <div className="sv-side-group">
                                <label className="si-field">
                                    <span className="sv-side-label">{t('City')}</span>
                                    <input list="sv-cities" value={city} onChange={e => setCity(e.target.value)} placeholder={t('Any city')} />
                                    <datalist id="sv-cities">{CITY_SUGGESTIONS.map(c => <option key={c} value={c} />)}</datalist>
                                </label>
                                <label className="si-check">
                                    <input type="checkbox" checked={params.get('online') === '1'} onChange={e => set({ online: e.target.checked ? '1' : '' })} />
                                    {t('Include online')}
                                </label>
                            </div>

                            {sidebarCount > 0 && (
                                <button type="button" className="si-linkbtn sv-side-clear" onClick={clearFilters}>{t('Clear filters')}</button>
                            )}
                        </div>
                    </aside>

                    {/* ---- right: search, the Sidro band, the cards ---- */}
                    <section className="sv-main" aria-label={t('Services')}>
                        <div className="sv-search" role="search">
                            <label htmlFor="sv-q" className="si-visually-hidden">{t('Search services')}</label>
                            <svg viewBox="0 0 24 24" aria-hidden="true" className="sv-search-icon"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></svg>
                            <input id="sv-q" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder={t('Search: translation, maths, moving…')} />
                        </div>

                        <div className="sv-results-bar">
                            <p aria-live="polite">
                                {loading
                                    ? t('Loading…')
                                    : pages > 1
                                        ? t('{from}–{to} of {total} services', { from, to, total })
                                        : total === 1 ? t('1 service') : t('{n} services', { n: total })}
                                {hasFilters && !loading && (
                                    <button type="button" className="si-linkbtn" onClick={clearFilters}>{t('Clear all')}</button>
                                )}
                            </p>
                            <label className="sv-sort">
                                <span>{t('Sort by')}</span>
                                <select value={sort} onChange={e => set({ sort: e.target.value === 'newest' ? '' : e.target.value })}>
                                    {Object.entries(SORTS).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
                                </select>
                            </label>
                        </div>

                        {error && <p className="si-error" role="alert">{error}</p>}

                        {/* Sidro's own services, only on the first page with no filters (the server sends them then) */}
                        {featured.length > 0 && (
                            <section className="sv-band" aria-labelledby="sv-band-title">
                                <h2 id="sv-band-title">{t('By {brand}', { brand })}</h2>
                                <ul className="sv-grid">
                                    {featured.map(s => <li key={s.id}><ServiceCard s={s} showProvider={false} /></li>)}
                                </ul>
                            </section>
                        )}

                        {!loading && !error && services.length === 0 && (
                            <div className="si-card si-empty sv-empty">
                                <h2>{hasFilters ? t('No services match yet') : t('No services yet')}</h2>
                                <p>{t('Try fewer filters, or be the first to offer this.')}</p>
                                <div className="sv-empty-actions">
                                    {hasFilters && <button type="button" className="si-btn si-btn--quiet" onClick={clearFilters}>{t('Clear all')}</button>}
                                    <Link to={offerLink} className="si-btn" onClick={() => guest && rememberReturn('/services/new')}>{t('Offer a service')}</Link>
                                </div>
                            </div>
                        )}

                        <ul className={`sv-grid${loading ? ' is-loading' : ''}`} aria-busy={loading}>
                            {/* Sidro's services already sit in the band above: don't show them twice */}
                            {services.filter(s => !featured.some(f => f.id === s.id)).map(s => <li key={s.id}><ServiceCard s={s} /></li>)}
                        </ul>

                        {pages > 1 && (
                            <nav className="sv-pager" aria-label={t('Pages')}>
                                <button type="button" className="si-btn si-btn--quiet si-btn--small" disabled={page <= 1} onClick={() => goToPage(page - 1)}>{t('Previous')}</button>
                                <ol>
                                    {pageList(page, pages).map((n, i) => (
                                        <li key={`${n}-${i}`}>
                                            {n === '…'
                                                ? <span className="sv-pager-gap" aria-hidden="true">…</span>
                                                : <button type="button" className={n === page ? 'is-current' : ''} aria-current={n === page ? 'page' : undefined} onClick={() => goToPage(n)}>{n}</button>}
                                        </li>
                                    ))}
                                </ol>
                                <button type="button" className="si-btn si-btn--quiet si-btn--small" disabled={page >= pages} onClick={() => goToPage(page + 1)}>{t('Next')}</button>
                            </nav>
                        )}
                    </section>
                </div>
            </main>
        </div>
    );
};

export default ServicesPage;
