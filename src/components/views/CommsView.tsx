'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Radio,
  Send,
  Shield,
  Lock,
  Unlock,
  Cpu,
  RefreshCw,
  Plus,
  Check,
  X,
  AlertTriangle,
  Brain,
  Sliders,
  Activity,
  Trash2,
  Save,
  Power,
  Square,
} from 'lucide-react';
import { useCommsStore } from '@/stores/useCommsStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { useCharacterStore } from '@/stores/useCharacterStore';
import { tacticalAudio } from '@/lib/audio';
import {
  DramaticPhase,
  DriveKey,
  EkmanEmotion,
  NpcContact,
} from '@/types/comms';

const DRIVE_LABELS: Record<DriveKey, string> = {
  artha: 'Artha (Ganho Material)',
  kama: 'Kama (Prazer/Prestígio)',
  dharma: 'Dharma (Dever/Ordem)',
  moksha: 'Moksha (Ideal/Espiritual)',
};

const EMOTION_LABELS: Record<EkmanEmotion, string> = {
  anger: 'Raiva',
  disgust: 'Aversão',
  fear: 'Medo',
  joy: 'Alegria',
  sorrow: 'Tristeza',
  surprise: 'Surpresa',
};

const DRAMATIC_PHASES: DramaticPhase[] = [
  'Exposition',
  'Conflict',
  'Escalation',
  'Climax',
  'Resolution',
];

const STATUS_COLORS: Record<NpcContact['channelStatus'], string> = {
  online: 'var(--color-green-primary)',
  encrypted: 'var(--color-cyan-primary)',
  offline: 'var(--color-red-primary)',
};

type InspectorTab = 'drama' | 'schemas' | 'trace';

