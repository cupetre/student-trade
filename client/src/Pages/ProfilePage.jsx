import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import AppNav from '../components/AppNav.jsx';
import Avatar from '../components/Avatar.jsx';
import ReviewList from '../components/ReviewList.jsx';
import AccountSettings from '../components/AccountSettings.jsx';
import { RatingSummary } from '../components/Stars.jsx';
import { apiRequest } from '../lib/api';
import { resolveMediaUrl } from '../lib/media';
import { updateCurrentUser, isMember, hostsPlaces, offersServices } from '../lib/useCurrentUser';
import { brandFor } from '../lib/brand';
import { useT, localeFor } from '../lib/i18n';
import './housing/Housing.css';
import './profile/Profile.css';
import './ProfilePage.css';

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_PHOTO_MB = 5;
const MAX_BIO = 1000;

function memberSince(value, lang) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(localeFor(lang), { month: 'long', year: 'numeric' });
}

const Chevron = () => (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="mp-chevron"><path d="M9 6l6 6-6 6" /></svg>
);

// My profile (/profilepage): name, photo and bio, reviews about me, and
// shortcuts to everything else that's mine. Same look as the housing pages.
// Members: what they use Sidro for (renting out places, offering services),
// each with where its approval stands, and a button to turn on the other one.
// The top bar's account menu links here (/profilepage#uses).
const USE_STATUS = { pending: 'Waiting for approval', approved: 'Approved', rejected: 'Not approved' };
function UsesCard({ me, onChanged }) {
    const t = useT();
    const navigate = useNavigate();
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');

    const turnOn = async (use) => {
        setBusy(use);
        setError('');
        const { ok, data } = await apiRequest('/api/users/me/uses', { method: 'PUT', body: { [use]: true } });
        setBusy('');
        if (!ok) { setError(data.error); return; }
        onChanged(data);
        // A provider profile is what gets checked: fill it in straight away
        if (use === 'services') navigate('/services/profile', { state: { flash: t('Tell students who you are first. We check every new provider once.') } });
    };

    const rows = [
        { use: 'housing', label: t('Rent out places'), on: hostsPlaces(me), status: me.landlord_status, reason: me.landlord_reason, to: '/housing/mine', open: t('My places') },
        { use: 'services', label: t('Offer services'), on: offersServices(me), status: me.provider_status, reason: me.provider_reason, to: '/services/mine', open: t('My services') },
    ];
    return (
        <section id="uses" className="mp-card mp-uses" aria-labelledby="mp-uses-title">
            <h2 id="mp-uses-title">{t('What you use {brand} for', { brand: brandFor(t.lang) })}</h2>
            <ul>
                {rows.map(r => (
                    <li key={r.use}>
                        <span className="mp-uses-label">
                            <strong>{r.label}</strong>
                            {r.on && <span className={`mp-use-status mp-use-status--${r.status}`}>{t(USE_STATUS[r.status] || 'Waiting for approval')}</span>}
                            {r.on && r.status === 'rejected' && r.reason && <span className="mp-use-reason">{t('Reason: {reason}', { reason: r.reason })}</span>}
                        </span>
                        {r.on
                            ? <Link to={r.to} className="hs-link-btn">{r.open}</Link>
                            : <button type="button" className="hs-btn hs-btn--ghost hs-btn--small" disabled={Boolean(busy)} onClick={() => turnOn(r.use)}>{busy === r.use ? t('Saving…') : t('Turn on')}</button>}
                    </li>
                ))}
            </ul>
            <p className="mp-uses-note">{t('We check each one once before your listings or services show to students.')}</p>
            {error && <p className="hs-field-error" role="alert">{error}</p>}
        </section>
    );
}

