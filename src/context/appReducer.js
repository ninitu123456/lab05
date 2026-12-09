// Pure reducer — Lab 5 Exercises 0.1–3.2, Sprint 2, Homework 1 & 2
// Rules: no fetch, no DOM, no localStorage, no mutation. Same input → same output.

export const ActionTypes = Object.freeze({
  // Exercise 0.1
  TOGGLE_THEME: 'theme/toggled',
  SET_THEME: 'theme/set',
  SET_ACTIVE_TAB: 'tab/set',
  // Exercise 0.2
  EVIDENCE_LOAD_START: 'evidence/loadStart',
  EVIDENCE_LOAD_SUCCESS: 'evidence/loadSuccess',
  EVIDENCE_LOAD_FAILURE: 'evidence/loadFailure',
  SET_FILTER_TAG: 'evidence/filterTagSet',
  SET_PAGE: 'evidence/pageSet',
  SET_PAGE_SIZE: 'evidence/pageSizeSet',
  SET_FILTER_PLAYER: 'evidence/filterPlayerSet', // Homework 1
  SET_FILTER_STAGE: 'evidence/filterStageSet', // Homework 1
  // Exercise 1.1
  REELS_LOAD_START: 'reels/loadStart',
  REELS_LOAD_SUCCESS: 'reels/loadSuccess',
  REELS_LOAD_FAILURE: 'reels/loadFailure',
  // Sprint 2
  REEL_ENDORSED: 'reels/endorsed',
  // Exercise 2.1
  AUTH_CHANGED: 'auth/changed',
  CHAT_SET_ROOM: 'chat/roomSet',
  CHAT_CONNECTION_CHANGED: 'chat/connectionChanged',
  APPEND_MESSAGE: 'chat/messageAppended',
  // Exercise 2.2
  CHAT_HISTORY_LOADED: 'chat/historyLoaded',
  // Homework 2
  APPEAL_DRAFT_STAGED: 'appeal/draftStaged',
  APPEAL_DRAFT_CLEARED: 'appeal/draftCleared',
});

export const THEMES = Object.freeze(['dark', 'light']);
export const TABS = Object.freeze(['reels', 'evidence', 'chat']);
export const PAGE_SIZES = Object.freeze([3, 6, 9, 12]);
export const CHAT_ROOMS = Object.freeze(['appeal', 'telemetry']);
export const MAX_CHAT_MESSAGES = 200;

export const initialState = Object.freeze({
  // Exercise 0.1
  theme: 'dark',
  activeTab: 'reels',
  // Exercise 0.2 — legacy React 8 bug fix: arrays start as [], never useState('')
  evidenceList: [],
  evidenceStatus: 'idle', // 'idle' | 'loading' | 'success' | 'error'
  evidenceError: null,
  filterTag: '', // '' = all tags
  filterPlayer: '', // Homework 1: '' = all players
  filterStage: '', // Homework 1: '' = all tournament stages
  currentPage: 1,
  pageSize: 6,
  // Exercise 1.1
  reelList: [],
  reelStatus: 'idle', // 'idle' | 'loading' | 'success' | 'error'
  reelError: null,
  // Exercise 2.1 — serializable user snapshot (never the Firebase User object)
  authStatus: 'checking', // 'checking' | 'signedIn' | 'signedOut'
  authUser: null, // { uid, displayName, photoURL, isAnonymous }
  chatRoomId: 'appeal',
  chatConnection: 'idle', // Pusher states: 'initialized' | 'connecting' | 'connected' | 'unavailable' | 'failed' | 'disconnected'
  chatMessages: [],
  // Homework 2 — agent-staged appeal draft awaiting human action
  appealDraft: null, // { id, reelId, player, title, text, stagedAt }
});

const isPositiveInt = (n) => Number.isInteger(n) && n > 0;

