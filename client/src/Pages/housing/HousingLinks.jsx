import React from 'react';
import { NavLink } from 'react-router-dom';
import { useCurrentUser, isMember } from '../../lib/useCurrentUser';
import { useT } from '../../lib/i18n';

// "My listings · Liked listings" at the top right of the housing pages.
// The one you're on is shown in blue. Members renting out places don't like places, so they only get My listings.
const HousingLinks = () => {
    const { user } = useCurrentUser();
    const t = useT();
    const landlord = isMember(user);

    return (
        <nav className="hs-quicklinks" aria-label={t('Your housing')}>
            <NavLink to="/housing/mine">{t('My listings')}</NavLink>
            {!landlord && <NavLink to="/housing/saved">{t('Liked listings')}</NavLink>}
        </nav>
    );
};

export default HousingLinks;
