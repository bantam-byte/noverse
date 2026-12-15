import { createSlice } from '@reduxjs/toolkit';

/* The loading mark should play once per browser session. Returning to the
   home page from a workshop goes straight to the grid. */
const uiSlice = createSlice({
  name: 'ui',
  initialState: {
    introSeen: false
  },
  reducers: {
    markIntroSeen(state) {
      state.introSeen = true;
    }
  }
});

export const { markIntroSeen } = uiSlice.actions;
export default uiSlice.reducer;