const ProfilePage = () => {
    const t = useT();
    const [me, setMe] = useState(null);
    const [loadError, setLoadError] = useState('');
    const [reviews, setReviews] = useState([]);
    const [counts, setCounts] = useState({ items: null, places: null });
    const [rentalComplete, setRentalComplete] = useState(null);

    const [editing, setEditing] = useState(false);
    const [form, setForm] = useState({ fullname: '', bio: '' });
    const [photo, setPhoto] = useState(null); // { file, url }
    const [errors, setErrors] = useState({});
    const [formError, setFormError] = useState('');
    const [saving, setSaving] = useState(false);
    const [flash, setFlash] = useState('');

    useEffect(() => {
        let cancelled = false;
        apiRequest('/api/users/fetch_profile').then(({ ok, data }) => {
            if (cancelled) return;
            if (!ok) { setLoadError(data.error); return; }
            setMe(data);
            const landlord = isMember(data);

            // Everything else loads alongside; a failure just leaves that part out
            apiRequest('/api/rr/get_reviews').then(r => { if (!cancelled && r.ok) setReviews(r.data); });
            apiRequest('/api/housing/mine').then(r => { if (!cancelled && r.ok) setCounts(c => ({ ...c, places: r.data.length })); });
            if (!landlord) {
                apiRequest('/api/listings/fetch_my_listings').then(r => { if (!cancelled && r.ok) setCounts(c => ({ ...c, items: r.data.length })); });
                apiRequest('/api/users/me/student-profile').then(r => { if (!cancelled && r.ok) setRentalComplete(Boolean(r.data.complete)); });
            }
        });
        return () => { cancelled = true; };
    }, []);

    // /profilepage#uses (from the account menu): scroll there once the page has loaded
    const location = useLocation();
    const loaded = Boolean(me);
    useEffect(() => {
        if (loaded && location.hash === '#uses') document.getElementById('uses')?.scrollIntoView({ block: 'start' });
    }, [loaded, location.hash]);

    // Free the photo preview when it's replaced or the page closes
    useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);

    const startEditing = () => {
        setForm({ fullname: me.fullname || '', bio: me.bio || '' });
        setPhoto(null);
        setErrors({});
        setFormError('');
        setFlash('');
        setEditing(true);
    };

    const cancel = () => { setEditing(false); setPhoto(null); };

    const handleChange = (e) => {
        const { name, value } = e.target;
        setForm(prev => ({ ...prev, [name]: value }));
        if (errors[name]) setErrors(prev => ({ ...prev, [name]: '' }));
    };

    const handleFile = (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        if (!PHOTO_TYPES.includes(file.type)) { setErrors(prev => ({ ...prev, photo: t('Use a JPG, PNG or WebP photo.') })); return; }
        if (file.size > MAX_PHOTO_MB * 1024 * 1024) { setErrors(prev => ({ ...prev, photo: t('The photo can be at most {n} MB.', { n: MAX_PHOTO_MB }) })); return; }
        setErrors(prev => ({ ...prev, photo: '' }));
        setPhoto({ file, url: URL.createObjectURL(file) });
    };

    const save = async (e) => {
        e.preventDefault();
        const name = form.fullname.trim();
        if (name.length < 2) { setErrors({ fullname: t('Enter your full name.') }); return; }

        const data = new FormData();
        data.append('fullname', name);
        data.append('bio', form.bio.trim());
        if (photo) data.append('profilePicture', photo.file);

        setSaving(true);
        setFormError('');
        const { ok, data: result } = await apiRequest('/api/users/edit_profile', { method: 'PUT', formData: data });
        setSaving(false);
        if (!ok) {
            if (result.field) setErrors({ [result.field]: result.error });
            else setFormError(result.error);
            return;
        }

        setMe(prev => ({
            ...prev,
            fullname: name,
            bio: form.bio.trim(),
            profile_picture: result.result?.profile_picture || prev.profile_picture,
        }));
        // the top bar shows the new name and photo straight away
        updateCurrentUser({
            fullname: name,
            bio: form.bio.trim(),
            ...(result.result?.profile_picture ? { profile_picture: result.result.profile_picture } : {}),
        });
        setEditing(false);
        setPhoto(null);
        setFlash(t('Your profile was saved.'));
    };

    if (loadError || !me) {
        return (
            <div className="hs-shell">
                <AppNav />
                <main className="hs-page">
                    {loadError ? <div className="hs-alert hs-alert--error" role="alert">{loadError}</div> : <p className="hs-muted">{t('Loading…')}</p>}
                </main>
            </div>
        );
    }

    const landlord = isMember(me);
    const currentPhoto = photo?.url || resolveMediaUrl(me.profile_picture);
    const rating = reviews.length
        ? { count: reviews.length, average: reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / reviews.length }
        : null;

    const roleTag = landlord && !hostsPlaces(me)
        ? <span className="hs-tag">{t('Member')}</span>
        : landlord
        ? (me.landlord_status === 'approved' ? <span className="hs-tag hs-tag--good">{t('Verified landlord')}</span> : <span className="hs-tag">{t('Landlord · being reviewed')}</span>)
        : <span className="hs-tag hs-tag--good">{t('Verified student')}</span>;

    return (
        <div className="hs-shell">
            <AppNav />
            <main className="hs-page mp-page">
                <header className="hs-head">
                    <h1>{t('My profile')}</h1>
                </header>

                {flash && <div className="hs-alert hs-alert--success" role="status">{flash}</div>}

                <div className="mp-grid">
                    <div className="mp-main">
                        {/* ---- about you ---- */}
                        {!editing ? (
                            <section className="mp-card mp-about" aria-label={t('About you')}>
                                <Avatar src={currentPhoto} name={me.fullname} size={104} className="mp-avatar" />
                                <div className="mp-about-info">
                                    <div className="mp-about-top">
                                        <h2>{me.fullname}</h2>
                                        <button type="button" className="hs-btn hs-btn--small hs-btn--ghost" onClick={startEditing}>{t('Edit profile')}</button>
                                    </div>
                                    <div className="mp-tags">
                                        {roleTag}
                                        {me.created_at && <span className="hs-muted">{t('Member since {date}', { date: memberSince(me.created_at, t.lang) })}</span>}
                                    </div>
                                    <p className="mp-email">{me.email}</p>
                                    {me.bio
                                        ? <p className="mp-bio">{me.bio}</p>
                                        : (
                                            <p className="mp-bio mp-bio--empty">
                                                {landlord
                                                    ? t('No bio yet. A few words about you or your agency help people trust you.')
                                                    : t('No bio yet. A few words about what you study and where you’re from help people trust you.')}
                                                {' '}<button type="button" className="hs-link-btn" onClick={startEditing}>{t('Add a few words')}</button>
                                            </p>
                                        )}
                                </div>
                            </section>
                        ) : (
                            <form className="mp-card mp-edit" onSubmit={save} noValidate aria-label={t('Edit your profile')}>
                                <h2>{t('Edit profile')}</h2>
                                {formError && <div className="hs-alert hs-alert--error" role="alert">{formError}</div>}

                                <div className="mp-photo">
                                    <Avatar src={currentPhoto} name={form.fullname || me.fullname} size={88} className="mp-avatar" />
                                    <div>
                                        <div className="mp-photo-actions">
                                            <label className="hs-btn hs-btn--small hs-btn--ghost mp-upload">
                                                <input type="file" accept={PHOTO_TYPES.join(',')} onChange={handleFile} />
                                                {currentPhoto ? t('Change photo') : t('Add a photo')}
                                            </label>
                                            {photo && <button type="button" className="hs-link-btn" onClick={() => setPhoto(null)}>{t('Undo')}</button>}
                                        </div>
                                        <p className="hs-hint">{t('A clear photo of your face. JPG, PNG or WebP, up to {n} MB.', { n: MAX_PHOTO_MB })}</p>
                                        {errors.photo && <p className="hs-field-error" role="alert">{errors.photo}</p>}
                                    </div>
                                </div>

                                <div className={`hs-field ${errors.fullname ? 'has-error' : ''}`}>
                                    <label htmlFor="mp-name">{t('Full name')}</label>
                                    <input id="mp-name" name="fullname" type="text" maxLength={100} value={form.fullname} onChange={handleChange}
                                        aria-invalid={Boolean(errors.fullname)} aria-describedby={errors.fullname ? 'mp-name-error' : undefined} />
                                    {errors.fullname && <p className="hs-field-error" id="mp-name-error">{errors.fullname}</p>}
                                </div>

                                <div className="hs-field">
                                    <label htmlFor="mp-email">{t('Email')}</label>
                                    <input id="mp-email" type="email" value={me.email} readOnly disabled aria-describedby="mp-email-hint" />
                                    <p className="hs-hint" id="mp-email-hint">
                                        {landlord ? t('Your login email can’t be changed here.') : t('Your verified university email can’t be changed.')}
                                    </p>
                                </div>

                                <div className="hs-field">
                                    <label htmlFor="mp-bio">{t('Bio')} <span className="hs-optional">{t('(optional)')}</span></label>
                                    <textarea id="mp-bio" name="bio" rows="4" maxLength={MAX_BIO} value={form.bio} onChange={handleChange} aria-describedby="mp-bio-hint" />
                                    <p className="hs-hint" id="mp-bio-hint">
                                        {landlord ? t('Who you are and what you rent out.') : t('What you study, where you’re from, what you’re into.')} {form.bio.length}/{MAX_BIO}
                                    </p>
                                </div>

                                <div className="hs-form-nav">
                                    <button type="button" className="hs-btn hs-btn--ghost" onClick={cancel}>{t('Cancel')}</button>
                                    <button type="submit" className="hs-btn" disabled={saving}>{saving ? t('Saving…') : t('Save profile')}</button>
                                </div>
                            </form>
                        )}

                        {/* ---- reviews ---- */}
                        <section className="mp-reviews" aria-labelledby="mp-reviews-title">
                            <div className="mp-section-head">
                                <h2 id="mp-reviews-title">{t('Reviews about you')}</h2>
                                {rating && <RatingSummary rating={rating} />}
                            </div>
                            <ReviewList reviews={reviews}
                                emptyText={landlord
                                    ? t('No reviews yet. Tenants can review you once they’ve stayed in one of your places.')
                                    : t('No reviews yet. After you buy, sell or rent here, people can review you from your conversation.')} />
                        </section>

                        {/* ---- password, delete account ---- */}
                        <AccountSettings hasPassword={me.has_password !== false} email={me.email} />
                    </div>

                    {/* ---- shortcuts ---- */}
                    <aside className="mp-side" aria-label={t('Your things')}>
                        {landlord && (
                            <UsesCard me={me} onChanged={(data) => {
                                setMe(data);
                                updateCurrentUser({ landlord_status: data.landlord_status, provider_status: data.provider_status });
                            }} />
                        )}
                        {!landlord && (
                            <Link to="/profile/student" className={`mp-card mp-rental ${rentalComplete ? 'is-done' : ''}`}>
                                <span className="mp-rental-text">
                                    <strong>{t('Rental profile')}</strong>
                                    <span>
                                        {rentalComplete === null ? t('What landlords see when you message them.')
                                            : rentalComplete ? t('Complete. Landlords see it when you message them.')
                                                : t('Not finished. Complete it before you message landlords.')}
                                    </span>
                                </span>
                                {rentalComplete !== null && (
                                    <span className={`hs-status ${rentalComplete ? 'hs-status--live' : 'hs-status--soon'}`}>
                                        {rentalComplete ? t('Complete') : t('To do')}
                                    </span>
                                )}
                                <Chevron />
                            </Link>
                        )}

                        <nav className="mp-card mp-links" aria-label={t('Shortcuts')}>
                            {!landlord && (
                                <Link to="/marketplace/mine">
                                    <span>{t('My items')}</span>
                                    {counts.items !== null && <span className="mp-count">{counts.items}</span>}
                                    <Chevron />
                                </Link>
                            )}
                            {(!landlord || hostsPlaces(me)) && (
                                <Link to="/housing/mine">
                                    <span>{t('My places')}</span>
                                    {counts.places !== null && <span className="mp-count">{counts.places}</span>}
                                    <Chevron />
                                </Link>
                            )}
                            {(!landlord || offersServices(me)) && <Link to="/services/mine"><span>{t('My services')}</span><Chevron /></Link>}
                            {!landlord && <Link to="/housing/saved"><span>{t('Saved places')}</span><Chevron /></Link>}
                            {!landlord && <Link to="/housing/stays"><span>{t('My stays')}</span><Chevron /></Link>}
                            <Link to="/chatpage"><span>{t('Messages')}</span><Chevron /></Link>
                        </nav>

                        <Link to={`/users/${me.id}`} className="mp-card mp-preview">
                            <span>
                                <strong>{t('How others see you')}</strong>
                                <span>{t('Your public page, the way students and landlords see it.')}</span>
                            </span>
                            <Chevron />
                        </Link>
                    </aside>
                </div>
            </main>
        </div>
    );
};

export default ProfilePage;
