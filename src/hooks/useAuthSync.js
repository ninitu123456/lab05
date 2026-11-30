import { useEffect } from 'react';
import { subscribeToAuth, toAuthUser } from '../lib/firebase.js';
import { ActionTypes } from '../context/appReducer.js';

// External-system subscription → legitimate effect; returns unsubscribe as teardown
export function useAuthSync(dispatch) {
  useEffect(
    () => subscribeToAuth((user) => dispatch({ type: ActionTypes.AUTH_CHANGED, payload: toAuthUser(user) })),
    [dispatch],
  );
}