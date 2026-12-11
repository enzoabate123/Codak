import {
  ensureLocalQwenRunning,
  getResolvedLlmApiKey,
  getResolvedLlmBaseUrl,
  getResolvedLlmModel,
  isLocalLlmUrl,
} from '@/lib/server/local-qwen-manager';

export interface LlmChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LlmCompletionResult {
  content: string;
  model: string;
  latencyMs: number;
}

export interface LlmConfig {
  baseUrl: string;
  model: string;
  apiKey: string;
  timeoutMs: number;
}

export function getLlmConfig(): LlmConfig {
  return {
    baseUrl: getResolvedLlmBaseUrl(),
    model: getResolvedLlmModel(),
    apiKey: getResolvedLlmApiKey(),
    timeoutMs: Number(process.env.CODAK_LLM_TIMEOUT_MS || 90000),
  };
}

export async function generateChatCompletion(
  messages: LlmChatMessage[],
  options?: { temperature?: number; maxTokens?: number }
): Promise<LlmCompletionResult> {
  const cfg = getLlmConfig();

  // Auto-start local Qwen on demand when a message is sent to an NPC
  if (isLocalLlmUrl(cfg.baseUrl)) {
    await ensureLocalQwenRunning();
  }

  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);

  try {
    const payload: Record<string, unknown> = {
      model: cfg.model,
      messages,
      temperature: options?.temperature ?? 0.7,
      max_tokens: options?.maxTokens ?? 420,
      stream: false,
    };

    if (isLocalLlmUrl(cfg.baseUrl)) {
      payload.chat_template_kwargs = { enable_thinking: false };
    }

    const response = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`LLM HTTP ${response.status}: ${errText.slice(0, 240)}`);
    }

    const data = await response.json();
    const rawContent: string = data?.choices?.[0]?.message?.content || '';
    // Strip <think>...</think> blocks if a reasoning model emits them
    const cleaned = rawContent.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();

    return {
      content: cleaned,
      model: data?.model || cfg.model,
      latencyMs: Date.now() - startedAt,
    };
  } finally {
    clearTimeout(timer);
  }
}
