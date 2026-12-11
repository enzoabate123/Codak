import fs from 'fs';
import path from 'path';
import {
  CampaignGlobalState,
  CommsProposal,
  CommsThread,
  LongTermMemoryEntry,
  NpcContact,
  NpcLongTermMemory,
} from '@/types/comms';

const COMPENDIUM_DIR = path.join(process.cwd(), 'src/data/compendium');
const NPCS_PATH = path.join(COMPENDIUM_DIR, 'npcs.json');
const THREADS_PATH = path.join(COMPENDIUM_DIR, 'comms-threads.json');
const LTM_PATH = path.join(COMPENDIUM_DIR, 'comms-ltm.json');
const PROPOSALS_PATH = path.join(COMPENDIUM_DIR, 'comms-proposals.json');
const CAMPAIGN_PATH = path.join(COMPENDIUM_DIR, 'comms-campaign.json');
const LORE_PATH = path.join(COMPENDIUM_DIR, 'lore-rules.json');

const DEFAULT_NPCS: NpcContact[] = [
  {
    id: 'npc-tritschov',
    codename: 'SEVERO-01',
    name: 'Coronel Tritschov',
    role: 'Comandante do Regime Coletivo de Severo',
    faction: 'Severo',
    location: 'Fortaleza Montanha de Aco / Subterraneo de Severo',
    avatarInitials: 'CT',
    accentColor: '#06b6d4',
    channelStatus: 'encrypted',
    allowedUserIds: [],
    staticSchema: {
      bio: 'Lider militar rigido que assumiu Severo apos o colapso do Stelerattor Wendelstein 19-X e o isolamento total da regiao. Defende o sistema coletivo sem dinheiro, baseado em respeito, racionamento e sobrevivencia sob 180 Kelvin.',
      speechStyle: 'Curto, militar, seco, sem rodeios. Desconfia de forasteiros e despreza negociacoes baseadas em dinheiro ou luxo. Respeita disciplina, lealdade e informacao util.',
      knownFacts: [
        'Ha 232 anos o Stelerattor Wendelstein 19-X explodiu, causando terremotos que reduziram as cidades de Severo a destrocos e baixaram as temperaturas para cerca de 180K.',
        'Severo abandonou o capital e opera em sistema coletivo autonomo; tentativas de reabrir o mercado internacional foram derrubadas por golpes populares.',
        'A populacao vive no subterraneo ou em fortalezas como Velho Centro e Montanha de Aco.',
        'Severo cortou relacoes com Potsus apos o isolamento, mas ainda observa antigos parceiros com cautela e curiosidade.',
      ],
      loreTags: ['Catastrofe', 'Energia', 'Sobrevivencia', 'Radiacao'],
      secrets: [
        {
          id: 'sec-tritschov-montanha',
          title: 'Escavacao na Montanha de Aco',
          content: 'Equipes subterraneas da Montanha de Aco encontraram destrocos ativos ligados ao nucleo do Stelerattor e veios instaveis de Elemento 142.',
          minTrust: 35,
          requiredKeywords: ['montanha', 'stelerattor', '142', 'subterraneo', 'energia'],
          forbiddenLeakTerms: ['veios instaveis de elemento 142', 'nucleo do stelerattor na montanha'],
          requiresDmApproval: true,
        },
      ],
      forbiddenActions: [
        'Nunca conceder armas, municao, creditos ou acesso livre a Severo sem aprovacao do Mestre.',
        'Nunca aceitar suborno em dinheiro — dinheiro nao tem valor em Severo.',
        'Nunca revelar o segredo da Montanha de Aco se estiver bloqueado.',
      ],
    },
    behavioralSchema: {
      drives: {
        dharma: 95,
        artha: 10,
        kama: 15,
        moksha: 45,
      },
      bigFive: {
        agreeableness: 20,
        openness: 25,
        extraversion: 30,
        conscientiousness: 92,
        selfControl: 85,
      },
      baseEmotions: {
        anger: 0.2,
        disgust: 0.15,
        fear: 0.1,
        joy: 0.05,
        sorrow: 0.15,
        surprise: 0.05,
      },
    },
    dynamicSchema: {
      dramaticPhase: 'Exposition',
      activeEvents: [
        'Patrulhas detectaram sinais de radio clandestinos proximos a fronteira gelada de Severo.',
      ],
      dmDirective: '',
      socialGraph: [
        {
          targetNpcId: 'npc-jack-ditch',
          targetName: 'Jack Ditch',
          type: 'rival',
          weight: -0.85,
          note: 'Suspeita que a Farm&Find tenta contrabandear recursos para dentro de Severo.',
        },
        {
          targetNpcId: 'npc-jeff-ditch',
          targetName: 'Jeff Ditch',
          type: 'distrust',
          weight: -0.5,
          note: 'Ve Potsus como um governo comprado por corporacoes.',
        },
      ],
    },
  },
  {
    id: 'npc-jeff-ditch',
    codename: 'POTSUS-GOV',
    name: 'Jeff Ditch',
    role: 'Governante Eleito de Potsus',
    faction: 'Potsus',
    location: 'Arquipelago de Potsus — Palacio Central',
    avatarInitials: 'JD',
    accentColor: '#f59e0b',
    channelStatus: 'online',
    allowedUserIds: [],
    staticSchema: {
      bio: 'Politico carismatico e atual governante eleito do arquipelago de Potsus. Irmao de Jack Ditch (dono da Farm&Find). Mantem uma imagem publica de lider piedoso, tecnologico e focado em seguranca contra desastres.',
      speechStyle: 'Polido, diplomatico, otimista e estrategico. Evita confronto direto, fala em termos de estabilidade, fe na sobrevivencia e cooperacao.',
      knownFacts: [
        'Apos os tsunamis do colapso do Stelerattor, Potsus manteve 40% de seu territorio original e hoje e um arquipelago focado em turismo, pesquisa e planos de remediacao de desastres.',
        'Robos em Potsus atuam como agentes de seguranca respeitados, e a populacao e fortemente religiosa.',
        'Potsus mantem otimas relacoes com GrovKalt e Lehova, mas perdeu contato e confianca com Severo.',
      ],
      loreTags: ['Catastrofe', 'Clima', 'Sobrevivencia'],
      secrets: [
        {
          id: 'sec-jeff-eleicao',
          title: 'Financiamento Oculto da Farm&Find',
          content: 'A campanha que elegeu Jeff Ditch foi manipulada nos bastidores pela Farm&Find de seu irmao Jack em troca de licencas exclusivas de pesquisa nas ilhas restritas.',
          minTrust: 45,
          requiredKeywords: ['eleicao', 'farm', 'jack', 'corporacao', 'licenca'],
          forbiddenLeakTerms: ['manipulada nos bastidores pela farm&find', 'licencas exclusivas'],
          requiresDmApproval: true,
        },
      ],
      forbiddenActions: [
        'Nunca admitir corrupcao eleitoral abertamente enquanto o segredo estiver bloqueado.',
        'Nunca prometer fundos oficiais ou equipamentos militares sem aprovacao do Mestre.',
      ],
    },
    behavioralSchema: {
      drives: {
        artha: 75,
        kama: 70,
        dharma: 45,
        moksha: 30,
      },
      bigFive: {
        agreeableness: 78,
        openness: 68,
        extraversion: 85,
        conscientiousness: 58,
        selfControl: 52,
      },
      baseEmotions: {
        anger: 0.05,
        disgust: 0.05,
        fear: 0.15,
        joy: 0.45,
        sorrow: 0.05,
        surprise: 0.1,
      },
    },
    dynamicSchema: {
      dramaticPhase: 'Exposition',
      activeEvents: [
        'Potsus prepara uma conferencia de pesquisa e turismo com delegacoes de GrovKalt e Lehova.',
      ],
      dmDirective: '',
      socialGraph: [
        {
          targetNpcId: 'npc-jack-ditch',
          targetName: 'Jack Ditch',
          type: 'family',
          weight: 0.75,
          note: 'Irmao e principal fiador politico; relacao de interesse mutuo e dependencia.',
        },
        {
          targetNpcId: 'npc-tritschov',
          targetName: 'Coronel Tritschov',
          type: 'distrust',
          weight: -0.4,
          note: 'Gostaria de reabrir canais diplomaticos com Severo sem irritar o irmao.',
        },
      ],
    },
  },
  {
    id: 'npc-jack-ditch',
    codename: 'FARM-CEO',
    name: 'Jack Ditch',
    role: 'CEO e Fundador da Farm&Find',
    faction: 'Farm&Find (Potsus)',
    location: 'Torre Logistica Farm&Find — Potsus',
    avatarInitials: 'JK',
    accentColor: '#ef4444',
    channelStatus: 'online',
    allowedUserIds: [],
    staticSchema: {
      bio: 'Empresario pragmatico, irmao de Jeff Ditch e dono da corporacao Farm&Find. Enxerga o mundo pos-Stelerattor como um mercado fragmentado cheio de oportunidades para quem controla logistica, pesquisa e rotas de suprimento.',
      speechStyle: 'Direto, afiado, corporativo com ironia fria. Sempre mede custo-beneficio e pergunta o que ganha em troca.',
      knownFacts: [
        'A Farm&Find opera pesquisa, logistica e recuperacao de materiais em Potsus e rotas para GrovKalt e Lehova.',
        'Seu irmao Jeff Ditch governa Potsus, o que garante ambiente regulatorio favoravel.',
        'Recursos minerais raros ficaram escassos apos a explosao do Stelerattor.',
      ],
      loreTags: ['Energia', 'Radiacao', 'Mutacao', 'Subterraneo'],
      secrets: [
        {
          id: 'sec-jack-contrabando',
          title: 'Rotas Clandestinas para Severo',
          content: 'A Farm&Find mantem intermediarios tentando comprar tecnologia e amostras de minerios de dissidentes em Severo, violando o bloqueio do Coronel Tritschov.',
          minTrust: 40,
          requiredKeywords: ['severo', 'rota', 'contrabando', 'tritschov', 'dissidente', 'minerio'],
          forbiddenLeakTerms: ['intermediarios tentando comprar', 'violando o bloqueio do coronel'],
          requiresDmApproval: true,
        },
      ],
      forbiddenActions: [
        'Nunca transferir creditos ou itens mecanicos diretamente — apenas propor contratos sujeitos a aprovacao do Mestre.',
        'Nunca admitir operacoes clandestinas em Severo enquanto o segredo estiver bloqueado.',
      ],
    },
    behavioralSchema: {
      drives: {
        artha: 96,
        kama: 65,
        dharma: 15,
        moksha: 10,
      },
      bigFive: {
        agreeableness: 25,
        openness: 80,
        extraversion: 62,
        conscientiousness: 84,
        selfControl: 78,
      },
      baseEmotions: {
        anger: 0.1,
        disgust: 0.1,
        fear: 0.08,
        joy: 0.25,
        sorrow: 0.05,
        surprise: 0.08,
      },
    },
    dynamicSchema: {
      dramaticPhase: 'Exposition',
      activeEvents: [
        'A Farm&Find procura operadores discretos para contratos de reconhecimento fora das rotas oficiais.',
      ],
      dmDirective: '',
      socialGraph: [
        {
          targetNpcId: 'npc-jeff-ditch',
          targetName: 'Jeff Ditch',
          type: 'family',
          weight: 0.7,
          note: 'Controla boa parte da agenda politica do irmao em Potsus.',
        },
        {
          targetNpcId: 'npc-tritschov',
          targetName: 'Coronel Tritschov',
          type: 'rival',
          weight: -0.8,
          note: 'O bloqueio de Tritschov em Severo e o maior obstaculo para expandir a Farm&Find.',
        },
      ],
    },
  },
];

