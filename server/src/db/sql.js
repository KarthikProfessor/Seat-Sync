// A seat is taken if its booking is confirmed, or pending and still inside its hold window.
// Expects the seat's booking to be joined as `b`.
const SEAT_TAKEN_SQL = `(b.status = 'confirmed' OR (b.status = 'pending' AND b.expires_at > now()))`;

module.exports = { SEAT_TAKEN_SQL };
