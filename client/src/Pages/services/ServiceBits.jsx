import React from 'react';
import { Link } from 'react-router-dom';
import Avatar from '../../components/Avatar.jsx';
import ServiceIcon from './ServiceIcon.jsx';
import { SERVICE_CATEGORIES, KIND_TAGS, kindLabel, servicePrice, providerName } from './serviceOptions';
import { resolveMediaUrl } from '../../lib/media';
import { LANGUAGES } from '../../lib/profileOptions';
import { useT } from '../../lib/i18n';
import './Services.css';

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

// Who stands behind a service: Sidro, a student or a professional
export function KindTag({ kind }) {
    const t = useT();
    if (!kind) return null;
    return <span className={`sv-kind sv-kind--${kind}`}>{kindLabel(KIND_TAGS, kind, t)}</span>;
}

// A provider's picture and name (or just "A student" for guests)
export function ProviderLine({ provider, size = 28 }) {
    const t = useT();
    if (!provider) return null;
    const name = providerName(provider, t);
    return (
        <span className="sv-provider-line">
            {provider.kind === 'sidro'
                ? <span className="sv-sidro-mark" aria-hidden="true">{name.charAt(0)}</span>
                : <Avatar src={resolveMediaUrl(provider.profile_picture)} name={name} size={size} />}
            <span className="sv-provider-name">{name}</span>
        </span>
    );
}

// One service in a grid
export function ServiceCard({ s, showProvider = true }) {
    const t = useT();
    const where = [s.city, s.online && t('Online')].filter(Boolean).join(' · ');
    return (
        <Link to={`/services/${s.id}`} className={`sv-card sv-card--${s.provider?.kind || 'student'}`}>
            <span className="sv-card-top">
                <span className="sv-card-cat"><ServiceIcon category={s.category} />{t(SERVICE_CATEGORIES[s.category] || 'Other')}</span>
                <KindTag kind={s.provider?.kind} />
            </span>
            <strong className="sv-card-title">{s.title}</strong>
            {s.badge === 'court_interpreter' && <span><InterpreterBadge /></span>}
            {s.summary && <span className="sv-card-summary">{s.summary}</span>}
            <span className="sv-card-langs">{s.languages.map(l => t(LANGUAGES[l] || l)).join(' · ')}</span>
            <span className="sv-card-bottom">
                <span className="sv-card-price">{servicePrice(s, t)}</span>
                {where && <span className="si-muted">{where}</span>}
            </span>
            {showProvider && s.provider && <ProviderLine provider={s.provider} />}
        </Link>
    );
}
