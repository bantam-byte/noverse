import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { EVENTS } from '../data/events';
import { API_URL, IS_STATIC_PREVIEW } from '../utils/env';

export const fetchLiveCounts = createAsyncThunk(
  'events/fetchLiveCounts',
  async (_arg, { rejectWithValue }) => {
    if (IS_STATIC_PREVIEW) return { skipped: true };
    try {
      const res = await fetch(API_URL, {
        headers: { Accept: 'application/json' },
        cache: 'no-store'
      });
      if (!res.ok) return { skipped: true };
      const data = await res.json();
      if (!data || !data.events) return { skipped: true };
      return { events: data.events };
    } catch (err) {
      return rejectWithValue('Live availability could not be loaded.');
    }
  },
  {
    condition: (arg, { getState }) => {
      const { availability } = getState().events;
      if (availability === 'loading') return false;
      if (availability === 'ready' && !(arg && arg.force)) return false;
      return true;
    }
  }
);

const eventsSlice = createSlice({
  name: 'events',
  initialState: {
    items: EVENTS,
    availability: 'idle',
    error: null
  },
  reducers: {
    updateEnrollment(state, action) {
      const { eventId, enrolled, optionCounts } = action.payload;
      const ev = state.items.find((e) => e.id === Number(eventId));
      if (!ev) return;
      if (Number.isFinite(Number(enrolled))) ev.enrolled = Number(enrolled);
      if (optionCounts && typeof optionCounts === 'object') ev.optionCounts = optionCounts;
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchLiveCounts.pending, (state) => {
        state.availability = 'loading';
        state.error = null;
      })
      .addCase(fetchLiveCounts.fulfilled, (state, action) => {
        if (action.payload.skipped) {
          state.availability = 'skipped';
          return;
        }
        state.availability = 'ready';
        const live = action.payload.events;
        state.items.forEach((ev) => {
          const row = live[String(ev.id)];
          if (!row) return;
          if (Number.isFinite(Number(row.enrolled))) ev.enrolled = Number(row.enrolled);
          if (row.optionCounts && typeof row.optionCounts === 'object') ev.optionCounts = row.optionCounts;
        });
      })
      .addCase(fetchLiveCounts.rejected, (state, action) => {
        state.availability = 'error';
        state.error = action.payload || 'Live availability could not be loaded.';
      });
  }
});

export const { updateEnrollment } = eventsSlice.actions;

export const selectEvents = (state) => state.events.items;
export const selectAvailability = (state) => state.events.availability;

export const selectEventById = (state, id) =>
  state.events.items.find((ev) => ev.id === Number(id));

export default eventsSlice.reducer;
