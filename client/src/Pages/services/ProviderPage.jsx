import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ServicesLayout from './ServicesLayout.jsx';
import { KindTag, ServiceCard } from './ServiceBits.jsx';
import { PROVIDER_TYPE_TAGS, providerName } from './serviceOptions';
import Avatar from '../../components/Avatar.jsx';
import { apiRequest } from '../../lib/api';
import { isLoggedIn } from '../../lib/auth';
import { rememberReturn } from '../../lib/returnTo';
import { resolveMediaUrl } from '../../lib/media';
import { LANGUAGES } from '../../lib/profileOptions';
import { useT } from '../../lib/i18n';

// "example.si" from "https://www.example.si/"
const shortUrl = (url) => url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');

// A provider's page (/services/providers/:id): who they are, their live
// services and a message box. Guests can open professionals' and Sidro's pages.
const ProviderPage = () => {
    const { id } = useParams();
    const t = useT();
    const navigate = useNavigate();
    const guest = !isLoggedIn();
    const [state, setState] = useState({ loading: true, error: '', provider: null });
    const [message, setMessage] = useState('');
    const [sending, setSending] = useState(false);
    const [sendError, setSendError] = useState('');

    useEffect(() => {
        let cancelled = false;
        setState({ loading: true, error: '', provider: null });
        apiRequest(`/api/services/providers/${encodeURIComponent(id)}`).then(({ ok, data }) => {
            if (!cancelled) setState({ loading: false, error: ok ? '' : data.error, provider: ok ? data.provider : null });
        });
        return () => { cancelled = true; };
    }, [id]);

    const send = async (e) => {
        e.preventDefault();
        setSending(true);
        setSendError('');
        const { ok, data } = await apiRequest(`/api/services/providers/${id}/contact`, { method: 'POST', body: { message } });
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

    const p = state.provider;
    const name = providerName(p, t);
    const sidro = p.kind === 'sidro';
    const facts = [
        p.kind === 'professional' && t(PROVIDER_TYPE_TAGS[p.provider_type] || 'Individual'),
        p.city,
        p.languages.length > 0 && p.languages.map(l => t(LANGUAGES[l] || l)).join(' · '),
    ].filter(Boolean);

    return (
        <ServicesLayout>
            <Link to="/services" className="si-back">{t('All services')}</Link>
            <div className="si-guide">
                <div className="sv-provider">
                    <header className="si-card sv-provider-head">
                        {sidro
                            ? <span className="sv-sidro-mark sv-sidro-mark--big" aria-hidden="true">{name.charAt(0)}</span>
                            : <Avatar src={resolveMediaUrl(p.profile_picture)} name={name} size={88} />}
                        <div className="sv-provider-who">
                            <KindTag kind={p.kind} />
                            <h1>{name}</h1>
                            {p.headline && <p className="sv-provider-headline">{p.headline}</p>}
                            {facts.length > 0 && <p className="si-muted">{facts.join(' · ')}</p>}
                            {p.website && <a href={p.website} target="_blank" rel="noopener noreferrer nofollow" className="si-link">{shortUrl(p.website)}</a>}
                        </div>
                    </header>

                    {p.about && (
                        <section className="si-card">
                            <h2>{t('About this provider')}</h2>
                            <p className="si-service-desc sv-provider-about">{p.about}</p>
                        </section>
                    )}

                    <section>
                        <h2 className="sv-section-title">{t('Services')}</h2>
                        {p.services.length === 0
                            ? <p className="si-muted">{p.own ? t('Nothing is live yet. Services show here once they’re approved.') : t('Nothing on offer right now.')}</p>
                            : (
                                <ul className="sv-grid">
                                    {p.services.map(s => <li key={s.id}><ServiceCard s={s} showProvider={false} /></li>)}
                                </ul>
                            )}
                    </section>
                </div>

                <aside className="si-guide-side">
                    {p.own ? (
                        <div className="si-card si-box">
                            <strong>{t('This is your provider page')}</strong>
                            <p>{t('This is how students see you.')}</p>
                            <Link to="/services/profile" className="si-btn si-btn--small">{t('Edit provider profile')}</Link>
                            <Link to="/services/mine" className="si-link">{t('My services')}</Link>
                        </div>
                    ) : guest ? (
                        <div className="si-card si-box">
                            <strong>{t('Interested?')}</strong>
                            <p>{t('Create a free account to message {name}.', { name })}</p>
                            <Link to="/register" className="si-btn si-btn--small si-btn--attention" onClick={() => rememberReturn(`/services/providers/${p.id}`)}>{t('Sign up')}</Link>
                            <Link to="/login" className="si-link" onClick={() => rememberReturn(`/services/providers/${p.id}`)}>{t('Log in')}</Link>
                        </div>
                    ) : (
                        <form className="si-card si-box" onSubmit={send}>
                            <strong>{t('Message {name}', { name })}</strong>
                            <label className="si-field si-service-msg">
                                <span className="si-visually-hidden">{t('Message to {name}', { name })}</span>
                                <textarea rows={5} maxLength={1000} value={message} onChange={e => setMessage(e.target.value)} placeholder={t('Say what you need and by when.')} />
                            </label>
                            {sendError && <p className="si-error" role="alert">{sendError}</p>}
                            <button type="submit" className="si-btn si-btn--small" disabled={sending}>{message.trim() ? t('Send message') : t('Open chat with {name}', { name })}</button>
                        </form>
                    )}
                    {!sidro && !guest && !p.own && <Link to={`/users/${p.id}`} className="si-link">{t('View profile and reviews')}</Link>}
                    <p className="si-note">{t('Sidro doesn’t take part in payments. Agree on the price, date and what’s included in messages before any work starts, and pay only for work you’ve received or seen.')}</p>
                </aside>
            </div>
        </ServicesLayout>
    );
};

export default ProviderPage;
