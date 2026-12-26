import { create } from "zustand";
import { errorMessage } from "../domain/errors";
import {
  momentService,
  type CreateMomentInput,
  type MomentEntry,
  type MomentFilter,
  type UpdateMomentInput,
} from "../services/momentService";
import type { Moment, Tag } from "../types";

interface MomentState {
  entries: MomentEntry[];
  tags: Tag[];
  filter: MomentFilter;
  loading: boolean;
  loaded: boolean;
  error: string | null;
  /** 加载列表；不传 filter 时重置筛选条件 */
  load: (filter?: MomentFilter) => Promise<void>;
  setFilter: (filter: MomentFilter) => Promise<void>;
  refresh: () => Promise<void>;
  refreshTags: () => Promise<void>;
  createMoment: (input: CreateMomentInput) => Promise<Moment>;
  updateMoment: (id: string, input: UpdateMomentInput) => Promise<Moment>;
  deleteMoment: (id: string) => Promise<void>;
}

export const useMomentStore = create<MomentState>((set, get) => ({
  entries: [],
  tags: [],
  filter: {},
  loading: false,
  loaded: false,
  error: null,

  load: async (filter) => {
    const nextFilter = filter ?? {};
    set({ loading: true, error: null, filter: nextFilter });
    try {
      const [entries, tags] = await Promise.all([
        momentService.getMomentEntries(nextFilter),
        momentService.getTags(),
      ]);
      set({ entries, tags, loading: false, loaded: true });
    } catch (error) {
      set({ loading: false, error: errorMessage(error) });
    }
  },

  setFilter: async (filter) => {
    set({ filter, loading: true, error: null });
    try {
      const entries = await momentService.getMomentEntries(filter);
      set({ entries, loading: false });
    } catch (error) {
      set({ loading: false, error: errorMessage(error) });
    }
  },

  refresh: async () => {
    try {
      const [entries, tags] = await Promise.all([
        momentService.getMomentEntries(get().filter),
        momentService.getTags(),
      ]);
      set({ entries, tags, loaded: true, error: null });
    } catch (error) {
      set({ error: errorMessage(error) });
      throw error;
    }
  },

  refreshTags: async () => {
    try {
      const tags = await momentService.getTags();
      set({ tags });
    } catch (error) {
      set({ error: errorMessage(error) });
    }
  },

  createMoment: async (input) => {
    const moment = await momentService.createMoment(input);
    await get().refresh();
    return moment;
  },

  updateMoment: async (id, input) => {
    const moment = await momentService.updateMoment(id, input);
    await get().refresh();
    return moment;
  },

  deleteMoment: async (id) => {
    await momentService.deleteMoment(id);
    await get().refresh();
  },
}));
