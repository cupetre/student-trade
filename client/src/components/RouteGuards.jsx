import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { isLoggedIn } from '../lib/auth';
import { useCurrentUser, isMember, hostsPlaces, homeFor } from '../lib/useCurrentUser';

// Where students start after logging in. Members start at homeFor(user).
export const STUDENT_HOME = '/marketplace';

// Pages that need an account. Logged-out visitors are sent to the login page.
export function RequireAuth({ children }) {
    const location = useLocation();
    if (!isLoggedIn()) {
        return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
    }
    return children;
}

// Student areas (marketplace, Settle In, saved places, stays). Member accounts
// (everyone who isn't a student) go to their own start page instead.
export function StudentOnly({ children }) {
    const { user, loading } = useCurrentUser();
    if (loading) return null;
    if (isMember(user)) return <Navigate to={homeFor(user)} replace />;
    return children;
}

// Housing for members: only those who turned on "rent out places"
export function HostsOrStudents({ children }) {
    const { user, loading } = useCurrentUser();
    if (loading) return null;
    if (isMember(user) && !hostsPlaces(user)) return <Navigate to={homeFor(user)} replace />;
    return children;
}

// The admin page. The server checks every request again (requireAdmin).
export function AdminOnly({ children }) {
    const { user, loading } = useCurrentUser();
    if (loading) return null;
    if (user?.role !== 'admin') return <Navigate to={homeFor(user)} replace />;
    return children;
}

// Login and register. Someone who is already logged in goes straight to the app.
export function PublicOnly({ children }) {
    if (isLoggedIn()) {
        return <Navigate to="/" replace />;
    }
    return children;
}

// "/" is the landing page for visitors. Logged-in users go to their start page.
export function HomeSwitch({ landing }) {
    const { user, loading } = useCurrentUser();
    if (!isLoggedIn()) return landing;
    if (loading) return null;
    return <Navigate to={homeFor(user)} replace />;
}

// Services used to live under Settle In: /settle-in/services/12/edit → /services/12/edit
export function SettleServicesRedirect() {
    const { pathname, search } = useLocation();
    return <Navigate to={pathname.replace(/^\/settle-in/, '') + search} replace />;
}
