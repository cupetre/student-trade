import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { postJson } from '../lib/api';
import { useLanguage } from '../lib/language';
import { takeReturn } from '../lib/returnTo';
import { keepGoogleSignup } from '../lib/googleLogin';
import AuthShell from '../components/AuthShell.jsx';
import GoogleButton from '../components/GoogleButton.jsx';
import { authCopy } from './authCopy';

// Which part of the app someone was trying to open before being asked to log in
function areaFor(path) {
    if (!path) return null;
    if (path.startsWith('/housing')) return 'housing';
    if (path.startsWith('/marketplace')) return 'market';
    if (path.startsWith('/settle-in')) return 'settle';
    if (path.startsWith('/chatpage')) return 'messages';
    return 'other';
}

const Login = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const [lang] = useLanguage();
    const t = authCopy[lang];

    // Set by the confirmation page after the email link worked
    const justVerified = Boolean(location.state?.verified);
    // Set by the reset-password page after a new password was saved
    const flash = location.state?.flash || '';
    const from = location.state?.from;
    const area = areaFor(from);

    const [email, setEmail] = useState(location.state?.email || '');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');      // from the server, shown as sent
    const [missing, setMissing] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    const clearErrors = () => {
        if (error) setError('');
        if (missing) setMissing(false);
    };

    const enter = (token) => {
        localStorage.setItem('token', token);
        // Back to the page they originally tried to open (e.g. a chat link), else their home.
        // replace: the back button shouldn't bring you back to the login form
        // (or to the listing they were looking at when we asked them to sign up)
        const remembered = takeReturn();
        navigate(from || remembered || '/', { replace: true });
    };

    // Members only. Someone new goes on to the sign-up page, which asks what
    // they'll use it for: pressing the button never creates an account by itself.
    const handleGoogle = async (credential) => {
        if (submitting) return;
        clearErrors();
        setSubmitting(true);
        const { ok, data } = await postJson('/api/users/google', { credential });
        setSubmitting(false);
        if (ok && data.token) enter(data.token);
        else if (ok && data.new_account) {
            keepGoogleSignup({ credential, email: data.email, fullname: data.fullname, fromLogin: true });
            navigate('/register/landlord');
        } else setError(data.error || t.login.failed);
    };

    const handleLogin = async (e) => {
        e.preventDefault();
        if (submitting) return;

        if (!email.trim() || !password) {
            setMissing(true);
            return;
        }

        setSubmitting(true);
        setError('');
        const { ok, status, data } = await postJson('/api/users/login', {
            email: email.trim(),
            password,
        });
        setSubmitting(false);

        // Right password, but the email isn't confirmed yet
        if (status === 403 && data.code === 'EMAIL_NOT_VERIFIED') {
            navigate('/verify-pending', { state: { email: data.email || email.trim(), fromLogin: true } });
            return;
        }

        if (ok && data.token) {
            enter(data.token);
            return;
        }

        setError(data.error || t.login.failed);
        setPassword('');
    };

    const shownError = missing ? t.login.missing : error;

    return (
        <AuthShell>
            <div className="auth-header">
                <h1 className="auth-title">{t.login.title}</h1>
                <p className="auth-subtitle">{t.login.subtitle}</p>
            </div>

            {shownError && <div className="auth-alert auth-alert--error" role="alert">{shownError}</div>}
            {justVerified && !shownError && (
                <div className="auth-alert auth-alert--success" role="status">{t.login.verified}</div>
            )}
            {flash && !justVerified && !shownError && (
                <div className="auth-alert auth-alert--success" role="status">{flash}</div>
            )}
            {area && !justVerified && !flash && !shownError && (
                <div className="auth-alert auth-alert--info" role="status">{t.login.continue[area]}</div>
            )}

            <form className="auth-form" onSubmit={handleLogin} noValidate>
                <div className="auth-field">
                    <label htmlFor="email">{t.login.email}</label>
                    <input
                        id="email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        inputMode="email"
                        value={email}
                        onChange={(e) => { setEmail(e.target.value); clearErrors(); }}
                    />
                </div>

                <div className="auth-field">
                    <div className="auth-label-row">
                        <label htmlFor="password">{t.login.password}</label>
                        <Link to="/forgot-password" state={{ email: email.trim() || undefined }} className="auth-forgot">
                            {t.login.forgot}
                        </Link>
                    </div>
                    <div className="auth-password">
                        <input
                            id="password"
                            name="password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="current-password"
                            value={password}
                            onChange={(e) => { setPassword(e.target.value); clearErrors(); }}
                        />
                        <button
                            type="button"
                            className="auth-toggle"
                            onClick={() => setShowPassword(s => !s)}
                            aria-label={showPassword ? t.hidePassword : t.showPassword}
                        >
                            {showPassword ? t.hide : t.show}
                        </button>
                    </div>
                </div>

                <button type="submit" className="auth-submit" disabled={submitting}>
                    {submitting && <span className="auth-spinner" aria-hidden="true" />}
                    {submitting ? t.login.submitting : t.login.submit}
                </button>
            </form>

            <GoogleButton onCredential={handleGoogle} before={<p className="auth-or">{t.login.google}</p>} />

            <p className="auth-switch">
                {t.login.newHere} <Link to="/register">{t.login.createStudent}</Link>
            </p>
            <p className="auth-switch">
                {t.login.havePlace} <Link to="/register/landlord">{t.login.createLandlord}</Link>
            </p>
        </AuthShell>
    );
};

export default Login;
