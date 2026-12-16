import React, { useState } from 'react';
import AdminLayout from './AdminLayout.jsx';
import { BlockDecision, PersonLine, PostDecision, PostSummary, Tag } from './AdminBits.jsx';
import { REPORT_STATUS, decide, useAdminData, when } from './adminShared';
import { useT } from '../../lib/i18n';

const VISIBLE = ['live', 'paused', 'done', 'archived'];

function ReportRow({ report, onDone }) {
    const t = useT();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const { post } = report;

    const close = async (status) => {
        setBusy(true);
        const problem = await decide(`/api/admin/reports/${report.id}/close`, { status });
        setBusy(false);
        if (problem) setError(problem);
        else onDone(status === 'handled' ? t('Report marked as handled.') : t('Report dismissed.'));
    };

    return (
        <li className="si-card ad-row">
            <div className="ad-main">
                <span className="ad-kind">{when(report.created_at, t)}</span>
                <p className="ad-said">{t(report.description) || t('No reason given')}</p>
                <div className="ad-pair">
                    <div><span className="ad-label">{t('Reported person')}</span><PersonLine person={report.reported} /></div>
                    <div><span className="ad-label">{t('Reported by')}</span><PersonLine person={report.reporter} /></div>
                </div>
                {post
                    ? <div className="ad-quoted"><PostSummary post={post} /></div>
                    : <span className="si-muted">{t('No post is attached, or it was deleted.')}</span>}
            </div>
            <div className="ad-side">
                {report.status === 'open' ? (
                    <>
                        {post && VISIBLE.includes(post.status) && <PostDecision post={post} onDone={onDone} />}
                        <BlockDecision person={report.reported} onDone={onDone} />
                        <div className="ad-buttons ad-close">
                            <button type="button" className="si-btn si-btn--small" disabled={busy} onClick={() => close('handled')}>{t('Mark as handled')}</button>
                            <button type="button" className="si-linkbtn" disabled={busy} onClick={() => close('dismissed')}>{t('Dismiss')}</button>
                        </div>
                        {error && <p className="si-error" role="alert">{error}</p>}
                    </>
                ) : (
                    <>
                        <div><Tag of={report.status} labels={REPORT_STATUS} /></div>
                        <span className="si-muted">{[report.handled_by, when(report.handled_at, t)].filter(Boolean).join(' · ')}</span>
                    </>
                )}
            </div>
        </li>
    );
}

// Reports (/admin/reports). Removing a post or blocking someone leaves the report
// open, so both can be done before it's marked as handled.
const ReportsPage = () => {
    const t = useT();
    const [closed, setClosed] = useState(false);
    const { data, error, loading, reload } = useAdminData(closed ? '/api/admin/reports?closed=1' : '/api/admin/reports');
    const [flash, setFlash] = useState('');

    return (
        <AdminLayout title={t('Reports')} intro={t('What people told us about others. Private chats are never shown here.')} flash={flash} error={error}>
            <label className="si-check">
                <input type="checkbox" checked={closed} onChange={e => { setClosed(e.target.checked); setFlash(''); }} />
                {t('Show closed reports')}
            </label>
            {loading && <p className="si-muted">{t('Loading…')}</p>}
            {!loading && data?.reports.length === 0 && <div className="si-card si-empty"><h2>{closed ? t('No closed reports yet') : t('No open reports')}</h2></div>}
            {!loading && (
                <ul className="ad-list">
                    {data?.reports.map(r => <ReportRow key={r.id} report={r} onDone={(m) => { setFlash(m); reload(); }} />)}
                </ul>
            )}
        </AdminLayout>
    );
};

export default ReportsPage;
