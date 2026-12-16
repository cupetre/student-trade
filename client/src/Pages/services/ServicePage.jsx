import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ServicesLayout from './ServicesLayout.jsx';
import ServiceIcon from './ServiceIcon.jsx';
import { InterpreterBadge, KindTag, ProviderLine } from './ServiceBits.jsx';
import { SERVICE_CATEGORIES, SERVICE_STATUS, servicePrice, providerName } from './serviceOptions';
import ReportForm from '../../components/ReportForm.jsx';
import { apiRequest } from '../../lib/api';
import { isLoggedIn } from '../../lib/auth';
import { rememberReturn } from '../../lib/returnTo';
import { LANGUAGES } from '../../lib/profileOptions';
import { useT } from '../../lib/i18n';

const REGISTER_URL = 'https://www.gov.si/podrocja/pravna-drzava-in-pravosodje/pravosodni-sistem/imenik-sodnih-tolmacev/';

// The owner's box: status, edit, pause / put back, delete
function OwnerBox({ s, onChanged }) {
    const t = useT();
    const navigate = useNavigate();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [confirm, setConfirm] = useState(false);

    const setStatus = async (status) => {
        setBusy(true);
        const { ok, data } = await apiRequest(`/api/services/${s.id}/status`, { method: 'PATCH', body: { status } });
        setBusy(false);
        if (!ok) setError(data.error); else onChanged();
    };
    const remove = async () => {
        setBusy(true);
        const { ok, data } = await apiRequest(`/api/services/${s.id}`, { method: 'DELETE' });
        setBusy(false);
        if (!ok) { setError(data.error); return; }
        navigate('/services/mine', { state: { flash: t('Service deleted.') } });
    };

    return (
        <div className="si-card si-box">
            <strong>{t('Your service')}</strong>
            <p><span className={`si-status si-status--${s.status}`}>{t(SERVICE_STATUS[s.status])}</span></p>
            {s.status === 'pending_review' && <p className="si-muted">{t('We check every new service before it goes live, usually within a day.')}</p>}
            {s.status === 'rejected' && <p className="si-muted">{t('It wasn’t approved. Edit it and it will be checked again.')}</p>}
            {s.status === 'removed' && <p className="si-muted">{t('We took this down.')}</p>}
            {s.admin_note && <p className="si-muted">{t('Reason: {reason}', { reason: s.admin_note })}</p>}
            <div className="si-row-actions">
                {s.status !== 'removed' && <Link to={`/services/${s.id}/edit`} className="si-btn si-btn--small">{t('Edit')}</Link>}
                {s.status === 'active' && <button type="button" className="si-btn si-btn--quiet si-btn--small" disabled={busy} onClick={() => setStatus('paused')}>{t('Pause')}</button>}
                {s.status === 'paused' && <button type="button" className="si-btn si-btn--quiet si-btn--small" disabled={busy} onClick={() => setStatus('active')}>{t('Put it back')}</button>}
            </div>
            {!confirm
                ? <button type="button" className="si-linkbtn si-linkbtn--danger" onClick={() => setConfirm(true)}>{t('Delete')}</button>
                : (
                    <span className="si-confirm">
                        {t('Delete for good?')}
                        <button type="button" className="si-btn si-btn--small si-btn--danger" disabled={busy} onClick={remove}>{t('Delete')}</button>
                        <button type="button" className="si-linkbtn" onClick={() => setConfirm(false)}>{t('Keep it')}</button>
                    </span>
                )}
            {error && <p className="si-error" role="alert">{error}</p>}
        </div>
    );
}

