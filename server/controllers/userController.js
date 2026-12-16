const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const {
    updateUserProfile,
    registerUserData,
    loginUserData,
    viewInformation,
    turnOnUses,
    setVerificationToken,
    findUserByVerificationTokenHash,
    markEmailVerified,
    setPasswordResetToken,
    findUserByResetTokenHash,
    setNewPassword,
    findUserPassword,
    deleteUser,
    listUserPhotoUrls,
    findUserByGoogleId,
    registerGoogleMember,
    connectGoogle,
    claimWithGoogle,
} = require('../models/userModels.js');
const { deleteStoredFiles } = require('../lib/storage');
const { createResetToken, sendPasswordResetEmail, RESET_COOLDOWN_SECONDS } = require('../lib/passwordReset');
const {
    hashToken,
    createVerificationToken,
    sendVerificationEmail,
    RESEND_COOLDOWN_SECONDS,
} = require('../lib/verification');
const { normalizeEmail, isAllowedEmailDomain } = require('../lib/emailDomain');
const { isMember, readUses, useStatus, pageUseStatus } = require('../lib/accounts');
const { BLOCKED_MESSAGE } = require('../lib/session');
const { googleClientId, readGoogleCredential, decideGoogleLogin, confirmsOwner } = require('../lib/googleLogin');

// index.js refuses to start without JWT_SECRET, so it's always set here
const JWT_SECRET = process.env.JWT_SECRET;

async function editProfile(req, res) {
    const owner_id = req.user.id;
    const profilePicPath = req.file ? req.file.location : null;

    // Only name, bio and photo can change here (the email is fixed after sign-up)
    const fullname = typeof req.body.fullname === 'string' ? req.body.fullname.trim() : undefined;
    const bio = typeof req.body.bio === 'string' ? req.body.bio.trim().slice(0, 1000) : undefined;

    if (fullname !== undefined && (fullname.length < 2 || fullname.length > 100)) {
        return res.status(400).json({ error: 'Full name must be between 2 and 100 characters', field: 'fullname' });
    }

    try {
        const result = await updateUserProfile({
            id: owner_id,
            fullname,
            bio,
            profilePicPath,
        });
        req.log.info({ userId: owner_id }, 'profile updated');
        res.json({ success: true, result });
    } catch (err) {
        req.log.error({ err, userId: owner_id }, 'failed to update profile');
        res.status(500).json({ error: 'Failed to update profile' });
    }
}

const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Students and members (everyone else) sign up the same way, with two differences:
// students need a university email; members can use any email, may add a phone
// number, and say what they'll use Sidro for (rent out places, offer services).
// Each of those is approved by hand before it goes live (lib/accounts.js).
async function register(req, res, role, defaultUses = []) {
    const fullname = typeof req.body.fullname === 'string' ? req.body.fullname.trim() : '';
    const { password } = req.body;
    const email = normalizeEmail(req.body.email);
    const phone = typeof req.body.phone === 'string' ? req.body.phone.trim().slice(0, 50) || null : null;

    if (!fullname || !email || !password) {
        return res.status(400).json({ error: 'Full name, email and password are required' });
    }

    if (fullname.length < 2 || fullname.length > 100) {
        return res.status(400).json({ error: 'Full name must be between 2 and 100 characters', field: 'fullname' });
    }

    // 72 is bcrypt's limit: it silently ignores anything past 72 bytes,
    // so a longer password would give a false sense of security.
    if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
        return res.status(400).json({ error: 'Password must be between 8 and 72 characters', field: 'password' });
    }

    if (role === 'student' && !isAllowedEmailDomain(email)) {
        req.log.warn({ email }, 'registration rejected: email domain not allowed');
        return res.status(400).json({ error: 'Please register with your university email address', field: 'email' });
    }
    if (role === 'member' && !EMAIL_FORMAT.test(email)) {
        return res.status(400).json({ error: 'Please enter a valid email address', field: 'email' });
    }
    const uses = role === 'member' ? (readUses(req.body.uses).length ? readUses(req.body.uses) : defaultUses) : [];
    if (role === 'member' && !uses.length) {
        return res.status(400).json({ error: 'Choose what you’d like to use Sidro for.', field: 'uses' });
    }

    const { token, tokenHash, expiresAt, sentAt } = createVerificationToken();

    try {
        await registerUserData({
            fullname,
            email,
            password,
            verificationTokenHash: tokenHash,
            verificationExpiresAt: expiresAt,
            verificationSentAt: sentAt,
            role,
            phone: role === 'member' ? phone : null,
            uses,
        });
        req.log.info({ email, role, uses }, 'user registered (unverified)');
    } catch (err) {
        // P2002 = Prisma's "unique constraint failed" (email is @unique in the schema)
        if (err.code === 'P2002') {
            return res.status(409).json({
                error: 'An account with this email already exists. If you haven\'t confirmed it yet, log in to get a new confirmation email.',
                field: 'email',
            });
        }
        req.log.error({ err, email }, 'failed to register user');
        return res.status(500).json({ error: 'Failed to register user' });
    }

    // Separate try: if the email fails, the account still exists and the
    // user can press "resend" on the next screen, so this isn't a failed sign-up.
    let emailSent = true;
    try {
        // the sign-up page says which language it was shown in
        const lang = req.body && req.body.language === 'sl' ? 'sl' : 'en';
        await sendVerificationEmail({ email, fullname, token, role, lang });
    } catch (err) {
        emailSent = false;
        req.log.error({ err, email }, 'failed to send verification email');
    }

    res.status(201).json({ message: 'Account created. Check your email to confirm it.', email, emailSent, role });
}

