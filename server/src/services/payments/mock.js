const crypto = require('crypto');
const { hmac, safeEqual } = require('./razorpay');

const MOCK_SECRET = 'seatsync-mock-gateway-secret';

/**
 * Local stand-in for a payment gateway, used when no Razorpay keys are configured.
 * It follows the same order -> pay -> signed callback flow, so the rest of the app
 * can't tell the difference.
 */
function createMockProvider() {
  const id = (prefix) => `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
  return {
    name: 'mock',
    keyId: null,
    async createOrder() {
      return { orderId: id('mock_order') };
    },
    verifyPaymentSignature({ orderId, paymentId, signature }) {
      return safeEqual(hmac(MOCK_SECRET, `${orderId}|${paymentId}`), signature);
    },
    async refund() {
      return { refundId: id('mock_rfnd') };
    },
    /** Simulates the customer completing payment on the gateway's checkout page. */
    completePayment(orderId) {
      const paymentId = id('mock_pay');
      return { orderId, paymentId, signature: hmac(MOCK_SECRET, `${orderId}|${paymentId}`) };
    },
  };
}

module.exports = { createMockProvider };
