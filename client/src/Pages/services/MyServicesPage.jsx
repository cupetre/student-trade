import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import ServicesLayout from './ServicesLayout.jsx';
import ServiceIcon from './ServiceIcon.jsx';
import { InterpreterBadge } from './ServiceBits.jsx';
import { SERVICE_CATEGORIES, SERVICE_STATUS, PROVIDER_STATUS, servicePrice } from './serviceOptions';
import { apiRequest } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { useCurrentUser } from '../../lib/useCurrentUser';

// Where a member stands as a provider, on top of My services. Students and
// Sidro need no approval, so they don't see it.
function ProviderStatus({ status }) {
    const t = useT();
    const { user } = useCurrentUser();
    const say = {
        pending: t('Your provider profile is waiting for approval. Fill it in if you haven’t yet: your services show to students once it’s approved.'),
        approved: t('Your provider profile is approved. New services are still checked one by one.'),
        rejected: t('Your provider profile wasn’t approved. Update it and it will be checked again.'),
    };
    if (!status) {
        return (
            <div className="si-card sv-status-card">
                <div>
                    <strong>{t('Fill in your provider profile')}</strong>
                    <p>{t('Tell students who you are first. We check every new provider once.')}</p>
                </div>
                <Link to="/services/profile" className="si-btn si-btn--small">{t('Provider profile')}</Link>
            </div>
        );
    }
    return (
        <div className={`si-card sv-status-card sv-status-card--${status}`}>
            <div>
                <span className={`sv-pstatus sv-pstatus--${status}`}>{t(PROVIDER_STATUS[status])}</span>
                <p>{say[status]}</p>
                {status === 'rejected' && user?.provider_reason && <p>{t('Reason: {reason}', { reason: user.provider_reason })}</p>}
            </div>
            <Link to="/services/profile" className={status === 'rejected' ? 'si-btn si-btn--small' : 'si-link'}>
                {status === 'rejected' ? t('Update your profile') : t('Provider profile')}
            </Link>
        </div>
    );
}

// My services (/services/mine)
const MyServicesPage = () => {
    const t = useT();
    const location = useLocation();
    const [state, setState] = useState({ loading: true, error: '', services: [], providerStatus: null, needsApproval: false });

    useEffect(() => {
        apiRequest('/api/services/mine').then(({ ok, data }) => {
            setState(ok
                ? { loading: false, error: '', services: data.services, providerStatus: data.provider_status, needsApproval: data.needs_approval }
                : { loading: false, error: data.error, services: [], providerStatus: null, needsApproval: false });
        });
    }, []);

    const canOffer = !state.needsApproval || (state.providerStatus && state.providerStatus !== 'rejected');

    return (
        <ServicesLayout narrow>
            <div className="si-my-services">
                <Link to="/services" className="si-back">{t('All services')}</Link>
                <div className="si-services-head">
                    <h1>{t('My services')}</h1>
                    {canOffer && <Link to="/services/new" className="si-btn">{t('Offer a service')}</Link>}
                </div>
                {location.state?.flash && <p className="si-flash" role="status">{location.state.flash}</p>}
                {state.loading && <p className="si-muted">{t('Loading…')}</p>}
                {state.error && <p className="si-error" role="alert">{state.error}</p>}
                {!state.loading && state.needsApproval && <ProviderStatus status={state.providerStatus} />}

                {!state.loading && !state.error && state.services.length === 0 && canOffer && (
                    <div className="si-card si-empty">
                        <h2>{t('You haven’t offered anything yet')}</h2>
                        <p>{t('Translations, tutoring, help with paperwork: other students are looking for it.')}</p>
                        <Link to="/services/new" className="si-btn">{t('Offer a service')}</Link>
                    </div>
                )}
                <ul className="si-my-list">
                    {state.services.map(s => (
                        <li key={s.id} className="si-card">
                            <div>
                                <span className="sv-card-cat"><ServiceIcon category={s.category} />{t(SERVICE_CATEGORIES[s.category] || 'Other')}</span>
                                <Link to={`/services/${s.id}`} className="si-step-title">{s.title}</Link>
                                <span className="si-muted">{servicePrice(s, t)}{s.city ? ` · ${s.city}` : ''}{s.online ? ` · ${t('Online')}` : ''}</span>
                                {s.admin_note && <span className="si-error">{t('Reason: {reason}', { reason: s.admin_note })}</span>}
                            </div>
                            <div className="si-my-side">
                                {s.badge === 'court_interpreter' && <InterpreterBadge />}
                                <span className={`si-status si-status--${s.status}`}>{t(SERVICE_STATUS[s.status])}</span>
                                {s.status !== 'removed' && <Link to={`/services/${s.id}/edit`} className="si-link">{t('Edit')}</Link>}
                            </div>
                        </li>
                    ))}
                </ul>
            </div>
        </ServicesLayout>
    );
};

export default MyServicesPage;
