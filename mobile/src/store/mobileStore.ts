import { create } from "zustand";

export type MobileRole = "doctor" | "tech" | "nurse" | "patient";
export type AuthMode = "real" | "demo";

export interface MobileState {
  isOnline: boolean;
  authToken: string | null;
  isAuthenticated: boolean;
  currentRole: MobileRole | null;
  authMode: AuthMode | null;
  userName: string | null;
  userRole: string | null;
  unreadNotifications: number;
  darkMode: boolean;
}

export interface MobileSession {
  token: string | null;
  role: MobileRole;
  userRole: string;
  userName: string;
  mode: AuthMode;
}

export interface MobileActions {
  setOnline: (online: boolean) => void;
  setAuthToken: (token: string | null) => void;
  setCurrentRole: (role: MobileState["currentRole"]) => void;
  setSession: (session: MobileSession) => void;
  setUnreadNotifications: (count: number) => void;
  toggleDarkMode: () => void;
  logout: () => void;
}

export type MobileStore = MobileState & MobileActions;

const initialState: MobileState = {
  isOnline: typeof navigator !== "undefined" ? navigator.onLine : true,
  authToken: null,
  isAuthenticated: false,
  currentRole: null,
  authMode: null,
  userName: null,
  userRole: null,
  unreadNotifications: 0,
  darkMode: false,
};

export const useMobileStore = create<MobileStore>((set) => ({
  ...initialState,
  setOnline: (online) => set({ isOnline: online }),
  setAuthToken: (token) => set({ authToken: token, isAuthenticated: !!token }),
  setCurrentRole: (role) => set({ currentRole: role }),
  setSession: (session) =>
    set({
      authToken: session.token,
      isAuthenticated: true,
      currentRole: session.role,
      authMode: session.mode,
      userName: session.userName,
      userRole: session.userRole,
    }),
  setUnreadNotifications: (count) => set({ unreadNotifications: count }),
  toggleDarkMode: () => set((state) => ({ darkMode: !state.darkMode })),
  logout: () =>
    set({
      authToken: null,
      isAuthenticated: false,
      currentRole: null,
      authMode: null,
      userName: null,
      userRole: null,
    }),
}));
