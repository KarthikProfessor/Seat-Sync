const { z } = require('zod');
const { CATEGORIES } = require('../services/event.service');

const id = z.coerce.number().int().positive();

module.exports = {
  idParam: z.object({ id }),
  register: z.object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().email().max(255),
    password: z.string().min(8).max(72),
  }),
  login: z.object({ email: z.string().trim().email(), password: z.string().min(1) }),
  listEvents: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(10),
    upcoming: z.enum(['true', 'false']).default('true').transform((v) => v === 'true'),
    q: z.string().trim().max(100).optional(),
    category: z.enum(CATEGORIES).optional(),
  }),
  createEvent: z.object({
    title: z.string().trim().min(3).max(200),
    description: z.string().max(2000).default(''),
    venue: z.string().trim().min(2).max(200),
    startsAt: z.coerce.date().refine((d) => d > new Date(), 'must be in the future'),
    priceCents: z.number().int().refine((v) => v === 0 || v >= 100, 'must be 0 (free) or at least 100 paise'),
    category: z.enum(CATEGORIES).default('Other'),
    rows: z.number().int().min(1).max(26),
    seatsPerRow: z.number().int().min(1).max(50),
  }),
  verifyPayment: z.object({
    orderId: z.string().min(1).max(100),
    paymentId: z.string().min(1).max(100),
    signature: z.string().min(1).max(200),
  }),
  createBooking: z.object({
    eventId: id,
    seatIds: z.array(id).min(1).max(10),
  }),
};
