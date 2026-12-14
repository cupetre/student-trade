import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import ServicesLayout from './ServicesLayout.jsx';
import { PROVIDER_TYPES, PROVIDER_STATUS, CITY_SUGGESTIONS, COMMON_LANGUAGES } from './serviceOptions';
import { apiRequest } from '../../lib/api';
import { refreshCurrentUser, useCurrentUser } from '../../lib/useCurrentUser';
import { LANGUAGES } from '../../lib/profileOptions';
import { useT } from '../../lib/i18n';

const EMPTY = { provider_type: 'individual', display_name: '', registration_number: '', headline: '', about: '', website: '', city: '', languages: [] };

// Your provider profile (/services/profile): who students see behind your
// services. Members are checked once by an admin (again if the name, type or
// registration number changes); students' profiles need no check.
const ProviderProfilePage = () => {
    const t = useT();
    const navigate = useNavigate();
    const location = useLocation();
    const { user } = useCurrentUser();
    const next = location.state?.next || '';
    const [form, setForm] = useState(EMPTY);
    const [status, setStatus] = useState(null);
    const [needsApproval, setNeedsApproval] = useState(false);
    const [loading, setLoading] = useState(true);
    const [errors, setErrors] = useState({});
    const [error, setError] = useState('');
    const [saved, setSaved] = useState('');
    const [saving, setSaving] = useState(false);
    const [moreLangs, setMoreLangs] = useState(false);

    useEffect(() => {
        apiRequest('/api/services/profile/me').then(({ ok, data }) => {
            setLoading(false);
            if (!ok) { setError(data.error); return; }
            setNeedsApproval(data.needs_approval);
            if (data.profile) {
                setForm({ ...EMPTY, ...data.profile });
                setStatus(data.profile.status);
                if (data.profile.languages.some(l => !COMMON_LANGUAGES.includes(l))) setMoreLangs(true);
            }
        });
    }, []);

    const set = (key) => (e) => setForm(f => ({ ...f, [key]: e.target.value }));
    const toggleLang = (code) => setForm(f => ({ ...f, languages: f.languages.includes(code) ? f.languages.filter(l => l !== code) : [...f.languages, code] }));

    const submit = async (e) => {
        e.preventDefault();
        setSaving(true);
        setErrors({});
        setError('');
        setSaved('');
        const { ok, data } = await apiRequest('/api/services/profile/me', { method: 'PUT', body: form });
        setSaving(false);
        if (!ok) {
            if (data.field) setErrors({ [data.field]: data.error }); else setError(data.error);
            return;
        }
        setStatus(data.profile.status);
        setForm({ ...EMPTY, ...data.profile });
        refreshCurrentUser(); // the top bar's "My services" and "Provider profile" depend on it
        // Came here from "Offer a service": carry on there (a waiting profile can already send services for review)
        if (next) { navigate(next, { replace: true }); return; }
        setSaved(data.profile.status === 'pending' && needsApproval
            ? t('Saved. We’ll check your profile and let you know.')
            : t('Saved.'));
    };

    if (loading) return <ServicesLayout><p className="si-muted si-center">{t('Loading…')}</p></ServicesLayout>;

    const business = form.provider_type !== 'individual';
    const shownLangs = moreLangs ? Object.keys(LANGUAGES) : COMMON_LANGUAGES;
    const err = (f) => errors[f] && <em className="si-error">{errors[f]}</em>;

    return (
        <ServicesLayout narrow>
            <form className="si-service-form" onSubmit={submit} noValidate>
                <Link to="/services/mine" className="si-back">{t('My services')}</Link>
                <div className="si-services-head">
                    <h1>{t('Provider profile')}</h1>
                    {status && needsApproval && <span className={`sv-pstatus sv-pstatus--${status}`}>{t(PROVIDER_STATUS[status])}</span>}
                </div>
                {needsApproval && <p className="si-muted">{t('Students see this next to your services. We check every new provider once before their services show, and again if the name, type or registration number changes.')}</p>}
                {location.state?.flash && !saved && <p className="si-note" role="status">{location.state.flash}</p>}
                {saved && <p className="si-flash" role="status">{saved}</p>}
                {error && <p className="si-error" role="alert">{error}</p>}

                <div className="si-card si-form-stack">
                    <fieldset className="si-field">
                        <legend>{t('You offer services as')}</legend>
                        <div className="sv-type-pick">
                            {Object.entries(PROVIDER_TYPES).map(([k, label]) => (
                                <label key={k} className={`si-category-option${form.provider_type === k ? ' is-on' : ''}`}>
                                    <input type="radio" name="provider_type" value={k} checked={form.provider_type === k} onChange={set('provider_type')} />
                                    <strong>{t(label)}</strong>
                                </label>
                            ))}
                        </div>
                        {err('provider_type')}
                    </fieldset>

                    <div className="si-form-row">
                        <label className="si-field">
                            <span>{business ? t('Business name, as registered') : t('Name shown')} {!business && <small>{t('Optional. Empty = {name}', { name: user?.fullname || '' })}</small>}</span>
                            <input value={form.display_name} onChange={set('display_name')} maxLength={120} aria-invalid={Boolean(errors.display_name)} />
                            {err('display_name')}
                        </label>
                        {business && (
                            <label className="si-field">
                                <span>{t('Registration or tax number')} <small>{t('Matična or davčna številka, so we can find you in the business register')}</small></span>
                                <input value={form.registration_number} onChange={set('registration_number')} maxLength={30} aria-invalid={Boolean(errors.registration_number)} />
                                {err('registration_number')}
                            </label>
                        )}
                    </div>

                    <label className="si-field">
                        <span>{t('Headline')} <small>{t('One line under your name')}</small></span>
                        <input value={form.headline} onChange={set('headline')} maxLength={160} placeholder={t('e.g. Web developer for small businesses')} aria-invalid={Boolean(errors.headline)} />
                        {err('headline')}
                    </label>
                    <label className="si-field">
                        <span>{t('About you and your work')}</span>
                        <textarea rows={6} value={form.about} onChange={set('about')} maxLength={3000} placeholder={t('What you do, your experience, how you like to work with students.')} aria-invalid={Boolean(errors.about)} />
                        {err('about')}
                    </label>
                </div>

                <div className="si-card si-form-stack">
                    <div className="si-form-row">
                        <label className="si-field">
                            <span>{t('Website')} <small>{t('Optional')}</small></span>
                            <input type="url" inputMode="url" value={form.website} onChange={set('website')} maxLength={300} placeholder="example.si" aria-invalid={Boolean(errors.website)} />
                            {err('website')}
                        </label>
                        <label className="si-field">
                            <span>{t('City')}</span>
                            <input list="sv-profile-cities" value={form.city} onChange={set('city')} maxLength={100} aria-invalid={Boolean(errors.city)} />
                            <datalist id="sv-profile-cities">{CITY_SUGGESTIONS.map(c => <option key={c} value={c} />)}</datalist>
                            {err('city')}
                        </label>
                    </div>
                    <fieldset className="si-field">
                        <legend>{t('Languages you speak')}</legend>
                        <div className="si-chips">
                            {shownLangs.map(code => (
                                <button key={code} type="button" className={`si-chip${form.languages.includes(code) ? ' is-on' : ''}`} aria-pressed={form.languages.includes(code)} onClick={() => toggleLang(code)}>
                                    {t(LANGUAGES[code])}
                                </button>
                            ))}
                        </div>
                        {!moreLangs && <button type="button" className="si-linkbtn" onClick={() => setMoreLangs(true)}>{t('More languages')}</button>}
                    </fieldset>
                </div>

                <div className="si-row-actions">
                    <button type="submit" className="si-btn" disabled={saving}>
                        {saving ? t('Saving…') : next ? t('Save and continue') : status ? t('Save changes') : needsApproval ? t('Send for review') : t('Save')}
                    </button>
                    {user && status && <Link to={`/services/providers/${user.id}`} className="si-linkbtn">{t('See your provider page')}</Link>}
                </div>
            </form>
        </ServicesLayout>
    );
};

export default ProviderProfilePage;
