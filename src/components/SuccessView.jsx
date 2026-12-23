import { useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Link } from 'react-router-dom';
import { dateRangeLong, fmtTime, money } from '../data/events';
import { resetForm } from '../store/bookingSlice';
import { markIntroSeen } from '../store/uiSlice';
import { IS_STATIC_PREVIEW, PAYMENT_API_URL, UPI_ID, UPI_NAME, WHATSAPP_NUMBER } from '../utils/env';
import Icon from './Icons';

function buildWhatsAppMessage({ name, reference, eventTitle, sessions, amount, transactionId }) {
  return [
    `Hi NOVERSE, I have completed payment for my workshop booking.`,
    `Name: ${name}`,
    `Reference: ${reference}`,
    `Event: ${eventTitle}`,
    `Session(s): ${sessions}`,
    `Amount: ${money(amount)}`,
    `UPI/UTR ID: ${transactionId || '(pending)'}`
  ].join('\n');
}

export default function SuccessView({ event, result }) {
  const dispatch = useDispatch();
  const rootRef = useRef(null);
  const submitted = result.submitted;
  const sessions = event.sessions.filter((s) => submitted.sessions.includes(s.id));
  const firstName = submitted.fields.name.trim().split(/\s+/)[0] || 'Dancer';
  const phone = submitted.fields.phone;
  const total = Number(result.amount != null ? result.amount : 0);
  const tierLabel = result.label || 'Registration';
  const localDemo = !!result.localDemo;
  const sessionNames = sessions.map((s) => s.name).join(' + ');

  const [transactionId, setTransactionId] = useState('');
  const [payStatus, setPayStatus] = useState('idle'); // idle | submitting | done | error
  const [payError, setPayError] = useState('');
  const [payResult, setPayResult] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    rootRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const timeLine = sessions.length && sessions[0].start && sessions[sessions.length - 1].end
    ? fmtTime(sessions[0].start) + ' – ' + fmtTime(sessions[sessions.length - 1].end)
    : '';

  const waMessage = useMemo(() => buildWhatsAppMessage({
    name: submitted.fields.name.trim(),
    reference: result.reference,
    eventTitle: event.title,
    sessions: sessionNames,
    amount: total,
    transactionId: transactionId.trim()
  }), [submitted.fields.name, result.reference, event.title, sessionNames, total, transactionId]);

  const waLink = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(waMessage)}`;
  const upiLink = `upi://pay?pa=${encodeURIComponent(UPI_ID)}&pn=${encodeURIComponent(UPI_NAME)}&am=${encodeURIComponent(String(total))}&cu=INR&tn=${encodeURIComponent('NOVERSE ' + result.reference)}`;

  function bookAnother() {
    dispatch(resetForm({
      defaultSessions: event.sessions.length === 1 ? [event.sessions[0].id] : []
    }));
  }

  async function copyUpi() {
    try {
      await navigator.clipboard.writeText(UPI_ID);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  async function handlePaymentSubmit(e) {
    e.preventDefault();
    setPayError('');
    const tx = transactionId.trim();
    if (tx.replace(/[^a-zA-Z0-9]/g, '').length < 6) {
      setPayError('Enter the UPI transaction / UTR ID from your payment app.');
      return;
    }

    setPayStatus('submitting');
    try {
      let confirm = { ok: true, whatsapp: { sent: false, reason: 'Local preview' }, localDemo: IS_STATIC_PREVIEW };
      if (!IS_STATIC_PREVIEW) {
        const res = await fetch(PAYMENT_API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            reference: result.reference,
            transactionId: tx,
            name: submitted.fields.name.trim(),
            email: submitted.fields.email.trim(),
            phone,
            eventId: event.id,
            eventTitle: event.title,
            sessions: sessionNames,
            amount: total
          })
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data || !data.ok) {
          throw new Error((data && data.error) || 'Could not confirm payment. Please try again.');
        }
        confirm = data;

        /* Also mirror payment confirmation to Netlify Forms for easy dashboard viewing. */
        try {
          const formBody = new URLSearchParams({
            'form-name': 'payment-proof',
            'bot-field': '',
            reference: result.reference,
            name: submitted.fields.name.trim(),
            email: submitted.fields.email.trim(),
            phone,
            eventId: String(event.id),
            eventTitle: event.title,
            sessions: sessionNames,
            amount: String(total),
            transactionId: tx
          }).toString();
          await fetch('/', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: formBody
          });
        } catch {
          /* Non-blocking: already recorded in Netlify Database. */
        }
      } else {
        const key = 'noverse_paid_txids';
        const seen = JSON.parse(localStorage.getItem(key) || '[]');
        const norm = tx.toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (seen.includes(norm)) {
          throw new Error('This transaction ID was already used in this preview session.');
        }
        seen.push(norm);
        localStorage.setItem(key, JSON.stringify(seen));
      }

      setPayResult(confirm);
      setPayStatus('done');
    } catch (err) {
      setPayStatus('error');
      setPayError(err && err.message ? err.message : 'Could not submit payment confirmation.');
    }
  }

  return (
    <div className="success is-visible" id="successView" aria-live="polite" ref={rootRef}>
      <div className="success__icon"><Icon name="check" /></div>
      <h3>Spot reserved, {firstName}.</h3>
      {localDemo ? (
        <p><strong>Local preview only:</strong> this registration was not sent to the database. On Netlify, it is stored automatically.</p>
      ) : (
        <p>Your spot is reserved. Complete payment using the QR below, then enter your UPI transaction / UTR ID to confirm.</p>
      )}

      <div className="success__ref">Reference {result.reference}</div>

      <div className="success__ticket">
        <TicketRow label="Event" value={event.title} />
        <TicketRow label="Sessions" value={sessionNames} />
        <TicketRow label="Date" value={dateRangeLong(event)} />
        {timeLine ? <TicketRow label="Time" value={timeLine} /> : null}
        <TicketRow label="Venue" value={event.venue} />
        <TicketRow label="Tier" value={tierLabel} />
        <TicketRow label="Amount" value={money(total)} />
        <TicketRow label="Payment" value={payStatus === 'done' ? 'UPI ID submitted' : (localDemo ? 'Not collected (preview)' : 'Pending confirmation')} />
      </div>

      <div className="payment-box">
        <div className="payment-box__head">
          <span className="payment-box__eyebrow">Step 2</span>
          <h4 className="payment-box__title">Pay &amp; confirm</h4>
        </div>
        <p className="payment-box__lead">Scan the QR with any UPI app, pay <strong>{money(total)}</strong>, then enter your UPI transaction / UTR ID.</p>

        <div className="payment-qr">
          <img src="/assets/payment-qr.png" alt={`UPI QR code for ${UPI_NAME} (${UPI_ID})`} className="payment-qr__img" />
        </div>

        <div className="payment-upi">
          <div className="payment-upi__row">
            <span className="payment-upi__label">UPI ID</span>
            <span className="payment-upi__value">{UPI_ID}</span>
          </div>
          <div className="payment-upi__actions">
            <button type="button" className="payment-mini-btn" onClick={copyUpi}>{copied ? 'Copied' : 'Copy UPI ID'}</button>
            <a className="payment-mini-btn is-ghost" href={upiLink}>Open UPI app</a>
          </div>
        </div>

        {payStatus === 'done' ? (
          <div className="payment-done" role="status">
            <div className="payment-done__title">Payment details submitted.</div>
            <p className="payment-done__text">
              We recorded your UPI transaction ID <strong>{transactionId.trim()}</strong>.
              {payResult && payResult.whatsapp && payResult.whatsapp.sent
                ? ' A WhatsApp confirmation was sent to your number.'
                : ' Tap below to send the confirmation on WhatsApp (recommended).'}
            </p>
            <a className="success__btn payment-wa-btn" href={waLink} target="_blank" rel="noopener noreferrer">
              Send WhatsApp confirmation
            </a>
            <p className="payment-done__small">Keep your reference <strong>{result.reference}</strong> for entry.</p>
          </div>
        ) : (
          <form className="payment-form" onSubmit={handlePaymentSubmit}>
            <label className="payment-field">
              <span className="payment-field__label">UPI transaction / UTR ID</span>
              <input
                className="form-control"
                type="text"
                value={transactionId}
                onChange={(e) => setTransactionId(e.target.value)}
                placeholder="e.g. 432198765432"
                autoComplete="off"
                required
                minLength={6}
                maxLength={64}
              />
              <span className="payment-field__hint">Same transaction ID cannot be used twice.</span>
            </label>

            {payError ? <div className="form-status is-visible is-error" role="alert">{payError}</div> : null}

            <button className="pay-btn payment-submit" type="submit" disabled={payStatus === 'submitting'}>
              {payStatus === 'submitting' ? 'Confirming payment…' : 'Confirm Payment'}
            </button>

            <p className="pay-note">Transaction ID is checked for duplicates before confirmation.</p>
          </form>
        )}
      </div>

      <div className="success__next">
        Need help? WhatsApp NOVERSE at <a className="inline-wa" href={`https://wa.me/${WHATSAPP_NUMBER}`} target="_blank" rel="noopener noreferrer">+91 89511 91450</a>.
      </div>

      <div className="success__actions">
        <a className="success__btn is-ghost" href={waLink} target="_blank" rel="noopener noreferrer">Open WhatsApp message</a>
        <Link className="success__btn is-ghost" to="/" onClick={() => dispatch(markIntroSeen())}>Back to workshops</Link>
        <button type="button" className="success__btn is-ghost" id="bookAgain" onClick={bookAnother}>
          Book another spot
        </button>
      </div>
    </div>
  );
}

function TicketRow({ label, value }) {
  return (
    <div className="success__ticket-row">
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