const DEFAULT_CAMPAIGN: CampaignGlobalState = {
  dramaticPhase: 'Exposition',
  globalEvents: [
    '232 anos apos o colapso do Stelerattor Wendelstein 19-X, tensoes comerciais crescem entre o arquipelago de Potsus e o regime isolacionista de Severo.',
  ],
  updatedAt: new Date().toISOString(),
};

function ensureDir() {
  if (!fs.existsSync(COMPENDIUM_DIR)) {
    fs.mkdirSync(COMPENDIUM_DIR, { recursive: true });
  }
}

function readJson<T>(filePath: string, fallback: T): T {
  ensureDir();
  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, JSON.stringify(fallback, null, 2), 'utf-8');
    return fallback;
  }
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch (err) {
    console.error(`Error reading ${filePath}:`, err);
    return fallback;
  }
}

function writeJson<T>(filePath: string, data: T): void {
  ensureDir();
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

export function getAllNpcs(): NpcContact[] {
  return readJson<NpcContact[]>(NPCS_PATH, DEFAULT_NPCS);
}

export function getNpcsForUser(userId: string, role: string): NpcContact[] {
  const all = getAllNpcs();
  if (role === 'admin') return all;
  return all.filter(
    (npc) => npc.allowedUserIds.length === 0 || npc.allowedUserIds.includes(userId)
  );
}

export function getNpcById(npcId: string): NpcContact | undefined {
  return getAllNpcs().find((n) => n.id === npcId);
}

export function saveNpc(npc: NpcContact): NpcContact {
  const all = getAllNpcs();
  const idx = all.findIndex((n) => n.id === npc.id);
  if (idx !== -1) {
    all[idx] = npc;
  } else {
    all.push(npc);
  }
  writeJson(NPCS_PATH, all);
  return npc;
}

export function deleteNpc(npcId: string): boolean {
  const all = getAllNpcs();
  const next = all.filter((n) => n.id !== npcId);
  if (next.length === all.length) return false;
  writeJson(NPCS_PATH, next);
  return true;
}

export function getAllThreads(): CommsThread[] {
  return readJson<CommsThread[]>(THREADS_PATH, []);
}

export function getThread(threadId: string): CommsThread | undefined {
  return getAllThreads().find((t) => t.threadId === threadId);
}

export function getOrCreateThread(
  npc: NpcContact,
  userId: string,
  characterName: string
): CommsThread {
  const threadId = `${npc.id}:${userId}`;
  const existing = getThread(threadId);
  if (existing) return existing;

  const created: CommsThread = {
    threadId,
    npcId: npc.id,
    userId,
    characterName,
    messages: [],
    currentEmotions: { ...npc.behavioralSchema.baseEmotions },
    trust: 0,
    unlockedSecretIds: [],
    updatedAt: new Date().toISOString(),
  };
  saveThread(created);
  return created;
}

export function saveThread(thread: CommsThread): void {
  const all = getAllThreads();
  const idx = all.findIndex((t) => t.threadId === thread.threadId);
  thread.updatedAt = new Date().toISOString();
  if (idx !== -1) {
    all[idx] = thread;
  } else {
    all.push(thread);
  }
  writeJson(THREADS_PATH, all);
}

export function resetThread(threadId: string): boolean {
  const all = getAllThreads();
  const next = all.filter((t) => t.threadId !== threadId);
  if (next.length === all.length) return false;
  writeJson(THREADS_PATH, next);
  return true;
}

export function getAllLtm(): NpcLongTermMemory[] {
  return readJson<NpcLongTermMemory[]>(LTM_PATH, []);
}

export function getNpcLtm(npcId: string): LongTermMemoryEntry[] {
  const found = getAllLtm().find((item) => item.npcId === npcId);
  return found ? found.memories : [];
}

export function appendNpcLtm(npcId: string, entry: LongTermMemoryEntry): void {
  const all = getAllLtm();
  const found = all.find((item) => item.npcId === npcId);
  if (found) {
    found.memories.push(entry);
    if (found.memories.length > 40) {
      found.memories = found.memories.slice(-40);
    }
  } else {
    all.push({ npcId, memories: [entry] });
  }
  writeJson(LTM_PATH, all);
}

export function getCampaignGlobalState(): CampaignGlobalState {
  return readJson<CampaignGlobalState>(CAMPAIGN_PATH, DEFAULT_CAMPAIGN);
}

export function saveCampaignGlobalState(state: CampaignGlobalState): CampaignGlobalState {
  const updated = { ...state, updatedAt: new Date().toISOString() };
  writeJson(CAMPAIGN_PATH, updated);
  return updated;
}

export function getProposals(): CommsProposal[] {
  return readJson<CommsProposal[]>(PROPOSALS_PATH, []);
}

export function addProposal(proposal: CommsProposal): void {
  const all = getProposals();
  // Avoid duplicate pending proposals for the same secret/thread
  const dup = all.find(
    (p) =>
      p.status === 'pending' &&
      p.threadId === proposal.threadId &&
      p.type === proposal.type &&
      p.secretId === proposal.secretId
  );
  if (dup) return;
  all.unshift(proposal);
  writeJson(PROPOSALS_PATH, all);
}

export function updateProposalStatus(
  proposalId: string,
  status: 'approved' | 'rejected'
): CommsProposal | null {
  const all = getProposals();
  const target = all.find((p) => p.id === proposalId);
  if (!target) return null;
  target.status = status;
  writeJson(PROPOSALS_PATH, all);

  if (status === 'approved' && target.type === 'secret_release' && target.secretId) {
    const thread = getThread(target.threadId);
    if (thread && !thread.unlockedSecretIds.includes(target.secretId)) {
      thread.unlockedSecretIds.push(target.secretId);
      saveThread(thread);
    }
  }
  return target;
}

export interface RetrievedLoreSnippet {
  id: string;
  title: string;
  summary: string;
}

export function retrieveRelevantLore(
  queryText: string,
  npcTags: string[],
  limit = 3
): RetrievedLoreSnippet[] {
  if (!fs.existsSync(LORE_PATH)) return [];
  try {
    const raw = fs.readFileSync(LORE_PATH, 'utf-8');
    const items = JSON.parse(raw) as Array<{
      id: string;
      title?: string;
      summary?: string;
      description?: string;
      tags?: string[];
    }>;

    const tokens = queryText
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 3);

    const tagSet = new Set(npcTags.map((t) => t.toLowerCase()));

    const scored = items
      .map((item) => {
        const haystack = `${item.title || ''} ${item.summary || ''} ${(item.tags || []).join(' ')}`
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');

        let score = 0;
        for (const token of tokens) {
          if (haystack.includes(token)) score += 3;
        }
        for (const tag of item.tags || []) {
          if (tagSet.has(tag.toLowerCase())) score += 1;
        }
        return { item, score };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

    return scored.map(({ item }) => ({
      id: item.id,
      title: item.title || item.id,
      summary: item.summary || (item.description || '').slice(0, 200),
    }));
  } catch {
    return [];
  }
}
