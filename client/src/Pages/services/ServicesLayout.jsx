import React from 'react';
import AppNav from '../../components/AppNav.jsx';
import '../SettleInPage.css';
import './Services.css';

// Top bar + the page, for every Services page. Services is its own platform,
// so no Settle In tab row. Builds on the Settle In styles (si-btn, si-card …).
const ServicesLayout = ({ children, narrow = false }) => (
    <div className="si-shell sv-shell">
        <AppNav />
        <main className="si-page sv-page">
            {narrow ? <div className="si-narrow">{children}</div> : children}
        </main>
    </div>
);

export default ServicesLayout;
