import { configureStore } from '@reduxjs/toolkit';
import events from './eventsSlice';
import booking from './bookingSlice';
import ui from './uiSlice';

export const store = configureStore({
  reducer: { events, booking, ui }
});
