import { createSlice } from '@reduxjs/toolkit';

let nextToastId = 1;

const toastSlice = createSlice({
  name: 'toast',
  initialState: {
    items: [],
  },
  reducers: {
    addToast: {
      reducer(state, action) {
        state.items.push(action.payload);
        if (state.items.length > 5) {
          state.items.shift();
        }
      },
      prepare({ type = 'info', title, message }) {
        const id = nextToastId;
        nextToastId += 1;
        return { payload: { id, type, title, message } };
      },
    },
    dismissToast(state, action) {
      state.items = state.items.filter((t) => t.id !== action.payload);
    },
  },
});

export const { addToast, dismissToast } = toastSlice.actions;
export default toastSlice.reducer;