export const CommsView: React.FC = () => {
  const { user } = useAuthStore();
  const { characters, activeCharacterId } = useCharacterStore();
  const {
    npcs,
    selectedNpcId,
    activeThread,
    activeLtm,
    campaign,
    proposals,
    isLoading,
    isSending,
    error,
    dryRunMode,
    llmStatus,
    isLlmBusy,
    setDryRunMode,
    fetchLlmStatus,
    startLocalLlm,
    stopLocalLlm,
    fetchNpcs,
    selectNpc,
    sendMessage,
    saveNpc,
    deleteNpc,
    saveCampaign,
    resetCurrentThread,
    resolveProposal,
    clearError,
  } = useCommsStore();

  const isAdmin = user?.role === 'admin';
  const [input, setInput] = useState('');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('drama');
  const [dmDirectiveDraft, setDmDirectiveDraft] = useState('');
  const [newEventDraft, setNewEventDraft] = useState('');
  const [showNewNpcModal, setShowNewNpcModal] = useState(false);
  const [newNpcName, setNewNpcName] = useState('');
  const [newNpcCodename, setNewNpcCodename] = useState('');
  const [newNpcFaction, setNewNpcFaction] = useState('');
  const [newNpcRole, setNewNpcRole] = useState('');
  const [newNpcBio, setNewNpcBio] = useState('');

  const feedEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchNpcs();
    fetchLlmStatus();
    const interval = setInterval(() => {
      fetchLlmStatus();
    }, 8000);
    return () => clearInterval(interval);
  }, [fetchNpcs, fetchLlmStatus]);

  const selectedNpc = useMemo(
    () => npcs.find((n) => n.id === selectedNpcId) || null,
    [npcs, selectedNpcId]
  );

  useEffect(() => {
    if (selectedNpc) {
      setDmDirectiveDraft(selectedNpc.dynamicSchema.dmDirective || '');
    }
  }, [selectedNpc]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeThread?.messages.length]);

  const activeCharName = useMemo(() => {
    const found = characters.find((c) => c.id === activeCharacterId);
    return found?.name || user?.displayName || user?.username || 'Operador';
  }, [characters, activeCharacterId, user]);

  const lastTrace = useMemo(() => {
    if (!activeThread) return null;
    for (let i = activeThread.messages.length - 1; i >= 0; i--) {
      const m = activeThread.messages[i];
      if (m.privateTrace) return m.privateTrace;
    }
    return null;
  }, [activeThread]);

  const pendingProposals = useMemo(
    () => proposals.filter((p) => p.status === 'pending'),
    [proposals]
  );

  const dominantEmotion = useMemo<EkmanEmotion>(() => {
    const emos = activeThread?.currentEmotions || selectedNpc?.behavioralSchema.baseEmotions;
    if (!emos) return 'surprise';
    return (Object.keys(emos) as EkmanEmotion[]).sort((a, b) => emos[b] - emos[a])[0];
  }, [activeThread, selectedNpc]);

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || isSending || !selectedNpc) return;
    const text = input.trim();
    setInput('');
    tacticalAudio.playSelect();
    await sendMessage(text, activeCharName);
  };

  const handleSaveDirective = async () => {
    if (!selectedNpc) return;
    await saveNpc({
      ...selectedNpc,
      dynamicSchema: {
        ...selectedNpc.dynamicSchema,
        dmDirective: dmDirectiveDraft,
      },
    });
    tacticalAudio.playSelect();
  };

  const handleCycleStatus = async (status: NpcContact['channelStatus']) => {
    if (!selectedNpc) return;
    await saveNpc({ ...selectedNpc, channelStatus: status });
    tacticalAudio.playHover();
  };

  const handlePhaseChange = async (phase: DramaticPhase) => {
    if (!selectedNpc) return;
    await saveNpc({
      ...selectedNpc,
      dynamicSchema: { ...selectedNpc.dynamicSchema, dramaticPhase: phase },
    });
  };

  const handleAddGlobalEvent = async () => {
    if (!campaign || !newEventDraft.trim()) return;
    await saveCampaign({
      ...campaign,
      globalEvents: [...campaign.globalEvents, newEventDraft.trim()],
    });
    setNewEventDraft('');
  };

  const handleCreateNpc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNpcName.trim()) return;
    const slug = newNpcName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const initials = newNpcName
      .split(' ')
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

    const npc: NpcContact = {
      id: `npc-${slug || Date.now()}`,
      codename: (newNpcCodename || slug || 'CONTATO').toUpperCase(),
      name: newNpcName.trim(),
      role: newNpcRole.trim() || 'Contato Operacional',
      faction: newNpcFaction.trim() || 'Independente',
      location: 'Setor Desconhecido',
      avatarInitials: initials || 'NP',
      accentColor: '#06b6d4',
      channelStatus: 'online',
      allowedUserIds: [],
      staticSchema: {
        bio: newNpcBio.trim() || 'Contato cadastrado na rede tática.',
        speechStyle: 'Direto e cauteloso.',
        knownFacts: [],
        loreTags: ['Sobrevivencia'],
        secrets: [],
        forbiddenActions: [
          'Nunca conceder itens ou créditos sem aprovação do Mestre.',
        ],
      },
      behavioralSchema: {
        drives: { artha: 50, kama: 40, dharma: 50, moksha: 30 },
        bigFive: {
          agreeableness: 50,
          openness: 50,
          extraversion: 50,
          conscientiousness: 50,
          selfControl: 50,
        },
        baseEmotions: {
          anger: 0.1,
          disgust: 0.1,
          fear: 0.1,
          joy: 0.2,
          sorrow: 0.1,
          surprise: 0.1,
        },
      },
      dynamicSchema: {
        dramaticPhase: 'Exposition',
        activeEvents: [],
        dmDirective: '',
        socialGraph: [],
      },
    };

    const ok = await saveNpc(npc);
    if (ok) {
      setShowNewNpcModal(false);
      setNewNpcName('');
      setNewNpcCodename('');
      setNewNpcFaction('');
      setNewNpcRole('');
      setNewNpcBio('');
    }
  };

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: '275px 1fr 350px',
        width: '100%',
        height: '100%',
        padding: '18px 18px 18px 56px',
        gap: '12px',
        color: 'var(--text-primary)',
        overflow: 'hidden',
      }}
    >
      {/* LEFT COLUMN — CONTACTS DIRECTORY */}
      <aside
        style={{
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--surface-card)',
          border: 'var(--border-subtle)',
          clipPath: 'var(--clip-chamfer-md)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            padding: '12px 14px',
            borderBottom: 'var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'rgba(255,255,255,0.02)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Radio size={15} color="var(--color-cyan-primary)" />
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '11px',
                letterSpacing: '0.12em',
                fontWeight: 700,
              }}
            >
              REDE COMMS // CONTATOS
            </span>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowNewNpcModal(true)}
              title="Novo Contato NPC"
              style={{
                background: 'var(--color-cyan-dim)',
                border: '1px solid rgba(6,182,212,0.4)',
                color: 'var(--color-cyan-primary)',
                padding: '4px 7px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '10px',
                fontFamily: 'var(--font-mono)',
              }}
            >
              <Plus size={12} /> NPC
            </button>
          )}
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {isLoading && npcs.length === 0 && (
            <div style={{ padding: '16px', fontSize: '12px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
              Sintonizando frequências...
            </div>
          )}
          {npcs.map((npc) => {
            const active = npc.id === selectedNpcId;
            return (
              <button
                key={npc.id}
                type="button"
                onClick={() => {
                  tacticalAudio.playSelect();
                  selectNpc(npc.id);
                }}
                style={{
                  textAlign: 'left',
                  padding: '10px',
                  background: active ? 'rgba(6, 182, 212, 0.12)' : 'var(--surface-2)',
                  border: active ? '1px solid rgba(6, 182, 212, 0.5)' : 'var(--border-subtle)',
                  cursor: 'pointer',
                  color: 'var(--text-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  transition: 'var(--transition-fast)',
                }}
              >
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    flexShrink: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontFamily: 'var(--font-mono)',
                    fontWeight: 700,
                    fontSize: '12px',
                    background: `${npc.accentColor}22`,
                    border: `1px solid ${npc.accentColor}88`,
                    color: npc.accentColor,
                    clipPath: 'var(--clip-chamfer-badge)',
                  }}
                >
                  {npc.avatarInitials}
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                    <span
                      style={{
                        fontSize: '12px',
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {npc.name}
                    </span>
                    <span
                      style={{
                        width: '7px',
                        height: '7px',
                        borderRadius: '50%',
                        background: STATUS_COLORS[npc.channelStatus],
                        flexShrink: 0,
                      }}
                    />
                  </div>
                  <div
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: '10px',
                      color: 'var(--text-secondary)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {npc.codename} · {npc.faction}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {campaign && (
          <div
            style={{
              borderTop: 'var(--border-subtle)',
              padding: '10px 12px',
              background: 'rgba(0,0,0,0.25)',
              fontSize: '11px',
            }}
          >
            <div
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '10px',
                color: 'var(--color-amber-primary)',
                marginBottom: '4px',
                letterSpacing: '0.08em',
              }}
            >
              EVENTOS GLOBAIS ({campaign.globalEvents.length})
            </div>
            <div style={{ color: 'var(--text-secondary)', maxHeight: '72px', overflowY: 'auto', lineHeight: 1.4 }}>
              {campaign.globalEvents.slice(-2).map((ev, idx) => (
                <div key={idx} style={{ marginBottom: '4px' }}>• {ev}</div>
              ))}
            </div>
            {isAdmin && (
              <div style={{ display: 'flex', gap: '4px', marginTop: '6px' }}>
                <input
                  value={newEventDraft}
                  onChange={(e) => setNewEventDraft(e.target.value)}
                  placeholder="Novo evento global..."
                  style={{
                    flex: 1,
                    background: 'var(--surface-1)',
                    border: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '10px',
                    padding: '4px 6px',
                    userSelect: 'text',
                  }}
                />
                <button
                  type="button"
                  onClick={handleAddGlobalEvent}
                  style={{
                    background: 'var(--color-amber-dim)',
                    border: '1px solid var(--color-amber-border)',
                    color: 'var(--color-amber-primary)',
                    padding: '4px 7px',
                    cursor: 'pointer',
                    fontSize: '10px',
                  }}
                >
                  +
                </button>
              </div>
            )}
          </div>
        )}
      </aside>

      {/* CENTER COLUMN — ENCRYPTED COMMS TERMINAL */}
      <section
        style={{
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--surface-card)',
          border: 'var(--border-subtle)',
          clipPath: 'var(--clip-chamfer-md)',
          overflow: 'hidden',
        }}
      >
        {/* Channel Header */}
        <header
          style={{
            padding: '12px 16px',
            borderBottom: 'var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            background: 'rgba(255,255,255,0.02)',
          }}
        >
          {selectedNpc ? (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontWeight: 700, fontSize: '14px' }}>{selectedNpc.name}</span>
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '10px',
                    padding: '2px 6px',
                    border: `1px solid ${STATUS_COLORS[selectedNpc.channelStatus]}`,
                    color: STATUS_COLORS[selectedNpc.channelStatus],
                    textTransform: 'uppercase',
                  }}
                >
                  {selectedNpc.channelStatus}
                </span>
              </div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                {selectedNpc.role} // {selectedNpc.location}
              </div>
            </div>
          ) : (
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--text-muted)' }}>
              SELECIONE UM CONTATO
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {isAdmin && llmStatus?.isLocal && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '4px 8px',
                  background: 'var(--surface-2)',
                  border: 'var(--border-subtle)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '10px',
                }}
                title={
                  llmStatus.status === 'running'
                    ? `Qwen local ativo (PID ${llmStatus.pid ?? '?'}) — ${llmStatus.baseUrl}`
                    : 'Qwen local sobe automaticamente ao enviar mensagem no modo LIVE'
                }
              >
                <span
                  style={{
                    width: '7px',
                    height: '7px',
                    borderRadius: '50%',
                    background:
                      llmStatus.status === 'running'
                        ? 'var(--color-green-primary)'
                        : llmStatus.status === 'starting'
                        ? 'var(--color-amber-primary)'
                        : llmStatus.status === 'error'
                        ? 'var(--color-red-primary)'
                        : 'var(--text-muted)',
                  }}
                />
                <span style={{ color: 'var(--text-secondary)' }}>
                  {llmStatus.status === 'running'
                    ? `QWEN ON${llmStatus.pid ? ` #${llmStatus.pid}` : ''}`
                    : llmStatus.status === 'starting'
                    ? 'QWEN SUBINDO...'
                    : llmStatus.status === 'error'
                    ? 'QWEN ERRO'
                    : 'QWEN OFF (AUTO)'}
                </span>
                {llmStatus.status === 'running' || llmStatus.status === 'starting' ? (
                  <button
                    type="button"
                    disabled={isLlmBusy}
                    onClick={() => {
                      tacticalAudio.playSelect();
                      stopLocalLlm();
                    }}
                    title="Parar processo local do Qwen e liberar VRAM"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '2px 6px',
                      background: 'var(--color-red-dim)',
                      border: '1px solid var(--color-red-border)',
                      color: '#fca5a5',
                      cursor: isLlmBusy ? 'wait' : 'pointer',
                      fontFamily: 'var(--font-mono)',
                      fontSize: '9px',
                      fontWeight: 700,
                    }}
                  >
                    <Square size={9} /> PARAR
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isLlmBusy}
                    onClick={() => {
                      tacticalAudio.playSelect();
                      startLocalLlm();
                    }}
                    title="Subir Qwen local agora (também sobe automaticamente ao enviar mensagem)"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '2px 6px',
                      background: 'var(--color-green-dim)',
                      border: '1px solid var(--color-green-border)',
                      color: 'var(--color-green-primary)',
                      cursor: isLlmBusy ? 'wait' : 'pointer',
                      fontFamily: 'var(--font-mono)',
                      fontSize: '9px',
                      fontWeight: 700,
                    }}
                  >
                    <Power size={9} /> SUBIR
                  </button>
                )}
              </div>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={() => setDryRunMode(!dryRunMode)}
                title="Alternar entre Dry-Run Simbólico (sem Qwen) e Qwen Local Live"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '5px 9px',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '10px',
                  cursor: 'pointer',
                  background: dryRunMode ? 'var(--color-amber-dim)' : 'var(--color-green-dim)',
                  border: dryRunMode ? '1px solid var(--color-amber-border)' : '1px solid var(--color-green-border)',
                  color: dryRunMode ? 'var(--color-amber-primary)' : 'var(--color-green-primary)',
                }}
              >
                <Cpu size={12} />
                {dryRunMode ? 'MODO: DRY-RUN SIMBÓLICO' : 'MODO: QWEN LOCAL LIVE'}
              </button>
            )}
            {isAdmin && activeThread && (
              <button
                type="button"
                onClick={resetCurrentThread}
                title="Reiniciar thread STM deste canal"
                style={{
                  background: 'var(--surface-2)',
                  border: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                  padding: '5px 8px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  fontSize: '10px',
                  fontFamily: 'var(--font-mono)',
                }}
              >
                <RefreshCw size={12} /> RESET
              </button>
            )}
          </div>
        </header>

        {error && (
          <div
            style={{
              padding: '8px 14px',
              background: 'var(--color-red-dim)',
              borderBottom: '1px solid var(--color-red-border)',
              color: '#fca5a5',
              fontSize: '11px',
              fontFamily: 'var(--font-mono)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              userSelect: 'text',
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <AlertTriangle size={13} /> {error}
            </span>
            <button
              type="button"
              onClick={clearError}
              style={{ background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer' }}
            >
              <X size={13} />
            </button>
          </div>
        )}

        {/* Messages Feed */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            userSelect: 'text',
          }}
        >
          {(!activeThread || activeThread.messages.length === 0) && selectedNpc && (
            <div
              style={{
                margin: 'auto',
                textAlign: 'center',
                maxWidth: '420px',
                color: 'var(--text-secondary)',
                fontSize: '12px',
                lineHeight: 1.6,
              }}
            >
              <div style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-cyan-primary)', marginBottom: '6px' }}>
                CANAL ABERTO // {selectedNpc.codename}
              </div>
              Inicie a transmissão como <strong>{activeCharName}</strong>. O agente roda via{' '}
              <code>LangGraph</code> (Drives + Big Five + Ekman + Validador).
            </div>
          )}

          {activeThread?.messages.map((msg) => {
            const isPlayer = msg.role === 'player';
            return (
              <div
                key={msg.id}
                style={{
                  alignSelf: isPlayer ? 'flex-end' : 'flex-start',
                  maxWidth: '78%',
                  background: isPlayer ? 'rgba(6, 182, 212, 0.14)' : 'var(--surface-2)',
                  border: isPlayer ? '1px solid rgba(6, 182, 212, 0.4)' : 'var(--border-light)',
                  padding: '10px 13px',
                  clipPath: 'var(--clip-chamfer-sm)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: '12px',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '10px',
                    color: isPlayer ? 'var(--color-cyan-primary)' : selectedNpc?.accentColor || 'var(--color-amber-primary)',
                    marginBottom: '5px',
                  }}
                >
                  <span>{msg.senderName}</span>
                  <span style={{ color: 'var(--text-muted)' }}>
                    {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <div style={{ fontSize: '13px', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                  {msg.content}
                </div>
                {isAdmin && msg.privateTrace && (
                  <div
                    style={{
                      marginTop: '7px',
                      paddingTop: '6px',
                      borderTop: 'var(--border-subtle)',
                      fontFamily: 'var(--font-mono)',
                      fontSize: '10px',
                      color: 'var(--text-secondary)',
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '8px',
                    }}
                  >
                    <span>INTENT: {msg.privateTrace.playerIntent}</span>
                    <span>DRIVE: {msg.privateTrace.dominantDrive}</span>
                    <span>PLAN: {msg.privateTrace.chosenStrategy}</span>
                    <span>EMO: {msg.privateTrace.dominantEmotion}</span>
                    <span
                      style={{
                        color: msg.privateTrace.validatorPassed
                          ? 'var(--color-green-primary)'
                          : 'var(--color-red-primary)',
                      }}
                    >
                      VAL: {msg.privateTrace.validatorPassed ? 'OK' : 'FAIL'}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
          <div ref={feedEndRef} />
        </div>

        {/* Composer */}
        <form
          onSubmit={handleSend}
          style={{
            padding: '12px 14px',
            borderTop: 'var(--border-subtle)',
            display: 'flex',
            gap: '8px',
            background: 'var(--surface-1)',
          }}
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={!selectedNpc || isSending || (selectedNpc.channelStatus === 'offline' && !isAdmin)}
            placeholder={
              selectedNpc?.channelStatus === 'offline' && !isAdmin
                ? 'Canal offline — sinal bloqueado pelo Mestre'
                : `Transmitir para ${selectedNpc?.name || '...'} como ${activeCharName}...`
            }
            style={{
              flex: 1,
              background: 'var(--surface-2)',
              border: 'var(--border-light)',
              color: 'var(--text-primary)',
              padding: '10px 12px',
              fontSize: '12px',
              outline: 'none',
              userSelect: 'text',
            }}
          />
          <button
            type="submit"
            disabled={!selectedNpc || isSending || !input.trim()}
            style={{
              background: 'var(--color-cyan-dim)',
              border: '1px solid rgba(6, 182, 212, 0.5)',
              color: 'var(--color-cyan-primary)',
              padding: '0 16px',
              cursor: isSending ? 'wait' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontFamily: 'var(--font-mono)',
              fontSize: '11px',
              fontWeight: 700,
              clipPath: 'var(--clip-chamfer-badge)',
            }}
          >
            <Send size={13} /> {isSending ? (!dryRunMode && llmStatus?.status === 'starting' ? 'SUBINDO QWEN...' : 'PROCESSANDO...') : 'ENVIAR'}
          </button>
        </form>
      </section>

      {/* RIGHT COLUMN — DOSSIER & ADMIN DRAMA MANAGER / LANGGRAPH INSPECTOR */}
      <aside
        style={{
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--surface-card)',
          border: 'var(--border-subtle)',
          clipPath: 'var(--clip-chamfer-md)',
          overflow: 'hidden',
        }}
      >
        {isAdmin ? (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr 1fr',
              borderBottom: 'var(--border-subtle)',
              background: 'rgba(255,255,255,0.02)',
            }}
          >
            {[
              { id: 'drama' as InspectorTab, label: 'DRAMA', icon: Shield },
              { id: 'schemas' as InspectorTab, label: 'SCHEMAS', icon: Sliders },
              { id: 'trace' as InspectorTab, label: 'TRACE', icon: Activity },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setInspectorTab(id)}
                style={{
                  padding: '10px 6px',
                  background: inspectorTab === id ? 'rgba(239, 68, 68, 0.14)' : 'transparent',
                  border: 'none',
                  borderBottom: inspectorTab === id ? '2px solid var(--color-red-primary)' : '2px solid transparent',
                  color: inspectorTab === id ? 'var(--text-primary)' : 'var(--text-secondary)',
                  cursor: 'pointer',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '10px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '5px',
                }}
              >
                <Icon size={12} /> {label}
              </button>
            ))}
          </div>
        ) : (
          <div
            style={{
              padding: '12px 14px',
              borderBottom: 'var(--border-subtle)',
              fontFamily: 'var(--font-mono)',
              fontSize: '11px',
              letterSpacing: '0.1em',
            }}
          >
            DOSSIÊ DO CONTATO
          </div>
        )}

        <div style={{ flex: 1, overflowY: 'auto', padding: '12px', display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '12px' }}>
          {!selectedNpc && (
            <div style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>Nenhum contato selecionado.</div>
          )}

          {selectedNpc && !isAdmin && (
            <>
              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--text-secondary)' }}>PERFIL</div>
                <p style={{ marginTop: '4px', lineHeight: 1.5, color: 'var(--text-primary)' }}>{selectedNpc.staticSchema.bio}</p>
              </div>
              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--text-secondary)' }}>
                  ESTADO PERCEBIDO
                </div>
                <div style={{ marginTop: '6px', display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-mono)', fontSize: '11px' }}>
                  <span>Humor: {EMOTION_LABELS[dominantEmotion]}</span>
                  <span>Confiança: {activeThread?.trust ?? 0}/100</span>
                </div>
              </div>
            </>
          )}

          {/* ADMIN TAB 1: DRAMA MANAGER & HITL */}
          {selectedNpc && isAdmin && inspectorTab === 'drama' && (
            <>
              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  STATUS DO CANAL & FASE DRAMÁTICA (BAFFA)
                </div>
                <div style={{ display: 'flex', gap: '4px', marginBottom: '8px' }}>
                  {(['online', 'encrypted', 'offline'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => handleCycleStatus(st)}
                      style={{
                        flex: 1,
                        padding: '5px',
                        fontFamily: 'var(--font-mono)',
                        fontSize: '10px',
                        textTransform: 'uppercase',
                        cursor: 'pointer',
                        background: selectedNpc.channelStatus === st ? `${STATUS_COLORS[st]}22` : 'var(--surface-2)',
                        border: selectedNpc.channelStatus === st ? `1px solid ${STATUS_COLORS[st]}` : 'var(--border-subtle)',
                        color: selectedNpc.channelStatus === st ? STATUS_COLORS[st] : 'var(--text-secondary)',
                      }}
                    >
                      {st}
                    </button>
                  ))}
                </div>
                <select
                  value={selectedNpc.dynamicSchema.dramaticPhase}
                  onChange={(e) => handlePhaseChange(e.target.value as DramaticPhase)}
                  style={{
                    width: '100%',
                    background: 'var(--surface-2)',
                    border: 'var(--border-light)',
                    color: 'var(--text-primary)',
                    padding: '6px 8px',
                    fontSize: '11px',
                  }}
                >
                  {DRAMATIC_PHASES.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>

              {/* Invisible DM Directive */}
              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--color-amber-primary)', marginBottom: '4px' }}>
                  INTERVENÇÃO INVISÍVEL (DIRETIVA DO MESTRE)
                </div>
                <textarea
                  rows={3}
                  value={dmDirectiveDraft}
                  onChange={(e) => setDmDirectiveDraft(e.target.value)}
                  placeholder="Ex.: Hoje está apressado e suspeita de um espião em Potsus..."
                  style={{
                    width: '100%',
                    background: 'var(--surface-2)',
                    border: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                    padding: '7px',
                    fontSize: '11px',
                    resize: 'vertical',
                    userSelect: 'text',
                  }}
                />
                <button
                  type="button"
                  onClick={handleSaveDirective}
                  style={{
                    marginTop: '6px',
                    width: '100%',
                    padding: '6px',
                    background: 'var(--color-amber-dim)',
                    border: '1px solid var(--color-amber-border)',
                    color: 'var(--color-amber-primary)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '10px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                  }}
                >
                  <Save size={12} /> SALVAR DIRETIVA OCULTA
                </button>
              </div>

              {/* Secrets Status */}
              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  SEGREDOS TRAVADOS ({selectedNpc.staticSchema.secrets.length})
                </div>
                {selectedNpc.staticSchema.secrets.map((sec) => {
                  const unlocked = activeThread?.unlockedSecretIds.includes(sec.id);
                  return (
                    <div
                      key={sec.id}
                      style={{
                        padding: '8px',
                        background: 'var(--surface-2)',
                        border: unlocked ? '1px solid var(--color-green-border)' : 'var(--border-subtle)',
                        marginBottom: '6px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '11px', fontWeight: 600 }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                          {unlocked ? <Unlock size={12} color="var(--color-green-primary)" /> : <Lock size={12} color="var(--color-red-primary)" />}
                          {sec.title}
                        </span>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--text-muted)' }}>
                          Trust ≥ {sec.minTrust}
                        </span>
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '4px', lineHeight: 1.4 }}>
                        {sec.content}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* HITL Proposals */}
              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--color-red-primary)', marginBottom: '6px' }}>
                  FILA HITL — APROVAÇÃO DO MESTRE ({pendingProposals.length})
                </div>
                {pendingProposals.length === 0 ? (
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Nenhuma aprovação pendente.</div>
                ) : (
                  pendingProposals.map((p) => (
                    <div
                      key={p.id}
                      style={{
                        padding: '8px',
                        background: 'var(--color-red-dim)',
                        border: '1px solid var(--color-red-border)',
                        marginBottom: '6px',
                      }}
                    >
                      <div style={{ fontSize: '11px', lineHeight: 1.4 }}>{p.summary}</div>
                      <div style={{ display: 'flex', gap: '6px', marginTop: '6px' }}>
                        <button
                          type="button"
                          onClick={() => resolveProposal(p.id, 'approved')}
                          style={{
                            flex: 1,
                            padding: '4px',
                            background: 'var(--color-green-dim)',
                            border: '1px solid var(--color-green-border)',
                            color: 'var(--color-green-primary)',
                            cursor: 'pointer',
                            fontSize: '10px',
                            fontFamily: 'var(--font-mono)',
                          }}
                        >
                          <Check size={11} /> APROVAR
                        </button>
                        <button
                          type="button"
                          onClick={() => resolveProposal(p.id, 'rejected')}
                          style={{
                            flex: 1,
                            padding: '4px',
                            background: 'var(--surface-2)',
                            border: 'var(--border-subtle)',
                            color: 'var(--text-secondary)',
                            cursor: 'pointer',
                            fontSize: '10px',
                            fontFamily: 'var(--font-mono)',
                          }}
                        >
                          <X size={11} /> RECUSAR
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* LTM Store */}
              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--color-cyan-primary)', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <Brain size={12} /> MEMÓRIA DE LONGO PRAZO (LTM: {activeLtm.length})
                </div>
                {activeLtm.length === 0 ? (
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Sem memórias persistidas ainda.</div>
                ) : (
                  activeLtm.slice(-5).reverse().map((m) => (
                    <div key={m.id} style={{ fontSize: '10px', color: 'var(--text-secondary)', marginBottom: '5px', fontFamily: 'var(--font-mono)', lineHeight: 1.4 }}>
                      • {m.fact}
                    </div>
                  ))
                )}
              </div>
            </>
          )}

          {/* ADMIN TAB 2: 3 SCHEMAS (FURTADO) */}
          {selectedNpc && isAdmin && inspectorTab === 'schemas' && (
            <>
              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--color-amber-primary)', marginBottom: '6px' }}>
                  DRIVES (FURTADO — OBJETIVO)
                </div>
                {(Object.keys(selectedNpc.behavioralSchema.drives) as DriveKey[]).map((k) => {
                  const val = selectedNpc.behavioralSchema.drives[k];
                  return (
                    <div key={k} style={{ marginBottom: '6px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', fontFamily: 'var(--font-mono)' }}>
                        <span>{DRIVE_LABELS[k]}</span>
                        <span>{val}</span>
                      </div>
                      <div style={{ height: '5px', background: 'var(--surface-3)', marginTop: '2px' }}>
                        <div style={{ width: `${val}%`, height: '100%', background: 'var(--color-amber-primary)' }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--color-cyan-primary)', marginBottom: '6px' }}>
                  BIG FIVE / OCEAN (ATITUDES a1..a5)
                </div>
                {([
                  ['agreeableness', 'a1 Amabilidade (Pleasing)'],
                  ['openness', 'a2 Abertura (Adaptable)'],
                  ['extraversion', 'a3 Extroversão (Outgoing)'],
                  ['conscientiousness', 'a4 Conscienciosidade (Careful)'],
                  ['selfControl', 'a5 Autocontrole (Self-Ctrl)'],
                ] as const).map(([key, label]) => {
                  const val = selectedNpc.behavioralSchema.bigFive[key];
                  return (
                    <div key={key} style={{ marginBottom: '6px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', fontFamily: 'var(--font-mono)' }}>
                        <span>{label}</span>
                        <span>{val}</span>
                      </div>
                      <div style={{ height: '5px', background: 'var(--surface-3)', marginTop: '2px' }}>
                        <div style={{ width: `${val}%`, height: '100%', background: 'var(--color-cyan-primary)' }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--color-red-primary)', marginBottom: '6px' }}>
                  EMOÇÕES EKMAN (ATUAL) · TRUST {activeThread?.trust ?? 0}
                </div>
                {(Object.keys(EMOTION_LABELS) as EkmanEmotion[]).map((k) => {
                  const val = Math.round(((activeThread?.currentEmotions || selectedNpc.behavioralSchema.baseEmotions)[k] || 0) * 100);
                  return (
                    <div key={k} style={{ marginBottom: '5px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', fontFamily: 'var(--font-mono)' }}>
                        <span>{EMOTION_LABELS[k]}</span>
                        <span>{val}%</span>
                      </div>
                      <div style={{ height: '4px', background: 'var(--surface-3)', marginTop: '2px' }}>
                        <div style={{ width: `${val}%`, height: '100%', background: 'var(--color-red-primary)' }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  GRAFO SOCIAL & INTERFERÊNCIAS
                </div>
                {selectedNpc.dynamicSchema.socialGraph.map((rel, idx) => (
                  <div key={idx} style={{ padding: '6px 8px', background: 'var(--surface-2)', border: 'var(--border-subtle)', marginBottom: '5px', fontSize: '11px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-mono)', fontSize: '10px' }}>
                      <span>{rel.targetName} ({rel.type})</span>
                      <span style={{ color: rel.weight >= 0 ? 'var(--color-green-primary)' : 'var(--color-red-primary)' }}>
                        {rel.weight > 0 ? `+${rel.weight}` : rel.weight}
                      </span>
                    </div>
                    <div style={{ color: 'var(--text-secondary)', marginTop: '3px' }}>{rel.note}</div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => deleteNpc(selectedNpc.id)}
                style={{
                  marginTop: '4px',
                  padding: '6px',
                  background: 'var(--color-red-dim)',
                  border: '1px solid var(--color-red-border)',
                  color: '#fca5a5',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '10px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                <Trash2 size={12} /> REMOVER CONTATO
              </button>
            </>
          )}

          {/* ADMIN TAB 3: LANGGRAPH PRIVATE STATE TRACE */}
          {selectedNpc && isAdmin && inspectorTab === 'trace' && (
            lastTrace ? (
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', display: 'flex', flexDirection: 'column', gap: '8px', userSelect: 'text' }}>
                <div style={{ padding: '8px', background: 'var(--surface-2)', border: 'var(--border-subtle)' }}>
                  <div>THREAD: {lastTrace.threadId}</div>
                  <div>MODE: {lastTrace.llmMode} ({lastTrace.modelUsed})</div>
                  <div>LATENCY: {lastTrace.latencyMs} ms</div>
                </div>
                <div style={{ padding: '8px', background: 'var(--surface-2)', border: 'var(--border-subtle)' }}>
                  <div>INTENT: {lastTrace.playerIntent}</div>
                  <div>DRIVE: {lastTrace.dominantDrive}</div>
                  <div>CHOSEN PLAN: {lastTrace.chosenStrategy}</div>
                  <div>COMMITMENT: {lastTrace.commitmentAccepted ? 'ACCEPTED' : 'OVERRIDDEN'}</div>
                  <div style={{ color: 'var(--text-secondary)', marginTop: '4px' }}>{lastTrace.commitmentReason}</div>
                </div>
                <div style={{ padding: '8px', background: 'var(--surface-2)', border: 'var(--border-subtle)' }}>
                  <div style={{ color: 'var(--color-cyan-primary)', marginBottom: '4px' }}>SCORES V = Σ(w·v):</div>
                  {lastTrace.strategyScores.map((s) => (
                    <div key={s.strategy} style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>{s.strategy}</span>
                      <span>{s.score}</span>
                    </div>
                  ))}
                </div>
                <div style={{ padding: '8px', background: 'var(--surface-2)', border: 'var(--border-subtle)' }}>
                  <div>TRUST: {lastTrace.trustBefore} → {lastTrace.trustAfter}</div>
                  <div>DOMINANT EMO: {lastTrace.dominantEmotion}</div>
                  <div>RAG LORE: {lastTrace.retrievedLoreIds.join(', ') || 'nenhum'}</div>
                  <div>VALIDATOR: {lastTrace.validatorPassed ? 'PASS' : `FAIL (${lastTrace.validatorIssues.join(', ')})`}</div>
                  <div>RETRIES: {lastTrace.retryCount}</div>
                </div>
              </div>
            ) : (
              <div style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: '11px' }}>
                Envie uma mensagem para inspecionar o PrivateState do LangGraph.
              </div>
            )
          )}
        </div>
      </aside>

      {/* SIMPLE MODAL TO CREATE NEW NPC */}
      {showNewNpcModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.75)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 200,
          }}
        >
          <form
            onSubmit={handleCreateNpc}
            style={{
              width: '420px',
              background: 'var(--surface-1)',
              border: 'var(--border-light)',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              clipPath: 'var(--clip-chamfer-md)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', fontWeight: 700 }}>
                NOVO CONTATO NPC
              </span>
              <button type="button" onClick={() => setShowNewNpcModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                <X size={15} />
              </button>
            </div>
            <input
              required
              placeholder="Nome do NPC (ex.: Dr. Kael)"
              value={newNpcName}
              onChange={(e) => setNewNpcName(e.target.value)}
              style={{ background: 'var(--surface-2)', border: 'var(--border-subtle)', color: 'var(--text-primary)', padding: '8px', fontSize: '12px', userSelect: 'text' }}
            />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <input
                placeholder="Codinome (ex.: POTSUS-02)"
                value={newNpcCodename}
                onChange={(e) => setNewNpcCodename(e.target.value)}
                style={{ background: 'var(--surface-2)', border: 'var(--border-subtle)', color: 'var(--text-primary)', padding: '8px', fontSize: '12px', userSelect: 'text' }}
              />
              <input
                placeholder="Facção (ex.: Potsus)"
                value={newNpcFaction}
                onChange={(e) => setNewNpcFaction(e.target.value)}
                style={{ background: 'var(--surface-2)', border: 'var(--border-subtle)', color: 'var(--text-primary)', padding: '8px', fontSize: '12px', userSelect: 'text' }}
              />
            </div>
            <input
              placeholder="Cargo / Papel"
              value={newNpcRole}
              onChange={(e) => setNewNpcRole(e.target.value)}
              style={{ background: 'var(--surface-2)', border: 'var(--border-subtle)', color: 'var(--text-primary)', padding: '8px', fontSize: '12px', userSelect: 'text' }}
            />
            <textarea
              rows={3}
              placeholder="Bio / Fatos estáticos iniciais"
              value={newNpcBio}
              onChange={(e) => setNewNpcBio(e.target.value)}
              style={{ background: 'var(--surface-2)', border: 'var(--border-subtle)', color: 'var(--text-primary)', padding: '8px', fontSize: '12px', userSelect: 'text' }}
            />
            <button
              type="submit"
              style={{
                background: 'var(--color-cyan-dim)',
                border: '1px solid rgba(6,182,212,0.5)',
                color: 'var(--color-cyan-primary)',
                padding: '9px',
                fontFamily: 'var(--font-mono)',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              CRIAR CONTATO
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
