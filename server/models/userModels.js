const bcrypt = require('bcrypt');
const prisma = require('../lib/prisma');

// All models use the shared Prisma client from lib/prisma.js; none of them
// take a database `pool` argument anymore.

async function updateUserProfile({ id, fullname, bio, profilePicPath }) {
    return prisma.user.update({
        where: { id },
        data: {
            // undefined = leave unchanged (Prisma skips undefined fields)
            fullname,
            bio,
            // Only overwrite the photo if a new one was actually uploaded.
            // The old raw-SQL version always set profile_picture = $4, which
            // meant editing your bio with no new photo silently WIPED your
            // existing profile picture to NULL. That was a real bug.
            ...(profilePicPath ? { profile_picture: profilePicPath } : {}),
        },
        select: { id: true, fullname: true, email: true, bio: true, profile_picture: true },
    });
}

async function registerUserData({ fullname, email, password, verificationTokenHash, verificationExpiresAt, verificationSentAt, role = 'student', landlordStatus = null, phone = null, providerProfile = false }) {
    const hashedpassword = await bcrypt.hash(password, 10);

    return prisma.user.create({
        data: {
            fullname,
            email,
            hashedpassword,
            email_verified: false,
            verification_token_hash: verificationTokenHash,
            verification_expires_at: verificationExpiresAt,
            verification_sent_at: verificationSentAt,
            role,
            landlord_status: landlordStatus,
            phone,
            // "Offer services" chosen at sign-up: a provider profile waiting for review
            ...(providerProfile ? { providerProfile: { create: { status: 'pending' } } } : {}),
        },
    });
}

// ---------- Continue with Google (members only, see lib/googleLogin.js) ----------

async function findUserByGoogleId(googleId) {
    return prisma.user.findUnique({ where: { google_id: googleId } });
}

// Google already confirmed the email, so there is no password and no confirmation link
async function registerGoogleMember({ googleId, email, fullname, phone, landlordStatus, providerProfile }) {
    return prisma.user.create({
        data: {
            fullname, email, phone,
            hashedpassword: null,
            google_id: googleId,
            email_verified: true,
            role: 'member',
            landlord_status: landlordStatus,
            ...(providerProfile ? { providerProfile: { create: { status: 'pending' } } } : {}),
        },
    });
}

async function connectGoogle(id, googleId) {
    return prisma.user.update({ where: { id }, data: { google_id: googleId } });
}

// The account was made with this email but never confirmed, maybe by someone
// else: nothing that person typed in or received keeps working.
async function claimWithGoogle(id, { googleId, fullname }) {
    return prisma.user.update({
        where: { id },
        data: {
            google_id: googleId,
            ...(fullname ? { fullname } : {}),
            phone: null,
            hashedpassword: null,
            email_verified: true,
            verification_token_hash: null,
            verification_expires_at: null,
            verification_sent_at: null,
            password_reset_token_hash: null,
            password_reset_expires_at: null,
            password_reset_sent_at: null,
        },
    });
}

// Replaces any previous token: an older link stops working once a new one is sent.
async function setVerificationToken({ id, tokenHash, expiresAt, sentAt }) {
    return prisma.user.update({
        where: { id },
        data: {
            verification_token_hash: tokenHash,
            verification_expires_at: expiresAt,
            verification_sent_at: sentAt,
        },
    });
}

async function findUserByVerificationTokenHash(tokenHash) {
    return prisma.user.findUnique({ where: { verification_token_hash: tokenHash } });
}

// Clearing the token makes every confirmation link single-use.
async function markEmailVerified(id) {
    return prisma.user.update({
        where: { id },
        data: {
            email_verified: true,
            verification_token_hash: null,
            verification_expires_at: null,
            verification_sent_at: null,
        },
    });
}

