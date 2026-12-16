import React from 'react';
import { NavLink } from 'react-router-dom';
import AppNav from '../../components/AppNav.jsx';
import { useAdminCounts } from '../../lib/adminCounts';
import { useT } from '../../lib/i18n';
import '../SettleInPage.css';
import './Admin.css';

const TABS = [
    { to: '/admin', end: true, label: 'To review', count: 'review' },
    { to: '/admin/reports', label: 'Reports', count: 'reports' },
    { to: '/admin/people', label: 'People' },
    { to: '/admin/content', label: 'Content' },
    { to: '/admin/history', label: 'History' },
];

// Frame of the admin page (/admin). Only admins get here (AdminOnly in
// components/RouteGuards.jsx), and the server checks again on every request.
const AdminLayout = ({ title, intro, flash, error, children }) => {
    const t = useT();
    const counts = useAdminCounts(true);
    return (
        <div className="si-shell">
            <AppNav />
            <nav className="si-tabs" aria-label={t('Admin')}>
                <div className="si-tabs-inner">
                    {TABS.map(tab => (
                        <NavLink key={tab.to} to={tab.to} end={tab.end} className={({ isActive }) => `si-tab${isActive ? ' is-active' : ''}`}>
                            {t(tab.label)}
                            {counts[tab.count] > 0 && <span className="ad-count">{counts[tab.count]}</span>}
                        </NavLink>
                    ))}
                </div>
            </nav>
            <main className="si-page">
                <div className="ad-page">
                    {title && <h1>{title}</h1>}
                    {intro && <p className="ad-intro">{intro}</p>}
                    {flash && <p className="si-flash" role="status">{flash}</p>}
                    {error && <p className="si-error" role="alert">{error}</p>}
                    {children}
                </div>
            </main>
        </div>
    );
};

export default AdminLayout;
