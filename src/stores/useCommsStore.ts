import { create } from 'zustand';
import {
  CampaignGlobalState,
  CommsProposal,
  CommsThread,
  LongTermMemoryEntry,
  NpcContact,
} from '@/types/comms';

export interface LocalLlmStatus {
  status: 'stopped' | 'starting' | 'running' | 'error';
  isLocal: boolean;
  baseUrl: string;
  model: string;
  pid: number | null;
  managedByCodak: boolean;
  startedAt: string | null;
  lastError: string | null;
}

interface CommsStoreState {
  npcs: NpcContact[];
  selectedNpcId: string | null;
  activeThread: CommsThread | null;
  activeLtm: LongTermMemoryEntry[];
  campaign: CampaignGlobalState | null;
  proposals: CommsProposal[];
  isLoading: boolean;
  isSending: boolean;
  error: string | null;
  dryRunMode: boolean;
  llmStatus: LocalLlmStatus | null;
  isLlmBusy: boolean;
  setDryRunMode: (val: boolean) => void;
  fetchLlmStatus: () => Promise<void>;
  startLocalLlm: () => Promise<void>;
  stopLocalLlm: () => Promise<void>;
  fetchNpcs: () => Promise<void>;
  selectNpc: (npcId: string) => Promise<void>;
  sendMessage: (message: string, characterName?: string) => Promise<void>;
  saveNpc: (npc: NpcContact) => Promise<boolean>;
  deleteNpc: (npcId: string) => Promise<boolean>;
  saveCampaign: (campaign: CampaignGlobalState) => Promise<boolean>;
  resetCurrentThread: () => Promise<void>;
  resolveProposal: (proposalId: string, status: 'approved' | 'rejected') => Promise<void>;
  clearError: () => void;
}