async function loginUserData({ email }) {
    // findUnique returns null when nothing matches — the caller (userController.loginUser)
    // already checks `if (!loggedUser)` and returns its own 400, so this is all it needs to do.
    //
    // The old version had a real bug here: `if (!user) return res.status(400)...` — but this
    // is a model function, it was never given `res`. Logging in with an email that doesn't
    // exist threw "ReferenceError: res is not defined" instead of returning a clean
    // "User not found", and Express 5's built-in async error handling turned that into a
    // confusing generic 500 instead of the intended 400.
    return prisma.user.findUnique({ where: { email } });
}

// Only what the password checks need
async function findUserPassword(id) {
    return prisma.user.findUnique({ where: { id }, select: { id: true, email: true, role: true, hashedpassword: true, google_id: true } });
}

// Deletes the account and, through the database's cascades, everything that
// belongs to it: items, places and their photos, likes, chats and messages,
// reviews written and received, reports, stays, the rental profile.
async function deleteUser(id) {
    return prisma.user.delete({ where: { id } });
}

// Every photo the account uploaded (profile, items, places), so they can be
// removed from storage once the account is gone
async function listUserPhotoUrls(id) {
    const user = await prisma.user.findUnique({
        where: { id },
        select: {
            profile_picture: true,
            listings: { select: { photo: true, photos: { select: { url: true } } } },
            housingListings: { select: { photos: { select: { url: true } } } },
        },
    });
    if (!user) return [];
    return [
        user.profile_picture,
        ...user.listings.flatMap(item => [item.photo, ...item.photos.map(p => p.url)]),
        ...user.housingListings.flatMap(place => place.photos.map(p => p.url)),
    ].filter(Boolean);
}

async function viewInformation(owner_id) {
    return prisma.user.findUnique({
        where: { id: owner_id },
        select: {
            id: true, fullname: true, email: true, bio: true, profile_picture: true, created_at: true, role: true, landlord_status: true,
            hashedpassword: true, // only to say whether there is one: profileResponse() takes it out
            providerProfile: { select: { status: true } },
        },
    });
}

// A member turns on "rent out places" or "offer services" later (My profile → What you use Sidro for)
async function turnOnUses(id, { housing, services, landlordStatus }) {
    return prisma.$transaction(async (tx) => {
        if (housing) {
            await tx.user.updateMany({ where: { id, landlord_status: null }, data: { landlord_status: landlordStatus } });
        }
        if (services) {
            await tx.providerProfile.upsert({ where: { user_id: id }, create: { user_id: id, status: 'pending' }, update: {} });
        }
    });
}

// Replaces any earlier reset link: only the newest one works.
async function setPasswordResetToken({ id, tokenHash, expiresAt, sentAt }) {
    return prisma.user.update({
        where: { id },
        data: { password_reset_token_hash: tokenHash, password_reset_expires_at: expiresAt, password_reset_sent_at: sentAt },
    });
}

async function findUserByResetTokenHash(tokenHash) {
    return prisma.user.findUnique({ where: { password_reset_token_hash: tokenHash } });
}

// New password, and the link stops working. The reset link proved the person
// can read the inbox, so an unconfirmed email counts as confirmed now.
async function setNewPassword({ id, password }) {
    const hashedpassword = await bcrypt.hash(password, 10);
    return prisma.user.update({
        where: { id },
        data: {
            hashedpassword,
            password_reset_token_hash: null,
            password_reset_expires_at: null,
            password_reset_sent_at: null,
            email_verified: true,
            verification_token_hash: null,
            verification_expires_at: null,
            verification_sent_at: null,
        },
    });
}

module.exports = {
    findUserByGoogleId,
    registerGoogleMember,
    connectGoogle,
    claimWithGoogle,
    findUserPassword,
    deleteUser,
    listUserPhotoUrls,
    setPasswordResetToken,
    findUserByResetTokenHash,
    setNewPassword,
    updateUserProfile,
    registerUserData,
    loginUserData,
    viewInformation,
    turnOnUses,
    setVerificationToken,
    findUserByVerificationTokenHash,
    markEmailVerified,
};
