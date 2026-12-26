import { create } from "zustand";
import { errorMessage } from "../domain/errors";
import { collectionService } from "../services/collectionService";
import type { CollectibleTemplate, UnlockRule, UserCollectible } from "../types";

interface CollectionState {
  templates: CollectibleTemplate[];
  owned: UserCollectible[];
  rules: UnlockRule[];
  loading: boolean;
  loaded: boolean;
  error: string | null;
  load: () => Promise<void>;
  refreshOwned: () => Promise<void>;
}

export const useCollectionStore = create<CollectionState>((set, get) => ({
  templates: [],
  owned: [],
  rules: [],
  loading: false,
  loaded: false,
  error: null,

  load: async () => {
    set({ loading: true, error: null });
    try {
      const [templates, owned, rules] = await Promise.all([
        collectionService.getTemplates(),
        collectionService.getUserCollectibles(),
        collectionService.getRules(),
      ]);
      set({ templates, owned, rules, loading: false, loaded: true });
    } catch (error) {
      set({ loading: false, error: errorMessage(error) });
    }
  },

  refreshOwned: async () => {
    try {
      const [owned, templates, rules] = await Promise.all([
        collectionService.getUserCollectibles(),
        get().templates.length ? Promise.resolve(get().templates) : collectionService.getTemplates(),
        get().rules.length ? Promise.resolve(get().rules) : collectionService.getRules(),
      ]);
      set({ owned, templates, rules, loaded: true, error: null });
    } catch (error) {
      set({ error: errorMessage(error) });
    }
  },
}));
