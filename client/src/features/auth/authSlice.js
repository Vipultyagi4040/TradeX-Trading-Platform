import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  accessToken: null,
  user: null,
  bootstrapped: false,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setCredentials(state, action) {
      if (action.payload.accessToken !== undefined) {
        state.accessToken = action.payload.accessToken;
      }
      if (action.payload.user !== undefined) {
        state.user = action.payload.user;
      }
      state.bootstrapped = true;
    },
    setUser(state, action) {
      state.user = action.payload;
    },
    setBootstrapped(state, action) {
      state.bootstrapped = Boolean(action.payload);
    },
    clearCredentials(state) {
      state.accessToken = null;
      state.user = null;
      state.bootstrapped = true;
    },
  },
});

export const { setCredentials, setUser, setBootstrapped, clearCredentials } = authSlice.actions;
export default authSlice.reducer;
