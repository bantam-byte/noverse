import { useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  earlyBirdSlots,
  hasDouble,
  money,
  optionKeyFor,
  pricingFor,
  soldOut,
  tierFor,
  tierForOption,
  totalSlots
} from '../data/events';
import { isValidField, validateFields } from '../utils/booking';
import { selectBooking } from '../store/bookingSlice';
import { setField, setSessions, setTerms, submitRegistration, toggleSession, touchField } from '../store/bookingSlice';
import Icon from './Icons';
import SuccessView from './SuccessView';

const FIELD_IDS = ['name', 'email', 'phone', 'instagram'];

export default function BookingForm({ event }) {
  const dispatch = useDispatch();
  const booking = useSelector(selectBooking);
  const formRef = useRef(null);

  const isMulti = event.sessions.length > 1;
  const selectedSessions = event.sessions.filter((s) => booking.sessions.includes(s.id));
  const count = selectedSessions.length;
  const soldOutEvent = soldOut(event);
  const optionKey = optionKeyFor(event, booking.sessions);
  const tier = optionKey ? tierForOption(event, optionKey) : tierFor(event);
  const quote = pricingFor(event, booking.sessions);
  const total = count > 0 ? quote.amount : 0;
  const planKey = count > 0 ? quote.plan : null;
  const fieldErrors = validateFields(booking.fields);
  const fieldsOk = Object.keys(fieldErrors).length === 0;
  const submitting = booking.status === 'submitting';
  const canReserve = count > 0 && fieldsOk && booking.termsAccepted && !submitting && !soldOutEvent;

  const showFieldError = (key) => (booking.touched[key] || booking.attempted) && !isValidField(key, booking.fields[key]);

  useEffect(() => {
    if (booking.error) formRef.current?.querySelector('.form-status')?.focus?.();
  }, [booking.error]);

  function updateField(key, value) {
    let next = value;
    if (key === 'phone') next = value.replace(/[^0-9]/g, '').slice(0, 10);
    dispatch(setField({ key, value: next }));
  }

  function handleBlur(key) {
    dispatch(touchField(key));
    if (key === 'instagram') {
      const value = booking.fields.instagram.trim();
      if (value && value.charAt(0) !== '@') {
        dispatch(setField({ key: 'instagram', value: '@' + value.replace(/^@+/, '') }));
      }
    }
  }

  function toggleAll() {
    const allSelected = booking.sessions.length === event.sessions.length;
    dispatch(setSessions(allSelected ? [] : event.sessions.map((s) => s.id)));
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (submitting) return;
    dispatch(submitRegistration());
  }

  if (booking.result) {
    return <SuccessView event={event} result={booking.result} />;
  }

  const earlyLimit = earlyBirdSlots(event);
  const bothTier = hasDouble(event) ? tierForOption(event, 'both') : null;
  const singleAnyEarly = event.sessions.some((s) => tierForOption(event, s.id).key === 'early');
  const activeSingleTier = count === 1 ? tierForOption(event, booking.sessions[0]).key : (singleAnyEarly ? 'early' : 'regular');
  const activeDoubleTier = bothTier ? bothTier.key : 'early';

  const planSummary = count > 0 ? quote.planLabel + ' · ' + tier.label : 'Select a workshop';
  const priceHint = isMulti
    ? event.sessions.map((s, idx) => {
        const sTier = tierForOption(event, s.id);
        const sPrice = money(event.pricing.single[sTier.key]);
        const sTag = sTier.earlyLeft > 0 ? `${sTier.earlyLeft}/${earlyLimit} Early Bird` : 'Registration';
        return `Song ${idx + 1}: ${sPrice} (${sTag})`;
      }).join(' · ') + (bothTier
        ? ` · Both: ${money(event.pricing.double[bothTier.key])} (${bothTier.earlyLeft > 0 ? `${bothTier.earlyLeft}/${earlyLimit} Early Bird` : 'Registration'})`
        : '')
    : `Workshop: ${money(event.pricing.single[tier.key])} (${tier.note})`;
  const buttonLabel = submitting
    ? 'Saving your spot…'
    : soldOutEvent
      ? 'Sold Out'
      : count === 0
        ? 'Select at least one workshop'
        : 'Reserve My Spot · ' + money(total);

  return (
    <div className="booking-card" id="bookingCard">
      <form id="bookingForm" ref={formRef} onSubmit={handleSubmit} noValidate>
        <div className="hp-field" aria-hidden="true">
          <label htmlFor="bkWebsite">Website</label>
          <input
            id="bkWebsite"
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={booking.fields.website}
            onChange={(e) => dispatch(setField({ key: 'website', value: e.target.value }))}
          />
        </div>

        <FormGroup
          id="bkName"
          label="Full Name"
          fieldKey="name"
          value={booking.fields.name}
          placeholder="Full name (e.g. John Doe)"
          autoComplete="name"
          maxLength={80}
          error={showFieldError('name')}
          errorText="Enter your full name."
          onChange={(v) => updateField('name', v)}
          onBlur={() => handleBlur('name')}
          disabled={submitting}
        />

        <FormGroup
          id="bkEmail"
          label="Email Address"
          fieldKey="email"
          type="email"
          inputMode="email"
          value={booking.fields.email}
          placeholder="Enter your email"
          autoComplete="email"
          maxLength={120}
          error={showFieldError('email')}
          errorText="Enter a valid email address."
          onChange={(v) => updateField('email', v)}
          onBlur={() => handleBlur('email')}
          disabled={submitting}
        />

        <FormGroup
          id="bkPhone"
          label="Phone Number"
          hint="10 digits"
          fieldKey="phone"
          type="tel"
          inputMode="numeric"
          value={booking.fields.phone}
          placeholder="10-digit mobile number"
          autoComplete="tel"
          maxLength={10}
          error={showFieldError('phone')}
          errorText="Enter a valid 10-digit phone number."
          onChange={(v) => updateField('phone', v)}
          onBlur={() => handleBlur('phone')}
          disabled={submitting}
        />

        <FormGroup
          id="bkInstagram"
          label="Instagram Handle"
          hint="Optional"
          fieldKey="instagram"
          value={booking.fields.instagram}
          placeholder="@yourhandle"
          autoComplete="off"
          maxLength={60}
          error={showFieldError('instagram')}
          errorText="Enter a valid Instagram handle (or leave it blank)."
          onChange={(v) => updateField('instagram', v)}
          onBlur={() => handleBlur('instagram')}
          disabled={submitting}
          extraProps={{ autoCapitalize: 'none', spellCheck: false }}
        />

        {isMulti && (
          <div className="sessions">
            <div className="section-label">Choose your workshop(s) <span>Select one or both</span></div>
            <div className="session-list" id="sessionList">
              {event.sessions.map((session) => {
                const checked = booking.sessions.includes(session.id);
                const sTier = tierForOption(event, session.id);
                return (
                  <label key={session.id} className={'session-option' + (checked ? ' is-checked' : '')} data-session={session.id}>
                    <input
                      type="checkbox"
                      value={session.id}
                      checked={checked}
                      disabled={submitting}
                      onChange={() => dispatch(toggleSession(session.id))}
                    />
                    <span className="session-option__box" />
                    <span className="session-option__body">
                      <span className="session-option__name">
                        {session.name}
                        {session.badge ? <span className="session-option__badge">{session.badge}</span> : null}
                      </span>
                      <span className="session-option__meta">
                        <span className="session-option__time">
                          <Icon name="calendar" />
                          {session.day ? sessionDateLabel(session.day) : sessionDateLabel(event.date)}
                        </span>
                        {sessionTimeLabel(session) ? (
                          <span className="session-option__time">
                            <Icon name="clock" />
                            {sessionTimeLabel(session)}
                          </span>
                        ) : null}
                        <span className="session-option__price">
                          {sTier.earlyLeft > 0
                            ? `${money(event.pricing.single.early)} · ${sTier.earlyLeft}/${earlyLimit} Early Bird left`
                            : `${money(event.pricing.single.regular)} · Early Bird full`}
                        </span>
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
            <button type="button" className="select-all" onClick={toggleAll} disabled={submitting}>
              {booking.sessions.length === event.sessions.length ? 'Clear selection' : 'Select both workshops'}
            </button>
            <div className="hint-text">{priceHint}</div>
          </div>
        )}

        <FeeBoard
          event={event}
          planKey={planKey}
          tierKey={tier.key}
          singleTierKey={activeSingleTier}
          doubleTierKey={activeDoubleTier}
        />

        <div className="tc-container">
          <div className="tc-quickglance">
            <span>⏰ Arrive 15 min early</span>
            <span>🎒 Bag storage provided</span>
            <span>👟 Clean shoes required</span>
            <span>🚫 No refunds</span>
          </div>
          <div className="tc-title">Terms &amp; Conditions</div>
          <div className="tc-box">
            <p className="tc-highlight">• <strong>No refunds, transfers, or adjustments</strong> once a booking is confirmed — under any circumstances.</p>
            <p>• Kindly carry a valid government-issued photo ID (Aadhaar / Passport / Voter ID / Driving License) for verification.</p>
            <p>• We follow a strict clean-space policy. Please carry a clean pair of shoes to change into at the designated footwear area.</p>
            <p>• Please bring your own water bottle and towel for comfort and hydration.</p>
            <p>• We request everyone to respect the space, the teachers, and fellow movers.</p>
            <p>✨ By proceeding with the registration, you agree to the above terms.</p>
          </div>
          <label className="tc-check-container">
            <input
              type="checkbox"
              id="tcCheck"
              checked={booking.termsAccepted}
              disabled={submitting}
              onChange={(e) => dispatch(setTerms(e.target.checked))}
            />
            <span>I accept the Terms &amp; Conditions</span>
          </label>
        </div>

        <div className="price-section">
          <div className="section-label">Your registration <span id="planSummary">{planSummary}</span></div>
          <div className={'price-breakdown' + (count > 0 ? ' is-visible' : '')} id="priceBreakdown">
            <div className="breakdown-row">
              <span id="bdPlanLabel">
                {count > 0 ? quote.planLabel + ' — ' + tier.label + ' (' + tier.note + ')' : ''}
              </span>
              <span id="bdRate">{count > 0 ? money(total) : ''}</span>
            </div>
            <div className="breakdown-row is-total"><span>Total</span><span id="bdTotal">{money(total)}</span></div>
          </div>
          <div className="total-display">
            <div>
              <div className="total-display__label">Amount payable</div>
              <div className="total-note" id="totalNote">
                {soldOutEvent ? 'All ' + totalSlots(event) + ' slots are full' : tier.label + ' · ' + tier.note}
              </div>
            </div>
            <div className="total-display__amount" id="totalAmount">{money(total)}</div>
          </div>
          <div
            className={'form-status' + (booking.error ? ' is-visible is-error' : '')}
            id="formStatus"
            role="alert"
            aria-live="assertive"
            tabIndex={-1}
          >
            {booking.error || ''}
          </div>
          <button className="pay-btn" id="payBtn" type="submit" disabled={!canReserve}>
            {buttonLabel}
          </button>
          <div className="pay-note">No payment is collected on this page. We’ll confirm your slot on WhatsApp and share payment details.</div>
          <div className="reward-note">🔗 Stick around after the session — the NOVERSE after-party is real.</div>
        </div>
      </form>
    </div>
  );
}

function FormGroup({ id, label, hint, value, placeholder, type = 'text', error, errorText, onChange, onBlur, disabled, maxLength, autoComplete, inputMode, extraProps = {} }) {
  return (
    <div className={'form-group' + (error ? ' has-error' : '')}>
      <label htmlFor={id}>
        {label}
        {hint ? <span className="optional">{hint}</span> : null}
      </label>
      <input
        className={'form-control' + (error ? ' is-invalid' : '')}
        id={id}
        type={type}
        value={value}
        placeholder={placeholder}
        autoComplete={autoComplete}
        inputMode={inputMode}
        maxLength={maxLength}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        aria-invalid={error ? 'true' : 'false'}
        {...extraProps}
      />
      <div className="field-error">{errorText}</div>
    </div>
  );
}

function FeeBoard({ event, planKey, tierKey, singleTierKey, doubleTierKey }) {
  const plans = [
    { key: 'single', label: '1 Workshop', prices: event.pricing.single, activeTier: singleTierKey || tierKey }
  ];
  if (hasDouble(event)) {
    plans.push({ key: 'double', label: '2 Workshops', prices: event.pricing.double, activeTier: doubleTierKey || tierKey });
  }
  const early = earlyBirdSlots(event);

  return (
    <div className="fee-board" aria-label="Workshop fees">
      <div className="fee-board__head">
        <span className="fee-board__title">Workshop Fees</span>
        <span className="fee-board__rule" />
      </div>
      <div className="fee-board__grid">
        <div className="fee-board__corner" aria-hidden="true" />
        <div className={'fee-col-head' + (tierKey === 'early' ? ' is-active' : '')} data-tier="early">
          <span className="fee-col-head__label">Early Bird</span>
          <span className="fee-col-head__note">First {early} slots</span>
        </div>
        <div className={'fee-col-head' + (tierKey === 'regular' ? ' is-active' : '')} data-tier="regular">
          <span className="fee-col-head__label">Registration</span>
          <span className="fee-col-head__note">After {early} slots</span>
        </div>

        {plans.map((plan) => (
          <div key={plan.key} style={{ display: 'contents' }}>
            <div className={'fee-plan-label' + (planKey === plan.key ? ' is-active' : '')} data-plan={plan.key}>
              {plan.label}
            </div>
            <div
              className={'fee-cell fee-cell--early' + (planKey === plan.key && plan.activeTier === 'early' ? ' is-active' : '')}
              data-plan={plan.key}
              data-tier="early"
            >
              <span className="fee-cell__price">{money(plan.prices.early)}</span>
            </div>
            <div
              className={'fee-cell fee-cell--regular' + (planKey === plan.key && plan.activeTier === 'regular' ? ' is-active' : '')}
              data-plan={plan.key}
              data-tier="regular"
            >
              <span className="fee-cell__price">{money(plan.prices.regular)}</span>
            </div>
          </div>
        ))}
      </div>
      <p className="fee-board__note">
        {event.sessions.length > 1
          ? `First ${early} slots each for Song 1, Song 2, and Both get Early Bird. Remaining slots up to ${totalSlots(event)} are Registration.`
          : `First ${early} slots are Early Bird. Remaining slots up to ${totalSlots(event)} are Registration.`}
      </p>
    </div>
  );
}

function sessionDateLabel(iso) {
  const [year, month, day] = iso.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return day + ' ' + months[month - 1] + ' ' + year;
}

function sessionTimeLabel(session) {
  if (!session.start || !session.end) return '';
  return formatTime(session.start) + ' – ' + formatTime(session.end);
}

function formatTime(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  const ap = h >= 12 ? 'PM' : 'AM';
  return (h % 12 || 12) + ':' + String(m).padStart(2, '0') + ' ' + ap;
}