export const useCommsStore = create<CommsStoreState>((set, get) => ({
  npcs: [],
  selectedNpcId: null,
  activeThread: null,
  activeLtm: [],
  campaign: null,
  proposals: [],
  isLoading: false,
  isSending: false,
  error: null,
  dryRunMode: false,
  llmStatus: null,
  isLlmBusy: false,

  setDryRunMode: (val) => set({ dryRunMode: val }),
  clearError: () => set({ error: null }),

  fetchLlmStatus: async () => {
    try {
      const res = await fetch('/api/comms/llm', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as LocalLlmStatus;
      set({ llmStatus: data });
    } catch {
      // ignore transient poll errors
    }
  },

  startLocalLlm: async () => {
    set({ isLlmBusy: true, error: null });
    const prev = get().llmStatus;
    if (prev) set({ llmStatus: { ...prev, status: 'starting', lastError: null } });
    try {
      const res = await fetch('/api/comms/llm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'start' }),
      });
      const data = await res.json();
      if (data.snapshot) set({ llmStatus: data.snapshot });
      if (!res.ok) throw new Error(data.error || 'Erro ao iniciar Qwen local');
    } catch (err: unknown) {
      set({ error: err instanceof Error ? err.message : 'Erro ao iniciar Qwen local' });
    } finally {
      set({ isLlmBusy: false });
      await get().fetchLlmStatus();
    }
  },

  stopLocalLlm: async () => {
    set({ isLlmBusy: true, error: null });
    try {
      const res = await fetch('/api/comms/llm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'stop' }),
      });
      const data = await res.json();
      if (data.snapshot) set({ llmStatus: data.snapshot });
      if (!res.ok) throw new Error(data.error || 'Erro ao parar Qwen local');
    } catch (err: unknown) {
      set({ error: err instanceof Error ? err.message : 'Erro ao parar Qwen local' });
    } finally {
      set({ isLlmBusy: false });
      await get().fetchLlmStatus();
    }
  },

  fetchNpcs: async () => {
    set({ isLoading: true, error: null });
    try {
      const res = await fetch('/api/comms/npcs');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao carregar contatos');

      const npcs: NpcContact[] = data.npcs || [];
      const currentSelected = get().selectedNpcId;
      const nextSelected =
        currentSelected && npcs.some((n) => n.id === currentSelected)
          ? currentSelected
          : npcs[0]?.id || null;

      set({
        npcs,
        campaign: data.campaign || null,
        proposals: data.proposals || [],
        selectedNpcId: nextSelected,
        isLoading: false,
      });

      if (nextSelected) {
        await get().selectNpc(nextSelected);
      }
    } catch (err: unknown) {
      set({
        isLoading: false,
        error: err instanceof Error ? err.message : 'Erro ao carregar contatos',
      });
    }
  },

  selectNpc: async (npcId: string) => {
    set({ selectedNpcId: npcId, error: null });
    try {
      const res = await fetch(`/api/comms/chat?npcId=${encodeURIComponent(npcId)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao carregar canal');
      set({
        activeThread: data.thread || null,
        activeLtm: data.ltm || [],
      });
    } catch (err: unknown) {
      set({
        error: err instanceof Error ? err.message : 'Erro ao carregar canal',
      });
    }
  },

  sendMessage: async (message: string, characterName?: string) => {
    const npcId = get().selectedNpcId;
    if (!npcId || !message.trim()) return;
    const dryRun = get().dryRunMode;
    const prevLlm = get().llmStatus;
    set({
      isSending: true,
      error: null,
      ...( !dryRun && prevLlm && prevLlm.isLocal && prevLlm.status === 'stopped'
        ? { llmStatus: { ...prevLlm, status: 'starting', lastError: null } }
        : {}),
    });
    try {
      const res = await fetch('/api/comms/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          npcId,
          message,
          characterName,
          dryRun,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao enviar transmissao');
      set({
        activeThread: data.thread,
        activeLtm: data.ltm || get().activeLtm,
        proposals: data.proposals || get().proposals,
        isSending: false,
      });
    } catch (err: unknown) {
      set({
        isSending: false,
        error: err instanceof Error ? err.message : 'Erro ao enviar transmissao',
      });
    } finally {
      if (!dryRun) {
        void get().fetchLlmStatus();
      }
    }
  },

  saveNpc: async (npc: NpcContact) => {
    try {
      const res = await fetch('/api/comms/npcs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ npc }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar contato');
      await get().fetchNpcs();
      return true;
    } catch (err: unknown) {
      set({ error: err instanceof Error ? err.message : 'Erro ao salvar contato' });
      return false;
    }
  },

  deleteNpc: async (npcId: string) => {
    try {
      const res = await fetch(`/api/comms/npcs?id=${encodeURIComponent(npcId)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Erro ao remover contato');
      await get().fetchNpcs();
      return true;
    } catch (err: unknown) {
      set({ error: err instanceof Error ? err.message : 'Erro ao remover contato' });
      return false;
    }
  },

  saveCampaign: async (campaign: CampaignGlobalState) => {
    try {
      const res = await fetch('/api/comms/npcs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ campaign }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar estado global');
      set({ campaign: data.campaign });
      return true;
    } catch (err: unknown) {
      set({ error: err instanceof Error ? err.message : 'Erro ao salvar estado global' });
      return false;
    }
  },

  resetCurrentThread: async () => {
    const thread = get().activeThread;
    const npcId = get().selectedNpcId;
    if (!thread || !npcId) return;
    try {
      const res = await fetch(`/api/comms/chat?threadId=${encodeURIComponent(thread.threadId)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Erro ao limpar canal');
      await get().selectNpc(npcId);
    } catch (err: unknown) {
      set({ error: err instanceof Error ? err.message : 'Erro ao limpar canal' });
    }
  },

  resolveProposal: async (proposalId: string, status: 'approved' | 'rejected') => {
    try {
      const res = await fetch('/api/comms/proposals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proposalId, status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao atualizar proposta');
      set({ proposals: data.proposals || [] });
      const npcId = get().selectedNpcId;
      if (npcId) await get().selectNpc(npcId);
    } catch (err: unknown) {
      set({ error: err instanceof Error ? err.message : 'Erro ao atualizar proposta' });
    }
  },
}));
