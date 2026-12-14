import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ServicesLayout from './ServicesLayout.jsx';
import ServiceIcon from './ServiceIcon.jsx';
import { SERVICE_CATEGORIES, SERVICE_CATEGORY_HINTS, PRICE_TYPES, CITY_SUGGESTIONS, COMMON_LANGUAGES } from './serviceOptions';
import { apiRequest } from '../../lib/api';
import { LANGUAGES } from '../../lib/profileOptions';
import { useT } from '../../lib/i18n';

const EMPTY = { category: '', title: '', description: '', languages: [], price_type: 'ask', price: '', city: '', online: false };
const PRICED = ['fixed', 'hourly', 'per_page'];

// Offer a service (/services/new) or edit one (/services/:id/edit).
// Members need a provider profile first: without one (or with a rejected one)
// they are sent to the provider profile editor, which brings them back here.
const ServiceFormPage = () => {
    const { id } = useParams();
    const t = useT();
    const navigate = useNavigate();
    const [form, setForm] = useState(EMPTY);
    const [loading, setLoading] = useState(true);
    const [errors, setErrors] = useState({});
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const [moreLangs, setMoreLangs] = useState(false);

    const toProfile = (flash) => navigate('/services/profile', { replace: true, state: { flash, next: '/services/new' } });

    useEffect(() => {
        let cancelled = false;
        if (id) {
            apiRequest(`/api/services/${encodeURIComponent(id)}`).then(({ ok, data }) => {
                if (cancelled) return;
                setLoading(false);
                if (!ok || !data.service.own) { setError(ok ? t('You can only edit your own services.') : data.error); return; }
                const s = data.service;
                setForm({ ...EMPTY, ...s, price: s.price ?? '', city: s.city || '' });
                if (s.languages.some(l => !COMMON_LANGUAGES.includes(l))) setMoreLangs(true);
            });
        } else {
            // A member without a usable provider profile fills that in first. Signing up
            // with "Offer services" makes an empty one, so empty counts as missing.
            apiRequest('/api/services/profile/me').then(({ ok, data }) => {
                if (cancelled) return;
                const pr = data?.profile;
                const empty = pr && !pr.display_name && !pr.headline && !pr.about;
                if (ok && data.needs_approval && (!pr || empty || pr.status === 'rejected')) {
                    toProfile(pr?.status === 'rejected'
                        ? t('Your provider profile wasn’t approved. Update it and it will be checked again.')
                        : t('Tell students who you are first. We check every new provider once.'));
                    return;
                }
                setLoading(false);
            });
        }
        return () => { cancelled = true; };
    }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

    const set = (key) => (e) => setForm(f => ({ ...f, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
    const toggleLang = (code) => setForm(f => ({ ...f, languages: f.languages.includes(code) ? f.languages.filter(l => l !== code) : [...f.languages, code] }));

    const submit = async (e) => {
        e.preventDefault();
        setSaving(true);
        setErrors({});
        setError('');
        const body = { ...form, price: PRICED.includes(form.price_type) ? form.price : null };
        const { ok, data } = await apiRequest(id ? `/api/services/${id}` : '/api/services', { method: id ? 'PUT' : 'POST', body });
        setSaving(false);
        if (!ok) {
            // The server's word on who may offer: go and fill in the provider profile
            if (data.code === 'NOT_A_PROVIDER') { toProfile(data.error); return; }
            if (data.field) setErrors({ [data.field]: data.error }); else setError(data.error);
            return;
        }
        navigate(`/services/${data.service.id}`);
    };

    if (loading) return <ServicesLayout><p className="si-muted si-center">{t('Loading…')}</p></ServicesLayout>;

    const needsPrice = PRICED.includes(form.price_type);
    const shownLangs = moreLangs ? Object.keys(LANGUAGES) : COMMON_LANGUAGES;
    const err = (f) => errors[f] && <em className="si-error">{errors[f]}</em>;
    const back = id ? `/services/${id}` : '/services';

    return (
        <ServicesLayout narrow>
            <form className="si-service-form" onSubmit={submit} noValidate>
                <Link to={back} className="si-back">{id ? t('Back to the service') : t('All services')}</Link>
                <h1>{id ? t('Edit your service') : t('Offer a service')}</h1>
                <p className="si-muted">{t('New services are checked by a person before they go live.')}</p>
                {error && <p className="si-error" role="alert">{error}</p>}

                <div className="si-card">
                    <fieldset className="si-field">
                        <legend>{t('What do you offer?')}</legend>
                        <div className="si-category-pick">
                            {Object.entries(SERVICE_CATEGORIES).map(([k, label]) => (
                                <label key={k} className={`si-category-option${form.category === k ? ' is-on' : ''}`}>
                                    <input type="radio" name="category" value={k} checked={form.category === k} onChange={set('category')} />
                                    <strong className="sv-option-title"><ServiceIcon category={k} />{t(label)}</strong>
                                    <span>{t(SERVICE_CATEGORY_HINTS[k])}</span>
                                </label>
                            ))}
                        </div>
                        {err('category')}
                    </fieldset>
                    {form.category === 'certified_translation' && (
                        <p className="si-note">{t('Certified translations can only be offered by court interpreters. Use the name you’re listed under in the Ministry of Justice register, so we can find you there before your service goes live.')}</p>
                    )}
                    <p className="si-note">{t('Not offered on Sidro: doing someone’s exam, assignment or graded project for them (tutoring and help are fine), and health services such as massage.')}</p>
                </div>

                <div className="si-card si-form-stack">
                    <label className="si-field">
                        <span>{t('Title')}</span>
                        <input value={form.title} onChange={set('title')} maxLength={120} placeholder={form.category === 'certified_translation' ? t('e.g. Court translations Macedonian – Slovene – English') : t('e.g. Maths tutoring for first-year students')} aria-invalid={Boolean(errors.title)} />
                        {err('title')}
                    </label>
                    <label className="si-field">
                        <span>{t('Description')}</span>
                        <textarea rows={7} value={form.description} onChange={set('description')} maxLength={3000} placeholder={t('What you do, for whom, how long it takes, what the student needs to bring or send.')} aria-invalid={Boolean(errors.description)} />
                        {err('description')}
                    </label>

                    <fieldset className="si-field">
                        <legend>{form.category === 'certified_translation' ? t('Languages you translate between') : t('Languages you can do it in')}</legend>
                        <div className="si-chips">
                            {shownLangs.map(code => (
                                <button key={code} type="button" className={`si-chip${form.languages.includes(code) ? ' is-on' : ''}`} aria-pressed={form.languages.includes(code)} onClick={() => toggleLang(code)}>
                                    {t(LANGUAGES[code])}
                                </button>
                            ))}
                        </div>
                        {!moreLangs && <button type="button" className="si-linkbtn" onClick={() => setMoreLangs(true)}>{t('More languages')}</button>}
                        {err('languages')}
                    </fieldset>
                </div>

                <div className="si-card si-form-stack">
                    <div className="si-form-row">
                        <label className="si-field">
                            <span>{t('How you charge')}</span>
                            <select value={form.price_type} onChange={set('price_type')}>
                                {Object.entries(PRICE_TYPES).map(([k, label]) => <option key={k} value={k}>{t(label)}</option>)}
                            </select>
                        </label>
                        {needsPrice && (
                            <label className="si-field">
                                <span>{t('Price (€)')}</span>
                                <input type="number" min="0" step="0.5" inputMode="decimal" value={form.price} onChange={set('price')} aria-invalid={Boolean(errors.price)} />
                                {err('price')}
                            </label>
                        )}
                    </div>
                    <div className="si-form-row">
                        <label className="si-field">
                            <span>{t('City')}</span>
                            <input list="sv-form-cities" value={form.city} onChange={set('city')} aria-invalid={Boolean(errors.city)} />
                            <datalist id="sv-form-cities">{CITY_SUGGESTIONS.map(c => <option key={c} value={c} />)}</datalist>
                            {err('city')}
                        </label>
                        <label className="si-check si-check--field">
                            <input type="checkbox" checked={form.online} onChange={set('online')} />
                            {t('Also works online')}
                        </label>
                    </div>
                </div>

                <p className="si-muted si-small">{t('Students contact you through Sidro messages. Sidro doesn’t take part in payments: you agree on them yourselves.')}</p>
                <div className="si-row-actions">
                    <button type="submit" className="si-btn" disabled={saving}>{saving ? t('Saving…') : id ? t('Save changes') : t('Send for review')}</button>
                    <Link to={back} className="si-linkbtn">{t('Cancel')}</Link>
                </div>
            </form>
        </ServicesLayout>
    );
};

export default ServiceFormPage;
