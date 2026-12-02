const crypto = require('crypto');

const API = 'https://api.razorpay.com/v1';

const hmac = (secret, data) => crypto.createHmac('sha256', secret).update(data).digest('hex');

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/** Razorpay payment gateway (https://razorpay.com/docs/payments/server-integration/nodejs/). */
function createRazorpayProvider({ keyId, keySecret }) {
  const auth = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;

  async function call(path, body) {
    const res = await fetch(`${API}${path}`, {
      method: 'POST',
      headers: { Authorization: auth, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Razorpay ${path} failed: ${data.error?.description || res.status}`);
    return data;
  }

  return {
    name: 'razorpay',
    keyId,
    async createOrder({ amountPaise, receipt, notes }) {
      const order = await call('/orders', { amount: amountPaise, currency: 'INR', receipt, notes });
      return { orderId: order.id };
    },
    // Signature = HMAC-SHA256(order_id + "|" + payment_id, key_secret)
    verifyPaymentSignature({ orderId, paymentId, signature }) {
      return safeEqual(hmac(keySecret, `${orderId}|${paymentId}`), signature);
    },
    async refund({ paymentId, amountPaise }) {
      const refund = await call(`/payments/${paymentId}/refund`, { amount: amountPaise });
      return { refundId: refund.id };
    },
  };
}

module.exports = { createRazorpayProvider, hmac, safeEqual };
