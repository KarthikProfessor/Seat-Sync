const config = require('../config');
const payments = require('../services/payments');
const { hmac, safeEqual } = require('../services/payments/razorpay');
const bookingService = require('../services/booking.service');
const AppError = require('../utils/AppError');

/**
 * Razorpay webhook: confirms bookings even if the customer closed the tab
 * before the browser callback reached us.
 */
exports.razorpayWebhook = async (req, res) => {
  const secret = config.razorpay.webhookSecret;
  const signature = req.get('X-Razorpay-Signature');
  if (!secret || !signature || !req.rawBody || !safeEqual(hmac(secret, req.rawBody), signature)) {
    throw new AppError(400, 'Invalid webhook signature');
  }
  const { event, payload } = req.body;
  const payment = payload?.payment?.entity;
  if ((event === 'payment.captured' || event === 'order.paid') && payment?.order_id) {
    try {
      await bookingService.confirmPayment({ orderId: payment.order_id, paymentId: payment.id });
    } catch (err) {
      // Conflicts (expired hold -> refunded) and unknown orders are final; don't make the gateway retry.
      if (!(err instanceof AppError)) throw err;
      console.warn(`Webhook for ${payment.order_id}: ${err.message}`);
    }
  }
  res.json({ ok: true });
};

/** Test checkout only: simulates the customer paying on the gateway page. */
exports.mockComplete = async (req, res) => {
  if (payments.name !== 'mock') throw new AppError(404, 'Mock payments are disabled');
  res.json(payments.completePayment(req.params.orderId));
};
