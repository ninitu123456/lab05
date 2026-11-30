import { useEffect, useReducer } from 'react';
import { appReducer, initialState } from './appReducer.js';
import { AppStateContext, AppDispatchContext } from './contexts.js';
import { useAuthSync } from '../hooks/useAuthSync.js';

export function AppProvider({ children }) {
  const [state, dispatch] = useReducer(appReducer, initialState);

  // dataset.theme sync: the ONLY place that touches the DOM.
  useEffect(() => {
    document.documentElement.dataset.theme = state.theme;
  }, [state.theme]);

  // Firebase auth → reducer (single app-wide listener, unsubscribed on unmount)
  useAuthSync(dispatch);

  return (
    <AppStateContext.Provider value={state}>
      <AppDispatchContext.Provider value={dispatch}>
        {children}
      </AppDispatchContext.Provider>
    </AppStateContext.Provider>
  );
}