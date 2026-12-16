import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import AdminLayout from './AdminLayout.jsx';
import { BlockDecision, PersonLine, PostDecision, ProviderFacts, Tag, UseDecision } from './AdminBits.jsx';
import { POST_STATUS, POST_TYPES, REPORT_STATUS, USES, USE_STATUS, postPath, useAdminData, when } from './adminShared';
import { useT } from '../../lib/i18n';

// One person (/admin/people/:id): their account, posts and the reports about them
const PersonPage = () => {
    const t = useT();
    const { id } = useParams();
    const { data, error, loading, reload } = useAdminData(`/api/admin/people/${encodeURIComponent(id)}`);
    const [flash, setFlash] = useState('');
    const done = (message) => { setFlash(message); reload(); window.scrollTo({ top: 0 }); };

    if (loading || !data) {
        return (
            <AdminLayout error={loading ? '' : error}>
                {loading ? <p className="si-muted">{t('Loading…')}</p> : <Link to="/admin/people" className="si-link">{t('People')}</Link>}
            </AdminLayout>
        );
    }
    const { person, posts, reports } = data;

    return (
        <AdminLayout title={person.fullname} flash={flash} error={error}>
            <section className="si-card ad-row">
                <div className="ad-main">
                    <PersonLine person={person} />
                    {person.phone && <span>{person.phone}</span>}
                    <span className="si-muted">{t('Joined: {when}', { when: when(person.created_at, t) })}</span>
                    {person.blocked && <p className="si-note">{t('Reason: {reason}', { reason: person.blocked_reason || '–' })}</p>}
                    <Link to={`/users/${person.id}`} className="si-link">{t('Public profile')}</Link>
                </div>
                <div className="ad-side"><BlockDecision key={String(person.blocked)} person={person} onDone={done} /></div>
            </section>

            {person.uses.length > 0 && (
                <section>
                    <h2>{t('What they use the site for')}</h2>
                    <ul className="ad-list">
                        {person.uses.map(u => (
                            <li key={u.use} className="si-card ad-row">
                                <div className="ad-main">
                                    <div className="ad-title">{t(USES[u.use])} <Tag of={u.status} labels={USE_STATUS} /></div>
                                    {u.reject_reason && <span className="si-muted">{t('Reason: {reason}', { reason: u.reject_reason })}</span>}
                                    {u.use === 'services' && <ProviderFacts profile={person.profile} />}
                                </div>
                                <div className="ad-side"><UseDecision key={u.status} person={person} use={u.use} status={u.status} onDone={done} /></div>
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            <section>
                <h2>{t('Posts')}</h2>
                {posts.length === 0 && <p className="si-muted">{t('No posts.')}</p>}
                <ul className="ad-list">
                    {posts.map(p => (
                        <li key={p.id} className="si-card ad-row">
                            <div className="ad-main">
                                <span className="ad-kind">{t(POST_TYPES[p.type])}</span>
                                <div className="ad-title"><Link to={postPath(p)}>{p.title}</Link> <Tag of={p.status} labels={POST_STATUS} /></div>
                                {p.admin_note && <span className="si-muted">{t('Reason: {reason}', { reason: p.admin_note })}</span>}
                                <span className="si-muted">{[p.city, when(p.created_at, t)].filter(Boolean).join(' · ')}</span>
                            </div>
                            <div className="ad-side"><PostDecision key={p.status} post={p} needs={p.needs_badge ? ['badge'] : []} onDone={done} /></div>
                        </li>
                    ))}
                </ul>
            </section>

            <section>
                <h2>{t('Reports about them')}</h2>
                {reports.length === 0 && <p className="si-muted">{t('No reports.')}</p>}
                <ul className="ad-list">
                    {reports.map(r => (
                        <li key={r.id} className="si-card ad-main">
                            <p className="ad-said">{t(r.description) || t('No reason given')}</p>
                            <span className="si-muted">{r.reporter} · {when(r.created_at, t)} <Tag of={r.status} labels={REPORT_STATUS} /></span>
                        </li>
                    ))}
                </ul>
            </section>
        </AdminLayout>
    );
};

export default PersonPage;