function registerUser(req, res) {
    return register(req, res, 'student');
}

// Everyone who isn't a student. The old address (/register-landlord) still
// works and means "rent out places" when nothing else is chosen.
function registerMember(req, res) {
    return register(req, res, 'member', ['housing']);
}

// PUT /api/users/me/uses { housing: true, services: true }: a member turns on
// renting out places or offering services. Turning something off isn't offered
// yet (their listings and services would need somewhere to go).
async function turnOnMyUses(req, res) {
    const housing = req.body?.housing === true;
    const services = req.body?.services === true;
    if (!housing && !services) return res.status(400).json({ error: 'Choose what to turn on.' });
    try {
        const me = await viewInformation(req.user.id);
        if (!me) return res.status(404).json({ error: 'Account not found' });
        if (!isMember(me)) {
            return res.status(400).json({ error: 'Student accounts already have everything for students. Services can be offered straight from Services.' });
        }
        await turnOnUses(req.user.id, [housing && 'housing', services && 'services'].filter(Boolean));
        req.log.info({ userId: req.user.id, housing, services }, 'member turned on uses');
        res.json(profileResponse(await viewInformation(req.user.id)));
    } catch (err) {
        req.log.error({ err }, 'failed to turn on uses');
        res.status(500).json({ error: 'Could not save that. Please try again.' });
    }
}

// The logged-in account as the app reads it: what they use Sidro for becomes
// landlord_status and provider_status (pending / approved / rejected, null = off),
// with the reason when it was rejected
function profileResponse(info) {
    if (!info) return info;
    const { providerProfile, uses, hashedpassword, ...rest } = info;
    const reason = (use) => (uses || []).find((u) => u.use === use && u.status === 'rejected')?.reject_reason || null;
    return {
        ...rest,
        has_password: Boolean(hashedpassword),
        landlord_status: pageUseStatus(useStatus(info, 'housing')),
        landlord_reason: reason('housing'),
        // students need no approval: a profile is enough
        provider_status: isMember(info) ? pageUseStatus(useStatus(info, 'services')) : providerProfile ? 'approved' : null,
        provider_reason: reason('services'),
    };
}

function loginToken(user) {
    return jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: '3h' }); // stay logged in for 3 hours
}

// Same response for "no such account" and "wrong password", so the login form
// can't be used to find out which emails are registered. The logs still record
// which of the two it was.
const INVALID_LOGIN = { error: 'Invalid email or password' };

