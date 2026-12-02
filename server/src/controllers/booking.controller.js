const bookingService = require('../services/booking.service');

exports.create = async (req, res) => {
  const { booking, replayed } = await bookingService.createBooking({
    userId: req.user.id,
    eventId: req.body.eventId,
    seatIds: req.body.seatIds,
    idempotencyKey: req.get('Idempotency-Key'),
  });
  res.status(replayed ? 200 : 201).json(booking);
};

exports.cancel = async (req, res) =>
  res.json(await bookingService.cancelBooking({ userId: req.user.id, bookingId: req.params.id }));

exports.get = async (req, res) =>
  res.json(await bookingService.getUserBooking({ userId: req.user.id, bookingId: req.params.id }));

exports.createPaymentOrder = async (req, res) =>
  res.json(await bookingService.createPaymentOrder({ userId: req.user.id, bookingId: req.params.id }));

exports.verifyPayment = async (req, res) =>
  res.json(await bookingService.verifyPayment({ userId: req.user.id, bookingId: req.params.id, ...req.body }));

exports.mine = async (req, res) => res.json(await bookingService.listUserBookings(req.user.id));
