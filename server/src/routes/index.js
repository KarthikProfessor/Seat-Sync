const express = require('express');
const rateLimit = require('express-rate-limit');
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const s = require('./schemas');
const auth = require('../controllers/auth.controller');
const events = require('../controllers/event.controller');
const bookings = require('../controllers/booking.controller');
const paymentsCtl = require('../controllers/payment.controller');

// Express 5 forwards rejected promises from async handlers to the error middleware.
const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: { error: { message: 'Too many attempts, please try again later' } },
});

router.get('/health', (_req, res) => res.json({ status: 'ok' }));

router.post('/auth/register', authLimiter, validate(s.register), auth.register);
router.post('/auth/login', authLimiter, validate(s.login), auth.login);
router.get('/auth/me', requireAuth, auth.me);

router.get('/events', validate(s.listEvents, 'query'), events.list);
router.get('/events/:id', validate(s.idParam, 'params'), events.get);
router.post('/events', requireAuth, requireRole('admin'), validate(s.createEvent), events.create);

router.get('/bookings/me', requireAuth, bookings.mine);
router.post('/bookings', requireAuth, validate(s.createBooking), bookings.create);
router.get('/bookings/:id', requireAuth, validate(s.idParam, 'params'), bookings.get);
router.post('/bookings/:id/cancel', requireAuth, validate(s.idParam, 'params'), bookings.cancel);
router.post('/bookings/:id/payment-order', requireAuth, validate(s.idParam, 'params'), bookings.createPaymentOrder);
router.post(
  '/bookings/:id/verify-payment',
  requireAuth,
  validate(s.idParam, 'params'),
  validate(s.verifyPayment),
  bookings.verifyPayment,
);

router.post('/payments/webhook/razorpay', paymentsCtl.razorpayWebhook);
router.post('/payments/mock/:orderId/complete', requireAuth, paymentsCtl.mockComplete);

module.exports = router;
