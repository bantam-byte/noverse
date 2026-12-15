import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { pricingFor, totalSlots } from '../data/events';
import { API_URL, IS_STATIC_PREVIEW } from '../utils/env';
import { makeReference, validateFields } from '../utils/booking';
import { updateEnrollment } from './eventsSlice';

const emptyFields = {
  name: '',
  email: '',
  phone: '',
  instagram: '',
  website: ''
};

/* Server owns the tier + amount; this thunk only prepares and sends the
   booking, then stores the authoritative result for the pass screen. */
export const submitRegistration = createAsyncThunk(
  'booking/submitRegistration',
  async (_arg, { getState, dispatch, rejectWithValue }) => {
    const { booking, events } = getState();
    const event = events.items.find((ev) => ev.id === booking.eventId);
    if (!event) return rejectWithValue('That workshop is no longer available.');

    const fieldErrors = validateFields(booking.fields);
    if (Object.keys(fieldErrors).length) {
      return rejectWithValue('Please check the highlighted fields and try again.');
    }
    if (booking.sessions.length === 0) {
      return rejectWithValue('Select at least one workshop to continue.');
    }
    if (!booking.termsAccepted) {
      return rejectWithValue('Please accept the Terms & Conditions to continue.');
    }
    if (Number(event.enrolled || 0) >= totalSlots(event)) {
      return rejectWithValue('All slots for this event are full.');
    }

    const submitted = {
      fields: { ...booking.fields },
      sessions: [...booking.sessions],
      eventId: event.id
    };
    const quote = pricingFor(event, submitted.sessions);

    const payload = {
      eventId: event.id,
      name: submitted.fields.name.trim(),
      email: submitted.fields.email.trim(),
      phone: submitted.fields.phone.replace(/\D/g, ''),
      instagram: submitted.fields.instagram.trim(),
      sessions: submitted.sessions,
      termsAccepted: true,
      website: submitted.fields.website
    };

    /* Static local preview has no Functions; keep the full flow testable
       without firing a request that would log a 404 in the console. */
    if (IS_STATIC_PREVIEW) {
      return {
        ok: true,
        localDemo: true,
        reference: makeReference(),
        tier: quote.tier,
        label: quote.label,
        amount: quote.amount,
        plan: quote.planLabel,
        enrolled: Number(event.enrolled || 0) + 1,
        submitted
      };
    }

    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload)
      });

      let data = null;
      try {
        data = await res.json();
      } catch (err) {
        data = null;
      }

      if (!res.ok || !data || !data.ok) {
        const detail = data && (data.error || data.message);
        throw new Error(detail || 'We could not save your registration right now.');
      }

      if (Number.isFinite(Number(data.enrolled))) {
        dispatch(updateEnrollment({
          eventId: event.id,
          enrolled: Number(data.enrolled),
          optionCounts: data.optionCounts
        }));
      }

      /* Also record the booking in Netlify Forms so registrations are visible
         and exportable from the Netlify dashboard alongside payment proofs. */
      try {
        const sessionLabels = event.sessions
          .filter((s) => submitted.sessions.includes(s.id))
          .map((s) => s.name)
          .join(' + ');
        const formBody = new URLSearchParams({
          'form-name': 'registrations',
          'bot-field': '',
          reference: String(data.reference || ''),
          name: payload.name,
          email: payload.email,
          phone: payload.phone,
          instagram: payload.instagram,
          eventId: String(event.id),
          eventTitle: event.title,
          sessions: sessionLabels,
          tier: String(data.label || ''),
          amount: String(data.amount != null ? data.amount : '')
        }).toString();
        await fetch('/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: formBody
        });
      } catch {
        /* Non-blocking: booking is already saved in the server store. */
      }

      return { ...data, localDemo: false, submitted };
    } catch (err) {
      return rejectWithValue(err && err.message ? err.message : 'We could not save your registration right now.');
    }
  }
);

const bookingSlice = createSlice({
  name: 'booking',
  initialState: {
    eventId: null,
    sessions: [],
    fields: emptyFields,
    touched: {},
    attempted: false,
    termsAccepted: false,
    status: 'idle',
    error: null,
    result: null
  },
  reducers: {
    startBooking(state, action) {
      const { eventId, defaultSessions } = action.payload;
      state.eventId = eventId;
      state.sessions = defaultSessions || [];
      state.fields = { ...emptyFields };
      state.touched = {};
      state.attempted = false;
      state.termsAccepted = false;
      state.status = 'idle';
      state.error = null;
      state.result = null;
    },
    toggleSession(state, action) {
      const id = action.payload;
      if (state.sessions.includes(id)) {
        state.sessions = state.sessions.filter((s) => s !== id);
      } else {
        state.sessions.push(id);
      }
      state.error = null;
    },
    setSessions(state, action) {
      state.sessions = action.payload;
      state.error = null;
    },
    setField(state, action) {
      const { key, value } = action.payload;
      state.fields[key] = value;
      state.error = null;
    },
    touchField(state, action) {
      state.touched[action.payload] = true;
    },
    setTerms(state, action) {
      state.termsAccepted = action.payload;
      state.error = null;
    },
    clearError(state) {
      state.error = null;
      state.status = 'idle';
    },
    resetForm(state, action) {
      state.sessions = action.payload && action.payload.defaultSessions ? action.payload.defaultSessions : [];
      state.fields = { ...emptyFields };
      state.touched = {};
      state.attempted = false;
      state.termsAccepted = false;
      state.status = 'idle';
      state.error = null;
      state.result = null;
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(submitRegistration.pending, (state) => {
        state.status = 'submitting';
        state.error = null;
        state.attempted = true;
      })
      .addCase(submitRegistration.fulfilled, (state, action) => {
        state.status = 'succeeded';
        state.result = action.payload;
        state.error = null;
      })
      .addCase(submitRegistration.rejected, (state, action) => {
        state.status = 'failed';
        state.error = action.payload || 'We could not save your registration right now.';
      });
  }
});

export const {
  startBooking,
  toggleSession,
  setSessions,
  setField,
  touchField,
  setTerms,
  clearError,
  resetForm
} = bookingSlice.actions;

export const selectBooking = (state) => state.booking;
export const selectResult = (state) => state.booking.result;

export default bookingSlice.reducer;
