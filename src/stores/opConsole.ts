import { create } from "zustand";
import { persist } from "zustand/middleware";

interface OpConsoleState {
  /** Op ids pinned in the experiment driver's operation console, top to bottom. */
  pinned: string[];
  setPinned: (ids: string[]) => void;
}

/**
 * Kept in this browser (localStorage): which ops an operator keeps on screen
 * is a per-station layout preference, like the dashboard's own, not driver
 * state another console should see.
 */
const useOpConsoleStore = create<OpConsoleState>()(
  persist(
    (set) => ({
      pinned: [],
      setPinned: (ids) => set({ pinned: ids }),
    }),
    {
      name: "lumi-op-console",
      version: 1,
      // v1: set_pressure became set_pressure_setpoint (contract 18fe15180d135bf5);
      // keep the pin rather than let the unknown id drop it.
      migrate: (persisted, version) => {
        const state = persisted as OpConsoleState;
        if (version < 1) {
          state.pinned = (state.pinned ?? []).map((id) => (id === "set_pressure" ? "set_pressure_setpoint" : id));
        }
        return state;
      },
    }
  )
);

export default useOpConsoleStore;
