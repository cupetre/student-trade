import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import AdminLayout from './AdminLayout.jsx';
import { Pager } from './AdminBits.jsx';
import { POST_TYPES, useAdminData, when } from './adminShared';
import { useT } from '../../lib/i18n';

// Every action the server writes (server/lib/adminRules.js and models/adminModels.js)
const ACTIONS = {
    approve_post: 'Post approved',
    reject_post: 'Post rejected',
    remove_post: 'Post removed',
    approve_housing: 'Approved to rent out places',
    reject_housing: 'Not approved to rent out places',
    approve_services: 'Approved to offer services',
    reject_services: 'Not approved to offer services',
    block_user: 'Person blocked',
    unblock_user: 'Person unblocked',
    handle_report: 'Report handled',
    dismiss_report: 'Report dismissed',
};

// History (/admin/history): every decision, newest first. Read only.
const HistoryPage = () => {
    const t = useT();
    const [page, setPage] = useState(1);
    const { data, error } = useAdminData(`/api/admin/history?page=${page}`);

    return (
        <AdminLayout title={t('History')} intro={t('Every decision, newest first. Nothing here can be changed or deleted.')} error={error}>
            {!data && !error && <p className="si-muted">{t('Loading…')}</p>}
            {data?.actions.length === 0 && <div className="si-card si-empty"><h2>{t('No decisions yet')}</h2></div>}
            {data?.actions.length > 0 && (
                <ul className="ad-history">
                    {data.actions.map(a => (
                        <li key={a.id}>
                            <span className="si-muted">{when(a.created_at, t)}</span>
                            <div>
                                <strong>{t(ACTIONS[a.action] || a.action)}</strong>{' · '}
                                {a.user_id ? <Link to={`/admin/people/${a.user_id}`} className="si-link">{a.label}</Link> : a.label}
                                {a.post_type && <span className="si-muted"> · {t(POST_TYPES[a.post_type])}</span>}
                                {a.note && <p>{a.note}</p>}
                            </div>
                            <span className="si-muted">{a.admin || t('Deleted account')}</span>
                        </li>
                    ))}
                </ul>
            )}
            {data && <Pager page={data.page} pages={data.pages} onPage={(n) => { setPage(n); window.scrollTo({ top: 0 }); }} />}
        </AdminLayout>
    );
};

export default HistoryPage;
