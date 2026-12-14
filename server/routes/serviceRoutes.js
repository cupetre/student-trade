const express = require('express');
const router = express.Router();
const { authenticationToken } = require('../configs/authConfig');
const {
    browseServicesHandler, getServiceHandler, myServices, createServiceHandler, updateServiceHandler,
    changeServiceStatus, deleteServiceHandler, contactProvider,
    getProvider, contactProviderDirect, getMyProviderProfile, saveMyProviderProfile,
    adminListServices, adminReviewService, adminListProviders, adminReviewProvider,
} = require('../controllers/serviceController');
const { requireAdmin } = require('../controllers/settleController');
const { optionalAuth } = require('../lib/optionalAuth');
const { createRateLimiter } = require('../lib/rateLimit');

// Browsing and reading are open to guests (students' names hidden).
// Limited per network, like guest browsing elsewhere.
const publicLimiter = createRateLimiter({
    windowMs: 10 * 60 * 1000,
    max: 600,
    message: 'Too many requests from this network. Please try again in a few minutes.',
});
const writeLimiter = createRateLimiter({
    windowMs: 60 * 60 * 1000,
    max: 40,
    keyFn: (req) => `service:${req.user && req.user.id}`,
    message: 'Too many requests. Please slow down and try again later.',
});

// Fixed addresses first, so "mine" or "profile" is never read as an id
router.get('/', publicLimiter, optionalAuth, browseServicesHandler);
router.get('/mine', authenticationToken, myServices);
router.get('/profile/me', authenticationToken, getMyProviderProfile);
router.put('/profile/me', authenticationToken, writeLimiter, saveMyProviderProfile);
router.get('/providers/:id', publicLimiter, optionalAuth, getProvider);
router.post('/providers/:id/contact', authenticationToken, writeLimiter, contactProviderDirect);

// Admin: approve providers and services
router.get('/admin/services', authenticationToken, requireAdmin, adminListServices);
router.patch('/admin/services/:id', authenticationToken, requireAdmin, adminReviewService);
router.get('/admin/providers', authenticationToken, requireAdmin, adminListProviders);
router.patch('/admin/providers/:userId', authenticationToken, requireAdmin, adminReviewProvider);

router.get('/:id', publicLimiter, optionalAuth, getServiceHandler);
router.post('/', authenticationToken, writeLimiter, createServiceHandler);
router.put('/:id', authenticationToken, writeLimiter, updateServiceHandler);
router.patch('/:id/status', authenticationToken, writeLimiter, changeServiceStatus);
router.delete('/:id', authenticationToken, deleteServiceHandler);
router.post('/:id/contact', authenticationToken, writeLimiter, contactProvider);

module.exports = router;
