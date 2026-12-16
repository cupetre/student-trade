const express = require('express');
const router = express.Router();
const { authenticationToken } = require('../configs/authConfig');
const { requireAdmin } = require('../controllers/settleController');
const {
    counts, review, reviewPost, reviewUse, reports, closeReport, people, person, block, unblock, history,
} = require('../controllers/adminController');

// Everything here is for admins only, checked on every request
router.use(authenticationToken, requireAdmin);

router.get('/counts', counts);
router.get('/review', review);
router.post('/posts/:id/decision', reviewPost);
router.get('/reports', reports);
router.post('/reports/:id/close', closeReport);
router.get('/people', people);
router.get('/people/:id', person);
router.post('/people/:id/uses/:use', reviewUse);
router.post('/people/:id/block', block);
router.post('/people/:id/unblock', unblock);
router.get('/history', history);
// Guides and cost numbers (Content) are in /api/settle/admin

module.exports = router;
