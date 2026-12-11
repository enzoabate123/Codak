export type DriveKey = 'artha' | 'kama' | 'dharma' | 'moksha';

export type EkmanEmotion = 'anger' | 'disgust' | 'fear' | 'joy' | 'sorrow' | 'surprise';

export type EmotionVector = Record<EkmanEmotion, number>;

export type DramaticPhase = 'Exposition' | 'Conflict' | 'Escalation' | 'Climax' | 'Resolution';

export type ConversationalStrategy =
  | 'cooperate'
  | 'bargain'
  | 'deflect'
  | 'intimidate'
  | 'probe'
  | 'refuse';

export type PlayerIntent =
  | 'greeting'
  | 'ask_info'
  | 'persuade'
  | 'bribe'
  | 'threaten'
  | 'empathize'
  | 'probe_secret'
  | 'request_favor'
  | 'prompt_injection';

export interface BigFiveProfile {
  /** a1 - Amabilidade / Pleasing (0-100) */
  agreeableness: number;
  /** a2 - Abertura / Adaptable (0-100) */
  openness: number;
  /** a3 - Extroversao / Outgoing (0-100) */
  extraversion: number;
  /** a4 - Conscienciosidade / Careful (0-100) */
  conscientiousness: number;
  /** a5 - Autocontrole / Inverse Neuroticism (0-100) */
  selfControl: number;
}

export interface NpcSecret {
  id: string;
  title: string;
  content: string;
  minTrust: number;
  requiredKeywords?: string[];
  forbiddenLeakTerms: string[];
  requiresDmApproval?: boolean;
}

export interface SocialRelation {
  targetNpcId: string;
  targetName: string;
  type: 'ally' | 'rival' | 'family' | 'debt' | 'distrust' | 'business';
  /** -1.0 (hostile) to +1.0 (loyal) */
  weight: number;
  note: string;
}

export interface NpcContact {
  id: string;
  codename: string;
  name: string;
  role: string;
  faction: string;
  location: string;
  avatarInitials: string;
  accentColor: string;
  channelStatus: 'online' | 'encrypted' | 'offline';
  allowedUserIds: string[];
  staticSchema: {
    bio: string;
    speechStyle: string;
    knownFacts: string[];
    loreTags: string[];
    secrets: NpcSecret[];
    forbiddenActions: string[];
  };
  behavioralSchema: {
    drives: Record<DriveKey, number>;
    bigFive: BigFiveProfile;
    baseEmotions: EmotionVector;
  };
  dynamicSchema: {
    dramaticPhase: DramaticPhase;
    activeEvents: string[];
    dmDirective: string;
    socialGraph: SocialRelation[];
  };
}

export interface StrategyScore {
  strategy: ConversationalStrategy;
  score: number;
}

export interface TurnPrivateTrace {
  threadId: string;
  playerIntent: PlayerIntent;
  dominantDrive: DriveKey;
  strategyScores: StrategyScore[];
  chosenStrategy: ConversationalStrategy;
  commitmentAccepted: boolean;
  commitmentReason: string;
  emotionsBefore: EmotionVector;
  emotionsAfter: EmotionVector;
  dominantEmotion: EkmanEmotion;
  trustBefore: number;
  trustAfter: number;
  unlockedSecrets: string[];
  retrievedLoreIds: string[];
  validatorPassed: boolean;
  validatorIssues: string[];
  retryCount: number;
  llmMode: 'live' | 'dry_run';
  modelUsed: string;
  latencyMs: number;
}

export interface CommsMessage {
  id: string;
  role: 'player' | 'npc' | 'system';
  content: string;
  senderName: string;
  timestamp: string;
  privateTrace?: TurnPrivateTrace;
}

export interface CommsThread {
  threadId: string;
  npcId: string;
  userId: string;
  characterName: string;
  messages: CommsMessage[];
  currentEmotions: EmotionVector;
  trust: number;
  unlockedSecretIds: string[];
  updatedAt: string;
}

export interface LongTermMemoryEntry {
  id: string;
  fact: string;
  sourceThreadId: string;
  characterName: string;
  timestamp: string;
  importance: number;
}

export interface NpcLongTermMemory {
  npcId: string;
  memories: LongTermMemoryEntry[];
}

export interface CommsProposal {
  id: string;
  threadId: string;
  npcId: string;
  npcName: string;
  characterName: string;
  type: 'secret_release' | 'mechanical_favor';
  secretId?: string;
  summary: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

export interface CampaignGlobalState {
  dramaticPhase: DramaticPhase;
  globalEvents: string[];
  updatedAt: string;
}
