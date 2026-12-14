import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import SettleLayout from './SettleLayout.jsx';
import { InterpreterBadge } from './ServicesPage.jsx';
import { SERVICE_CATEGORIES, SERVICE_STATUS, servicePrice } from './serviceOptions';
import { apiRequest } from '../../lib/api';
import { useT } from '../../lib/i18n';

// Settle In → My services (/settle-in/services/mine)
const MyServicesPage = () => {
    const t = useT();
    const location = useLocation();
    const [state, setState] = useState({ loading: true, error: '', services: [] });

    useEffect(() => {
        apiRequest('/api/services/mine').then(({ ok, data }) => {
            setState({ loading: false, error: ok ? '' : data.error, services: ok ? data.services : [] });
        });
    }, []);

    return (
        <SettleLayout>
            <div className="si-narrow si-my-services">
                <Link to="/services" className="si-back">{t('All services')}</Link>
                <div className="si-services-head">
                    <h1>{t('My services')}</h1>
                    <Link to="/services/new" className="si-btn">{t('Offer a service')}</Link>
                </div>
                {location.state?.flash && <p className="si-flash" role="status">{location.state.flash}</p>}
                {state.loading && <p className="si-muted">{t('Loading…')}</p>}
                {state.error && <p className="si-error" role="alert">{state.error}</p>}
                {!state.loading && !state.error && state.services.length === 0 && (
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
                                <span className="si-guide-card-meta">{t(SERVICE_CATEGORIES[s.category] || 'Other')}</span>
                                <Link to={`/services/${s.id}`} className="si-step-title">{s.title}</Link>
                                <span className="si-muted">{servicePrice(s, t)}{s.city ? ` · ${s.city}` : ''}{s.online ? ` · ${t('Online')}` : ''}</span>
                            </div>
                            <div className="si-my-side">
                                {s.badge === 'court_interpreter' && <InterpreterBadge />}
                                <span className={`si-status si-status--${s.status}`}>{t(SERVICE_STATUS[s.status])}</span>
                                <Link to={`/services/${s.id}/edit`} className="si-link">{t('Edit')}</Link>
                            </div>
                        </li>
                    ))}
                </ul>
            </div>
        </SettleLayout>
    );
};

export default MyServicesPage;