export function appReducer(state, action) {
  switch (action.type) {
    case ActionTypes.TOGGLE_THEME:
      // Legacy bug fix: theme derived from STATE, not read/mutated from document.dataset
      return { ...state, theme: state.theme === 'dark' ? 'light' : 'dark' };

    case ActionTypes.SET_THEME:
      if (!THEMES.includes(action.payload) || action.payload === state.theme) return state;
      return { ...state, theme: action.payload };

    case ActionTypes.SET_ACTIVE_TAB:
      // Same tab or invalid tab → return the SAME reference → React bails out, zero re-render
      if (!TABS.includes(action.payload) || action.payload === state.activeTab) return state;
      return { ...state, activeTab: action.payload };

    case ActionTypes.EVIDENCE_LOAD_START:
      return { ...state, evidenceStatus: 'loading', evidenceError: null };

    case ActionTypes.EVIDENCE_LOAD_SUCCESS:
      if (!Array.isArray(action.payload)) return state;
      return { ...state, evidenceList: action.payload, evidenceStatus: 'success', evidenceError: null };

    case ActionTypes.EVIDENCE_LOAD_FAILURE:
      return { ...state, evidenceStatus: 'error', evidenceError: String(action.payload ?? 'Unknown error') };

    case ActionTypes.SET_FILTER_TAG:
      if (typeof action.payload !== 'string' || action.payload === state.filterTag) return state;
      // New filter → back to page 1 (handled here, NOT in a useEffect)
      return { ...state, filterTag: action.payload, currentPage: 1 };

    case ActionTypes.SET_FILTER_PLAYER:
      if (typeof action.payload !== 'string' || action.payload === state.filterPlayer) return state;
      return { ...state, filterPlayer: action.payload, currentPage: 1 };

    case ActionTypes.SET_FILTER_STAGE:
      if (typeof action.payload !== 'string' || action.payload === state.filterStage) return state;
      return { ...state, filterStage: action.payload, currentPage: 1 };

    case ActionTypes.SET_PAGE:
      if (!isPositiveInt(action.payload) || action.payload === state.currentPage) return state;
      return { ...state, currentPage: action.payload };

    case ActionTypes.SET_PAGE_SIZE:
      if (!PAGE_SIZES.includes(action.payload) || action.payload === state.pageSize) return state;
      return { ...state, pageSize: action.payload, currentPage: 1 };

    case ActionTypes.REELS_LOAD_START:
      return { ...state, reelStatus: 'loading', reelError: null };

    case ActionTypes.REELS_LOAD_SUCCESS:
      if (!Array.isArray(action.payload)) return state;
      return { ...state, reelList: action.payload, reelStatus: 'success', reelError: null };

    case ActionTypes.REELS_LOAD_FAILURE:
      return { ...state, reelStatus: 'error', reelError: String(action.payload ?? 'Unknown error') };

    case ActionTypes.REEL_ENDORSED: {
      const { _id, endorsements } = action.payload ?? {};
      if (!_id || !Number.isInteger(endorsements)) return state;
      let changed = false;
      const reelList = state.reelList.map((reel) => {
        // Out-of-order responses: only ever move the counter FORWARD
        if (reel._id !== _id || endorsements <= reel.endorsements) return reel;
        changed = true;
        return { ...reel, endorsements };
      });
      return changed ? { ...state, reelList } : state;
    }

    case ActionTypes.AUTH_CHANGED: {
      const user = action.payload ?? null;
      if (state.authUser?.uid === user?.uid && state.authStatus !== 'checking') return state;
      return { ...state, authUser: user, authStatus: user ? 'signedIn' : 'signedOut' };
    }

    case ActionTypes.CHAT_SET_ROOM:
      if (!CHAT_ROOMS.includes(action.payload) || action.payload === state.chatRoomId) return state;
      // New room → fresh message list (messages never leak across rooms)
      return { ...state, chatRoomId: action.payload, chatMessages: [] };

    case ActionTypes.CHAT_CONNECTION_CHANGED:
      if (typeof action.payload !== 'string' || action.payload === state.chatConnection) return state;
      return { ...state, chatConnection: action.payload };

    case ActionTypes.APPEND_MESSAGE: {
      const msg = action.payload;
      if (!msg?._id || typeof msg.text !== 'string') return state;
      if (msg.roomId && msg.roomId !== state.chatRoomId) return state; // late frame from old room
      if (state.chatMessages.some((m) => m._id === msg._id)) return state; // duplicate delivery
      return { ...state, chatMessages: [...state.chatMessages, msg].slice(-MAX_CHAT_MESSAGES) };
    }

    case ActionTypes.CHAT_HISTORY_LOADED: {
      const { roomId, messages } = action.payload ?? {};
      if (roomId !== state.chatRoomId || !Array.isArray(messages)) return state;
      // Merge history + live frames that arrived first; dedupe by _id; chronological order
      const byId = new Map();
      for (const m of [...messages, ...state.chatMessages]) {
        if (m?._id && typeof m.text === 'string') byId.set(String(m._id), { ...m, _id: String(m._id), roomId });
      }
      const merged = [...byId.values()]
        .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
        .slice(-MAX_CHAT_MESSAGES);
      return { ...state, chatMessages: merged };
    }

    case ActionTypes.APPEAL_DRAFT_STAGED: {
      const d = action.payload;
      if (!d?.id || typeof d.text !== 'string') return state;
      return { ...state, appealDraft: d };
    }

    case ActionTypes.APPEAL_DRAFT_CLEARED:
      return state.appealDraft === null ? state : { ...state, appealDraft: null };

    default:
      throw new Error(`appReducer: unknown action type "${action.type}"`);
  }
}