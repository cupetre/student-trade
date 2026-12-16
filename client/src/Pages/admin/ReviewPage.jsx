import React, { useState } from 'react';
import AdminLayout from './AdminLayout.jsx';
import { PersonLine, PostDecision, PostSummary, ProviderFacts, UseDecision } from './AdminBits.jsx';
import { useAdminData, when } from './adminShared';
import { useT } from '../../lib/i18n';

// A member asking to rent out places or offer services
function UseRow({ item, onDone }) {
    const t = useT();
    const { person, use, profile } = item;
    return (
        <li className="si-card ad-row">
            <div className="ad-main">
                <span className="ad-kind">{t('Person')}</span>
                <span className="ad-title">{use === 'housing' ? t('Wants to rent out places') : t('Wants to offer services')}</span>
                <PersonLine person={person} />
                {person.phone && <span>{person.phone}</span>}
                {use === 'services' && <ProviderFacts profile={profile} />}
                <span className="si-muted">{t('Asked: {when}', { when: when(item.created_at, t) })}</span>
            </div>
            <div className="ad-side"><UseDecision person={person} use={use} status="waiting" onDone={onDone} /></div>
        </li>
    );
}

// To review (/admin): everything waiting for a decision, oldest first
const ReviewPage = () => {
    const t = useT();
    const { data, error, reload } = useAdminData('/api/admin/review');
    const [flash, setFlash] = useState('');
    // Approving a person can unlock their posts below, so the list is asked again
    const done = (message) => { setFlash(message); reload(); };

    return (
        <AdminLayout title={t('To review')} intro={t('New places, services and members, oldest first. Marketplace items go live by themselves.')} flash={flash} error={error}>
            {!data && !error && <p className="si-muted">{t('Loading…')}</p>}
            {data?.items.length === 0 && <div className="si-card si-empty"><h2>{t('Nothing is waiting')}</h2></div>}
            <ul className="ad-list">
                {data?.items.map(item => (item.kind === 'use'
                    ? <UseRow key={`use-${item.person.id}-${item.use}`} item={item} onDone={done} />
                    : (
                        <li key={`post-${item.post.id}`} className="si-card ad-row">
                            <div className="ad-main">
                                <PostSummary post={item.post} />
                                <PersonLine person={item.post.owner} />
                            </div>
                            <div className="ad-side"><PostDecision post={item.post} needs={item.post.needs} onDone={done} /></div>
                        </li>
                    )))}
            </ul>
        </AdminLayout>
    );
};

export default ReviewPage;
