import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import AdminLayout from './AdminLayout.jsx';
import { Pager, PersonLine, Tag } from './AdminBits.jsx';
import { USES, USE_STATUS, useAdminData } from './adminShared';
import { useT } from '../../lib/i18n';

// People (/admin/people?q=&blocked=1&page=). The search lives in the address, so
// coming back from someone's page shows the same list.
const PeoplePage = () => {
    const t = useT();
    const [params, setParams] = useSearchParams();
    const [text, setText] = useState(params.get('q') || '');
    const { data, error } = useAdminData(`/api/admin/people?${params}`);

    // Every change but the pager's starts again at page 1
    const change = (next) => {
        const all = { q: params.get('q'), blocked: params.get('blocked'), ...next };
        setParams(Object.entries(all).filter(([, v]) => v), { replace: true });
    };

    return (
        <AdminLayout title={t('People')} error={error}>
            <form className="ad-search" role="search" onSubmit={e => { e.preventDefault(); change({ q: text.trim() }); }}>
                <label className="si-field">
                    <span>{t('Name or email')}</span>
                    <input type="search" maxLength={100} value={text} onChange={e => setText(e.target.value)} />
                </label>
                <button type="submit" className="si-btn">{t('Search')}</button>
                <label className="si-check">
                    <input type="checkbox" checked={params.get('blocked') === '1'} onChange={e => change({ blocked: e.target.checked ? '1' : '' })} />
                    {t('Only blocked')}
                </label>
            </form>
            {!data && !error && <p className="si-muted">{t('Loading…')}</p>}
            {data && <p className="si-muted">{data.total === 1 ? t('1 person') : t('{n} people', { n: data.total })}</p>}
            {data?.people.length > 0 && (
                <ul className="ad-people">
                    {data.people.map(p => (
                        <li key={p.id}>
                            <PersonLine person={p} />
                            <span className="ad-uses">
                                {p.uses.map(u => <span key={u.use}>{t(USES[u.use])} <Tag of={u.status} labels={USE_STATUS} /></span>)}
                            </span>
                            <span>{p.posts === 1 ? t('1 post') : t('{n} posts', { n: p.posts })}</span>
                            <span className={p.reports ? 'ad-bad' : 'si-muted'}>{p.reports === 1 ? t('1 report') : t('{n} reports', { n: p.reports })}</span>
                        </li>
                    ))}
                </ul>
            )}
            {data && <Pager page={data.page} pages={data.pages} onPage={(page) => { change({ page: String(page) }); window.scrollTo({ top: 0 }); }} />}
        </AdminLayout>
    );
};

export default PeoplePage;