async function loginUser(req, res) {
    const { password } = req.body;
    const email = normalizeEmail(req.body.email);

    if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required' });
    }

    try {
        const loggedUser = await loginUserData({ email });

        if (!loggedUser) {
            req.log.warn({ email }, 'login attempt for unknown email');
            return res.status(401).json(INVALID_LOGIN);
        }

        // no password = the account logs in with Google
        const valid = Boolean(loggedUser.hashedpassword) && await bcrypt.compare(password, loggedUser.hashedpassword);
        if (!valid) {
            req.log.warn({ email }, 'login attempt with wrong password');
            return res.status(401).json(INVALID_LOGIN);
        }

        // Checked only after the password is right, so this can't be used
        // to find out whether an email has an account.
        if (!loggedUser.email_verified) {
            req.log.info({ userId: loggedUser.id }, 'login blocked: email not verified');
            return res.status(403).json({
                error: 'Please confirm your university email before logging in.',
                code: 'EMAIL_NOT_VERIFIED',
                email: loggedUser.email,
            });
        }

        if (loggedUser.blocked_at) {
            req.log.info({ userId: loggedUser.id }, 'login refused: account blocked');
            return res.status(403).json({ error: BLOCKED_MESSAGE, code: 'ACCOUNT_BLOCKED' });
        }

        const token = loginToken(loggedUser);

        req.log.info({ userId: loggedUser.id }, 'user logged in');
        res.json({ token });
    } catch (err) {
        req.log.error({ err, email }, 'login failed unexpectedly');
        res.status(500).json({ error: 'Login failed' });
    }
}

// GET /api/users/google: the pages only show the Google button when it's set up
function googleSettings(req, res) {
    res.json({ client_id: googleClientId() });
}

// POST /api/users/google { credential }                        logs in, or says there's no account yet
//                        { credential, uses, fullname, phone } also creates the member account
async function googleLogin(req, res) {
    const body = req.body || {};
    try {
        const google = await readGoogleCredential(body.credential);
        if (!google) {
            return res.status(400).json({ error: 'That Google login didn’t work or has expired. Please try again.', code: 'GOOGLE_INVALID' });
        }

        const byGoogleId = await findUserByGoogleId(google.googleId);
        const byEmail = byGoogleId ? null : await loginUserData({ email: google.email });
        const decision = decideGoogleLogin(google, byGoogleId, byEmail);

        if (decision === 'student') {
            return res.status(400).json({ error: 'This is a student account. Log in with your university email and password.', code: 'GOOGLE_NOT_ALLOWED' });
        }
        if (decision === 'password') {
            return res.status(400).json({ error: 'This account can’t use Google. Log in with your email and password.', code: 'GOOGLE_NOT_ALLOWED' });
        }

        if (decision !== 'new') {
            const user = byGoogleId || byEmail;
            if (user.blocked_at) return res.status(403).json({ error: BLOCKED_MESSAGE, code: 'ACCOUNT_BLOCKED' });
            if (decision === 'connect') await connectGoogle(user.id, google.googleId);
            if (decision === 'claim') await claimWithGoogle(user.id, google);
            req.log.info({ userId: user.id, decision }, 'user logged in with Google');
            return res.json({ token: loginToken(user) });
        }

        // No account yet: the sign-up page asks what it's for first
        if (body.uses === undefined) {
            return res.json({ new_account: true, email: google.email, fullname: google.fullname });
        }
        const uses = readUses(body.uses);
        if (!uses.length) return res.status(400).json({ error: 'Choose what you’d like to use Sidro for.', field: 'uses' });
        const fullname = typeof body.fullname === 'string' ? body.fullname.trim() : '';
        if (fullname.length < 2 || fullname.length > 100) {
            return res.status(400).json({ error: 'Full name must be between 2 and 100 characters', field: 'fullname' });
        }
        const user = await registerGoogleMember({
            googleId: google.googleId,
            email: google.email,
            fullname,
            phone: typeof body.phone === 'string' ? body.phone.trim().slice(0, 50) || null : null,
            uses,
        });
        req.log.info({ userId: user.id, uses }, 'member registered with Google');
        res.status(201).json({ token: loginToken(user) });
    } catch (err) {
        // Someone signed up with the same email or Google account a moment ago
        if (err.code === 'P2002') return res.status(409).json({ error: 'This account already exists. Please log in.' });
        req.log.error({ err }, 'Google login failed unexpectedly');
        res.status(500).json({ error: 'Google login isn’t working right now. Please try again.' });
    }
}

async function verifyEmail(req, res) {
    const token = typeof req.body.token === 'string' ? req.body.token.trim() : '';
    const INVALID = { error: 'This confirmation link is invalid or has already been used.', code: 'INVALID_TOKEN' };

    // Our tokens are always 64 hex characters; anything else can't be real
    if (!/^[a-f0-9]{64}$/.test(token)) {
        return res.status(400).json(INVALID);
    }

    try {
        const user = await findUserByVerificationTokenHash(hashToken(token));

        if (!user) {
            req.log.warn('verification attempted with unknown or used token');
            return res.status(400).json(INVALID);
        }

        if (!user.verification_expires_at || user.verification_expires_at < new Date()) {
            req.log.info({ userId: user.id }, 'verification link expired');
            return res.status(400).json({
                error: 'This confirmation link has expired. Request a new one below.',
                code: 'TOKEN_EXPIRED',
                email: user.email,
            });
        }

        await markEmailVerified(user.id);
        req.log.info({ userId: user.id }, 'email verified');
        res.json({ message: 'Email confirmed', email: user.email });
    } catch (err) {
        req.log.error({ err }, 'email verification failed unexpectedly');
        res.status(500).json({ error: 'Could not confirm your email right now. Please try again.' });
    }
}

