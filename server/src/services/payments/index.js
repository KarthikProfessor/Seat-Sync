const config = require('../../config');
const { createRazorpayProvider } = require('./razorpay');
const { createMockProvider } = require('./mock');

const { keyId, keySecret } = config.razorpay;

if (config.env === 'production' && !(keyId && keySecret)) {
  throw new Error('RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET must be set in production');
}

const provider = keyId && keySecret ? createRazorpayProvider({ keyId, keySecret }) : createMockProvider();

module.exports = provider;
