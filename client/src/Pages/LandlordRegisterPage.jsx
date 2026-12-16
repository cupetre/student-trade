import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { postJson } from '../lib/api';
import { useLanguage } from '../lib/language';
import { clearGoogleSignup, takeGoogleSignup } from '../lib/googleLogin';
import { takeReturn } from '../lib/returnTo';
import AuthShell from '../components/AuthShell.jsx';
import GoogleButton from '../components/GoogleButton.jsx';
import { authCopy, errorText, MIN_PASSWORD_LENGTH } from './authCopy';

const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// "Not a student? Create an account" (/register/landlord): a member account for
// anyone else, any email (no university check). They choose what they use it
// for: renting out places and / or offering services (at least one); an admin
// approves each once. With Google there's no password and no confirmation email.
// ?for=services ticks "Offer services" instead of "Rent out places".
const LandlordRegisterPage = () => {
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const [lang] = useLanguage();
    const t = authCopy[lang];

    // { credential, email, fullname, fromLogin } once they've continued with Google
    const [google, setGoogle] = useState(takeGoogleSignup);
    useEffect(() => clearGoogleSignup, []);

    const [form, setForm] = useState({ fullname: google?.fullname || '', email: '', phone: '', password: '', repeatPassword: '' });
    const [uses, setUses] = useState(() => (params.get('for') === 'services' ? ['services'] : ['housing']));
    const [fieldErrors, setFieldErrors] = useState({});
    const [formError, setFormError] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setForm(prev => ({ ...prev, [name]: value }));
        if (fieldErrors[name]) setFieldErrors(prev => ({ ...prev, [name]: '' }));
        if (formError) setFormError('');
    };

    const toggleUse = (key) => {
        setUses(prev => (prev.includes(key) ? prev.filter(u => u !== key) : [...prev, key]));
        if (fieldErrors.uses) setFieldErrors(prev => ({ ...prev, uses: '' }));
    };

    const validate = () => {
        const errors = {};
        const email = form.email.trim();
        if (!uses.length) errors.uses = 'usesError';
        if (form.fullname.trim().length < 2) errors.fullname = 'nameError';
        if (!email) errors.email = 'emailRequired';
        else if (!EMAIL_FORMAT.test(email)) errors.email = 'emailInvalid';
        if (form.phone.trim() && !/^[+\d][\d\s/-]{5,}$/.test(form.phone.trim())) errors.phone = 'phoneError';
        if (google) { // the email comes from Google, and there's no password
            delete errors.email;
        } else {
            if (form.password.length < MIN_PASSWORD_LENGTH) errors.password = 'password';
            if (!form.repeatPassword) errors.repeatPassword = 'repeat';
            else if (form.repeatPassword !== form.password) errors.repeatPassword = 'mismatch';
        }
        setFieldErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const enter = (token) => {
        localStorage.setItem('token', token);
        navigate(takeReturn() || '/', { replace: true });
    };

    // Already has an account → straight in. Otherwise the form fills in from Google.
    const handleGoogle = async (credential) => {
        if (submitting) return;
        setFormError('');
        setSubmitting(true);
        const { ok, data } = await postJson('/api/users/google', { credential });
        setSubmitting(false);
        if (ok && data.token) { enter(data.token); return; }
        if (!ok) { setFormError(data.error); return; }
        setFieldErrors({});
        setForm(prev => ({ ...prev, fullname: prev.fullname.trim() || data.fullname }));
        setGoogle({ credential, email: data.email, fullname: data.fullname });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (submitting || !validate()) return;

        setSubmitting(true);
        if (google) {
            const { ok, data } = await postJson('/api/users/google', {
                credential: google.credential, uses, fullname: form.fullname.trim(), phone: form.phone.trim(),
            });
            setSubmitting(false);
            if (ok && data.token) { enter(data.token); return; }
            // left open for over an hour: show the Google button again
            if (data.code === 'GOOGLE_INVALID') setGoogle(null);
            if (data.field) setFieldErrors(prev => ({ ...prev, [data.field]: { text: data.error } }));
            else setFormError(data.error);
            return;
        }
        const { ok, data } = await postJson('/api/users/register-member', {
            fullname: form.fullname.trim(),
            email: form.email.trim(),
            phone: form.phone.trim(),
            password: form.password,
            uses,
            language: lang,
        });
        setSubmitting(false);

        if (ok) {
            navigate('/verify-pending', {
                replace: true,
                state: { email: data.email || form.email.trim().toLowerCase(), emailSent: data.emailSent, role: 'member' },
            });
            return;
        }
        if (data.field) setFieldErrors(prev => ({ ...prev, [data.field]: { text: data.error } }));
        else setFormError(data.error);
    };

    const field = (name, hintId) => ({
        id: name,
        name,
        value: form[name],
        onChange: handleChange,
        className: fieldErrors[name] ? 'has-error' : '',
        'aria-invalid': Boolean(fieldErrors[name]),
        'aria-describedby': fieldErrors[name] ? `${name}-error` : hintId,
    });

    const error = (name) => fieldErrors[name] && (
        <p id={`${name}-error`} className="auth-field-error">{errorText(t, fieldErrors[name])}</p>
    );

    return (
        <AuthShell
            roleTabs
            aside={{ kind: 'landlord', href: '/#for-landlords', ...t.landlord.aside }}
        >
            <div className="auth-header">
                <h1 className="auth-title">{t.landlord.title}</h1>
                <p className="auth-subtitle">{t.landlord.subtitle}</p>
            </div>

            {formError && <div className="auth-alert auth-alert--error" role="alert">{formError}</div>}

            {google?.fromLogin && !formError && (
                <div className="auth-alert auth-alert--info" role="status">
                    {t.landlord.googleNew} <Link to="/register">{t.landlord.googleStudent}</Link>
                </div>
            )}
            {!google && <GoogleButton onCredential={handleGoogle} after={<p className="auth-or">{t.landlord.orEmail}</p>} />}

            <form className="auth-form" onSubmit={handleSubmit} noValidate>
                <fieldset className="auth-uses" aria-describedby={fieldErrors.uses ? 'uses-error' : 'uses-hint'}>
                    <legend>{t.landlord.uses}</legend>
                    {[['housing', t.landlord.useHousing, t.landlord.useHousingHint], ['services', t.landlord.useServices, t.landlord.useServicesHint]].map(([key, label, hint]) => (
                        <label key={key} className={`auth-use${uses.includes(key) ? ' is-on' : ''}`}>
                            <input type="checkbox" checked={uses.includes(key)} onChange={() => toggleUse(key)} />
                            <span>
                                <strong>{label}</strong>
                                <small>{hint}</small>
                            </span>
                        </label>
                    ))}
                    {error('uses') || (uses.length === 1 && <p id="uses-hint" className="auth-hint">{t.landlord.usesLater}</p>)}
                </fieldset>

                <div className="auth-field">
                    <label htmlFor="fullname">{t.landlord.fullname}</label>
                    <input {...field('fullname')} type="text" autoComplete="name" />
                    {error('fullname')}
                </div>

                {google ? (
                    <div className="auth-google">
                        <span><small>{t.landlord.googleAs}</small><strong>{google.email}</strong></span>
                        <button type="button" className="auth-google-stop" onClick={() => setGoogle(null)}>{t.landlord.googleStop}</button>
                    </div>
                ) : (
                    <div className="auth-field">
                        <label htmlFor="email">{t.landlord.email}</label>
                        <input {...field('email')} type="email" autoComplete="email" inputMode="email" />
                        {error('email')}
                    </div>
                )}

                <div className="auth-field">
                    <label htmlFor="phone">{t.landlord.phone}</label>
                    <input {...field('phone', 'phone-hint')} type="tel" autoComplete="tel" inputMode="tel" placeholder="+386 …" />
                    {error('phone') || <p id="phone-hint" className="auth-hint">{t.landlord.phoneHint}</p>}
                </div>

                {!google && <>
                <div className="auth-field">
                    <label htmlFor="password">{t.landlord.password}</label>
                    <div className="auth-password">
                        <input {...field('password', 'password-hint')} type={showPassword ? 'text' : 'password'} autoComplete="new-password" />
                        <button
                            type="button"
                            className="auth-toggle"
                            onClick={() => setShowPassword(s => !s)}
                            aria-label={showPassword ? t.hidePassword : t.showPassword}
                        >
                            {showPassword ? t.hide : t.show}
                        </button>
                    </div>
                    {error('password') || <p id="password-hint" className="auth-hint">{t.landlord.passwordHint(MIN_PASSWORD_LENGTH)}</p>}
                </div>

                <div className="auth-field">
                    <label htmlFor="repeatPassword">{t.landlord.repeat}</label>
                    <input {...field('repeatPassword')} type={showPassword ? 'text' : 'password'} autoComplete="new-password" />
                    {error('repeatPassword')}
                </div>
                </>}

                <p className="auth-agree">
                    {t.agree.before}<Link to="/terms" target="_blank" rel="noopener">{t.agree.terms}</Link>{t.agree.middle}<Link to="/privacy" target="_blank" rel="noopener">{t.agree.privacy}</Link>{t.agree.after}
                </p>

                <button type="submit" className="auth-submit" disabled={submitting}>
                    {submitting && <span className="auth-spinner" aria-hidden="true" />}
                    {submitting ? t.landlord.submitting : t.landlord.submit}
                </button>
            </form>

            <p className="auth-switch">
                {t.landlord.haveAccount} <Link to="/login">{t.landlord.login}</Link>
            </p>
        </AuthShell>
    );
};

export default LandlordRegisterPage;