async function resendVerification(req, res) {
    const email = normalizeEmail(req.body.email);

    // Same answer whether or not the account exists, so this endpoint
    // can't be used to check which emails are registered.
    const GENERIC = { message: 'If an unconfirmed account exists for this email, a new confirmation link is on its way.' };

    if (!email) {
        return res.status(400).json({ error: 'Email is required' });
    }

    try {
        const user = await loginUserData({ email });

        if (!user || user.email_verified) {
            return res.json(GENERIC);
        }

        // Basic flood protection: at most one email per minute per account
        const lastSent = user.verification_sent_at ? new Date(user.verification_sent_at).getTime() : 0;
        if (Date.now() - lastSent < RESEND_COOLDOWN_SECONDS * 1000) {
            req.log.info({ userId: user.id }, 'resend skipped: cooldown active');
            return res.json(GENERIC);
        }

        const { token, tokenHash, expiresAt, sentAt } = createVerificationToken();
        await setVerificationToken({ id: user.id, tokenHash, expiresAt, sentAt });
        const lang = req.body && req.body.language === 'sl' ? 'sl' : 'en';
        await sendVerificationEmail({ email: user.email, fullname: user.fullname, token, role: user.role, lang });

        req.log.info({ userId: user.id }, 'verification email resent');
        res.json(GENERIC);
    } catch (err) {
        req.log.error({ err, email }, 'failed to resend verification email');
        res.status(500).json({ error: 'Could not send the email right now. Please try again shortly.' });
    }
}

async function viewProfile(req, res) {
    const owner_id = req.user.id;

    try {
        const info = await viewInformation(owner_id);
        res.json(profileResponse(info));
    } catch (err) {
        req.log.error({ err, userId: owner_id }, 'failed to fetch profile info');
        res.status(500).json({ error: 'failed to fetch info' });
    }
};

// ---------- forgot password ----------

// Step 1: "Send me a link". Same answer whether or not the account exists,
// so this can't be used to find out which emails are registered.
async function requestPasswordReset(req, res) {
    const email = normalizeEmail(req.body && req.body.email);
    const lang = req.body && req.body.language === 'sl' ? 'sl' : 'en';
    const GENERIC = { message: 'If an account exists for this email, a link to reset the password is on its way.' };

    if (!email) return res.status(400).json({ error: 'Email is required', field: 'email' });

    try {
        const user = await loginUserData({ email });
        if (!user) {
            req.log.info('password reset asked for an unknown email');
            return res.json(GENERIC);
        }

        // At most one email per minute per account
        const lastSent = user.password_reset_sent_at ? new Date(user.password_reset_sent_at).getTime() : 0;
        if (Date.now() - lastSent < RESET_COOLDOWN_SECONDS * 1000) {
            req.log.info({ userId: user.id }, 'password reset skipped: cooldown active');
            return res.json(GENERIC);
        }

        const { token, tokenHash, expiresAt, sentAt } = createResetToken();
        await setPasswordResetToken({ id: user.id, tokenHash, expiresAt, sentAt });
        await sendPasswordResetEmail({ email: user.email, fullname: user.fullname, token, lang });

        req.log.info({ userId: user.id }, 'password reset email sent');
        res.json(GENERIC);
    } catch (err) {
        req.log.error({ err }, 'failed to send password reset email');
        res.status(500).json({ error: 'Could not send the email right now. Please try again shortly.' });
    }
}