// One service (/services/:id). Open to guests, who don't see students' names
// or the whole description. Any logged-in account can message the provider.
const ServicePage = () => {
    const { id } = useParams();
    const t = useT();
    const navigate = useNavigate();
    const guest = !isLoggedIn();
    const [state, setState] = useState({ loading: true, error: '', service: null });
    const [message, setMessage] = useState('');
    const [sending, setSending] = useState(false);
    const [sendError, setSendError] = useState('');
    const [reload, setReload] = useState(0);

    useEffect(() => {
        let cancelled = false;
        apiRequest(`/api/services/${encodeURIComponent(id)}`).then(({ ok, data }) => {
            if (!cancelled) setState({ loading: false, error: ok ? '' : data.error, service: ok ? data.service : null });
        });
        return () => { cancelled = true; };
    }, [id, reload]);

    const send = async (e) => {
        e.preventDefault();
        setSending(true);
        setSendError('');
        const { ok, data } = await apiRequest(`/api/services/${id}/contact`, { method: 'POST', body: { message } });
        setSending(false);
        if (!ok) { setSendError(data.error); return; }
        navigate(`/chatpage?chatId=${data.chat_id}`);
    };

    if (state.loading) return <ServicesLayout><p className="si-muted si-center">{t('Loading…')}</p></ServicesLayout>;
    if (state.error) {
        return (
            <ServicesLayout narrow>
                <div className="si-card si-empty">
                    <h2>{state.error}</h2>
                    <Link to="/services" className="si-btn">{t('All services')}</Link>
                </div>
            </ServicesLayout>
        );
    }

    const s = state.service;
    const p = s.provider;
    const where = [s.city, s.online && t('Online')].filter(Boolean).join(' · ');
    const name = providerName(p, t);
    // "Message Ana" for people, the whole name for Sidro and businesses with a display name
    const shortName = p?.kind === 'sidro' || (p?.name && p.name !== p.fullname) ? name : name.split(' ')[0];
    const hasPage = Boolean(p?.id);

    return (
        <ServicesLayout>
            <div className="si-guide">
                <article className="si-article">
                    <Link to="/services" className="si-back">{t('All services')}</Link>
                    <div className="sv-detail-top">
                        <p className="si-eyebrow"><ServiceIcon category={s.category} className="si-eyebrow-icon" />{t(SERVICE_CATEGORIES[s.category] || 'Other')}</p>
                        <KindTag kind={p?.kind} />
                    </div>
                    <h1>{s.title}</h1>
                    {s.badge === 'court_interpreter' && (
                        <p className="si-service-verified">
                            <InterpreterBadge />
                            <span>{t('We checked this person in the Ministry of Justice register of court interpreters. Their translations are valid for the residence permit and other official procedures.')} <a href={REGISTER_URL} target="_blank" rel="noopener noreferrer" className="si-link">{t('The register')}</a></span>
                        </p>
                    )}

                    <dl className="si-service-facts">
                        <div><dt>{t('Price')}</dt><dd>{servicePrice(s, t)}</dd></div>
                        <div><dt>{t('Languages')}</dt><dd>{s.languages.map(l => t(LANGUAGES[l] || l)).join(' · ')}</dd></div>
                        {where && <div><dt>{t('Where')}</dt><dd>{where}</dd></div>}
                    </dl>

                    <section>
                        <h2>{t('About this service')}</h2>
                        <p className="si-service-desc">{s.description}</p>
                        {guest && <p className="si-muted">{t('Sign up to read the whole description and see who offers it.')}</p>}
                    </section>

                    <section className="si-note">
                        {t('Sidro doesn’t take part in payments. Agree on the price, date and what’s included in messages before any work starts, and pay only for work you’ve received or seen.')}
                    </section>
                </article>

                <aside className="si-guide-side">
                    {s.own ? <OwnerBox s={s} onChanged={() => setReload(r => r + 1)} /> : guest ? (
                        <div className="si-card si-box">
                            <strong>{t('Interested?')}</strong>
                            <p>{t('Create a free account to see who offers this and message them.')}</p>
                            <Link to="/register" className="si-btn si-btn--small si-btn--attention" onClick={() => rememberReturn(`/services/${s.id}`)}>{t('Sign up')}</Link>
                            <Link to="/login" className="si-link" onClick={() => rememberReturn(`/services/${s.id}`)}>{t('Log in')}</Link>
                        </div>
                    ) : (
                        <form className="si-card si-box" onSubmit={send}>
                            <strong>{t('Message {name}', { name: shortName })}</strong>
                            <label className="si-field si-service-msg">
                                <span className="si-visually-hidden">{t('Message to {name}', { name: shortName })}</span>
                                <textarea rows={5} maxLength={1000} value={message} onChange={e => setMessage(e.target.value)} placeholder={t('Say what you need and by when.')} />
                            </label>
                            {sendError && <p className="si-error" role="alert">{sendError}</p>}
                            <button type="submit" className="si-btn si-btn--small" disabled={sending}>{message.trim() ? t('Send message') : t('Open chat with {name}', { name: shortName })}</button>
                        </form>
                    )}

                    {p && (
                        <div className="si-card si-box sv-provider-box">
                            <ProviderLine provider={p} size={48} />
                            {p.headline && <p className="si-muted">{p.headline}</p>}
                            {hasPage && (
                                <div className="sv-provider-links">
                                    <Link to={`/services/providers/${p.id}`} className="si-link">{t('Provider page')}</Link>
                                    {p.kind !== 'sidro' && <Link to={`/users/${p.id}`} className="si-link">{t('View profile and reviews')}</Link>}
                                </div>
                            )}
                        </div>
                    )}
                    {!guest && !s.own && hasPage && p.kind !== 'sidro' && <ReportForm key={s.id} kind="service" ownerId={p.id} postId={s.id} />}
                </aside>
            </div>
        </ServicesLayout>
    );
};

export default ServicePage;
