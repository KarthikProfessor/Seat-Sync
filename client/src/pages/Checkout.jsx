import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CreditCard, Smartphone, Lock, TimerOff, FlaskConical } from 'lucide-react';
import { api, formatDate, formatPrice, seatLabel } from '../api';
import { useAuth } from '../AuthContext';
import { useToast } from '../components/Toast';
import Cover from '../components/Cover';
import Countdown from '../components/Countdown';
import Spinner from '../components/Spinner';

function loadRazorpayScript() {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = resolve;
    script.onerror = () => reject(new Error('Could not load Razorpay checkout'));
    document.body.appendChild(script);
  });
}

/** Stand-in for the gateway's hosted checkout, used when no Razorpay keys are configured. */
function TestCheckout({ amount, onPay, onFail, busy }) {
  const [method, setMethod] = useState('upi');
  const input = 'w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-violet-500 focus:ring-4 focus:ring-violet-500/15';
  return (
    <div>
      <div className="mb-5 flex items-start gap-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
        <FlaskConical size={15} className="mt-0.5 shrink-0" />
        Test mode: no real money is charged. Add Razorpay keys on the server to use real checkout.
      </div>
      <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
        {[
          ['upi', 'UPI', Smartphone],
          ['card', 'Card', CreditCard],
        ].map(([key, label, Icon]) => (
          <button
            key={key}
            onClick={() => setMethod(key)}
            className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium transition ${
              method === key ? 'bg-white shadow-sm' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <Icon size={16} /> {label}
          </button>
        ))}
      </div>
      <div className="mt-5 space-y-3">
        {method === 'upi' ? (
          <label className="block text-sm font-medium text-slate-700">
            UPI ID
            <input className={`${input} mt-1.5`} defaultValue="success@upi" />
          </label>
        ) : (
          <>
            <label className="block text-sm font-medium text-slate-700">
              Card number
              <input className={`${input} mt-1.5 font-mono`} defaultValue="4111 1111 1111 1111" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm font-medium text-slate-700">
                Expiry
                <input className={`${input} mt-1.5`} defaultValue="12/30" />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                CVV
                <input className={`${input} mt-1.5`} defaultValue="123" type="password" />
              </label>
            </div>
          </>
        )}
      </div>
      <button
        onClick={onPay}
        disabled={busy}
        className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-700 disabled:opacity-60"
      >
        {busy ? <Spinner size={16} /> : <Lock size={15} />}
        {busy ? 'Processing payment…' : `Pay ${formatPrice(amount)}`}
      </button>
      <button onClick={onFail} disabled={busy} className="mt-3 w-full text-center text-xs text-slate-500 hover:text-slate-700 hover:underline">
        Simulate a failed payment
      </button>
    </div>
  );
}

export default function Checkout() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [booking, setBooking] = useState(null);
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [expired, setExpired] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api(`/bookings/${id}`)
      .then(async (b) => {
        if (b.status !== 'pending') return navigate(`/bookings/${id}`, { replace: true });
        setBooking(b);
        setOrder(await api(`/bookings/${id}/payment-order`, { method: 'POST' }));
      })
      .catch((e) => (e.code === 'HOLD_EXPIRED' ? setExpired(true) : setError(e.message)));
  }, [id, navigate]);

  const onExpire = useCallback(() => setExpired(true), []);

  const verify = async (payment) => {
    await api(`/bookings/${id}/verify-payment`, { method: 'POST', body: payment });
    toast('Payment successful! Your tickets are confirmed.');
    navigate(`/bookings/${id}`, { replace: true });
  };

  const payWithTestGateway = async () => {
    setBusy(true);
    try {
      await new Promise((r) => setTimeout(r, 900)); // feels like a real gateway round-trip
      const payment = await api(`/payments/mock/${order.orderId}/complete`, { method: 'POST' });
      await verify(payment);
    } catch (e) {
      toast(e.message, 'error');
      setBusy(false);
    }
  };

  const payWithRazorpay = async () => {
    setBusy(true);
    try {
      await loadRazorpayScript();
      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        order_id: order.orderId,
        name: 'SeatSync',
        description: booking.event_title,
        prefill: { name: user.name, email: user.email },
        theme: { color: '#7c3aed' },
        handler: (res) =>
          verify({ orderId: res.razorpay_order_id, paymentId: res.razorpay_payment_id, signature: res.razorpay_signature })
            .catch((e) => toast(e.message, 'error'))
            .finally(() => setBusy(false)),
        modal: { ondismiss: () => setBusy(false) },
      });
      rzp.on('payment.failed', (res) => toast(res.error.description || 'Payment failed', 'error'));
      rzp.open();
    } catch (e) {
      toast(e.message, 'error');
      setBusy(false);
    }
  };

  if (error) return <p className="p-10 text-center text-rose-600">{error}</p>;

  if (expired) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-rose-50 text-rose-600"><TimerOff size={26} /></span>
        <h1 className="mt-5 text-xl font-semibold">Your seat hold expired</h1>
        <p className="mt-2 text-sm text-slate-500">The seats have been released. They may still be available. Please pick them again.</p>
        <Link
          to={booking ? `/events/${booking.event_id}` : '/'}
          className="mt-6 inline-block rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-700"
        >
          Choose seats again
        </Link>
      </div>
    );
  }

  if (!booking || !order) return <div className="flex justify-center p-20 text-slate-400"><Spinner size={28} /></div>;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Link to={`/events/${booking.event_id}`} className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900">
        <ArrowLeft size={15} /> Back to seat selection
      </Link>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Checkout</h1>
        <div className="flex items-center gap-2 rounded-full bg-amber-50 px-3.5 py-1.5 text-sm text-amber-800 ring-1 ring-amber-200">
          Seats held for <Countdown until={booking.expires_at} onExpire={onExpire} className="font-semibold" />
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-5 font-semibold">Payment</h2>
          {order.provider === 'razorpay' ? (
            <div>
              <p className="text-sm text-slate-600">
                Pay securely with UPI, cards, netbanking or wallets through Razorpay.
              </p>
              <button
                onClick={payWithRazorpay}
                disabled={busy}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-700 disabled:opacity-60"
              >
                {busy ? <Spinner size={16} /> : <Lock size={15} />} Pay {formatPrice(order.amount)}
              </button>
            </div>
          ) : (
            <TestCheckout
              amount={order.amount}
              busy={busy}
              onPay={payWithTestGateway}
              onFail={() => toast('Payment failed. You were not charged, and your seats are still held.', 'error')}
            />
          )}
          <p className="mt-6 flex items-center justify-center gap-1.5 text-xs text-slate-400">
            <Lock size={12} /> Payments are verified on our server before your tickets are issued
          </p>
        </section>

        <aside className="h-fit overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <Cover category={booking.category} className="h-24" iconSize={56} />
          <div className="p-6">
            <h3 className="font-semibold leading-snug">{booking.event_title}</h3>
            <p className="mt-1 text-sm text-slate-500">{formatDate(booking.starts_at)}</p>
            <p className="text-sm text-slate-500">{booking.venue}</p>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {booking.seats.map((s) => (
                <span key={s.id} className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold">{seatLabel(s)}</span>
              ))}
            </div>
            <div className="mt-5 flex justify-between border-t border-dashed border-slate-200 pt-4 font-semibold">
              <span>Total</span>
              <span>{formatPrice(booking.total_cents)}</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