// Step 2: the link from the email + a new password
async function resetPassword(req, res) {
    const token = req.body && req.body.token;
    const password = req.body && req.body.password;
    const INVALID = { error: 'This reset link is invalid or has expired. Ask for a new one.', code: 'RESET_LINK_INVALID' };

    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return res.status(400).json(INVALID);
    // bcrypt only uses the first 72 bytes, so longer passwords aren't allowed (same rule as sign-up)
    if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
        return res.status(400).json({ error: 'Password must be between 8 and 72 characters', field: 'password' });
    }

    try {
        const user = await findUserByResetTokenHash(hashToken(token));
        const expired = !user || !user.password_reset_expires_at || new Date(user.password_reset_expires_at).getTime() < Date.now();
        if (expired) {
            req.log.info('password reset with an invalid or expired link');
            return res.status(400).json(INVALID);
        }

        await setNewPassword({ id: user.id, password });
        req.log.info({ userId: user.id }, 'password reset');
        res.json({ message: 'Your password was changed. You can log in now.' });
    } catch (err) {
        req.log.error({ err }, 'password reset failed');
        res.status(500).json({ error: 'Could not change the password. Please try again.' });
    }
}

// ---------- account settings ----------

// PUT /api/users/me/password { current_password, new_password }
async function changePassword(req, res) {
    const current = req.body && req.body.current_password;
    const next = req.body && req.body.new_password;
    if (typeof current !== 'string' || !current) {
        return res.status(400).json({ error: 'Enter your current password', field: 'current_password' });
    }
    // bcrypt only uses the first 72 bytes (same rule as sign-up)
    if (typeof next !== 'string' || next.length < 8 || next.length > 72) {
        return res.status(400).json({ error: 'Password must be between 8 and 72 characters', field: 'new_password' });
    }
    if (next === current) {
        return res.status(400).json({ error: 'The new password must be different from the current one', field: 'new_password' });
    }

    try {
        const user = await findUserPassword(req.user.id);
        if (!user) return res.status(404).json({ error: 'Account not found' });
        if (!user.hashedpassword) {
            return res.status(400).json({ error: 'You log in with Google. To add a password, use the link we send by email.' });
        }
        if (!(await bcrypt.compare(current, user.hashedpassword))) {
            req.log.info({ userId: user.id }, 'password change: wrong current password');
            return res.status(400).json({ error: 'Your current password is not right', field: 'current_password' });
        }
        await setNewPassword({ id: user.id, password: next });
        req.log.info({ userId: user.id }, 'password changed');
        res.json({ message: 'Your password was changed.' });
    } catch (err) {
        req.log.error({ err }, 'password change failed');
        res.status(500).json({ error: 'Could not change the password. Please try again.' });
    }
}

// DELETE /api/users/me { password }, or { google_credential } for accounts without a password
// Asked again, so a borrowed laptop can't delete someone's account.
async function deleteAccount(req, res) {
    const password = req.body && req.body.password;
    const credential = req.body && req.body.google_credential;
    if (!credential && (typeof password !== 'string' || !password)) {
        return res.status(400).json({ error: 'Enter your password to confirm', field: 'password' });
    }

    try {
        const user = await findUserPassword(req.user.id);
        if (!user) return res.status(404).json({ error: 'Account not found' });
        if (user.role === 'admin') return res.status(400).json({ error: 'Admin accounts can’t be deleted here.' });
        if (!user.hashedpassword) {
            if (!confirmsOwner(await readGoogleCredential(credential), user)) {
                req.log.info({ userId: user.id }, 'account deletion: Google login not confirmed');
                return res.status(400).json({ error: 'Confirm with the Google account you log in with.', field: 'google' });
            }
        } else if (typeof password !== 'string' || !(await bcrypt.compare(password, user.hashedpassword))) {
            req.log.info({ userId: user.id }, 'account deletion: wrong password');
            return res.status(400).json({ error: 'Your password is not right', field: 'password' });
        }
        const photoUrls = await listUserPhotoUrls(user.id);
        await deleteUser(user.id);
        // the id only: the email is gone with the account
        req.log.info({ userId: user.id, role: user.role, photos: photoUrls.length }, 'account deleted');
        res.json({ message: 'Your account was deleted.' });
        // then its photos leave storage (after answering: it doesn't need to wait)
        deleteStoredFiles(photoUrls).catch(() => {});
    } catch (err) {
        req.log.error({ err }, 'account deletion failed');
        res.status(500).json({ error: 'Could not delete the account. Please try again.' });
    }
}

module.exports = {
    changePassword,
    deleteAccount,
    requestPasswordReset,
    resetPassword,
    editProfile,
    registerUser,
    registerMember,
    registerLandlord: registerMember, // older name, same thing
    turnOnMyUses,
    loginUser,
    googleSettings,
    googleLogin,
    viewProfile,
    verifyEmail,
    resendVerification,
};
