import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/server/auth-config';
import {
  getNpcById,
  getNpcLtm,
  getOrCreateThread,
  getProposals,
  resetThread,
} from '@/lib/server/comms-storage';
import { runNpcCommsTurn } from '@/lib/server/comms-graph';
import { CommsThread } from '@/types/comms';

function stripPrivateTraces(thread: CommsThread): CommsThread {
  return {
    ...thread,
    messages: thread.messages.map((m) => ({
      ...m,
      privateTrace: undefined,
    })),
  };
}

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id: userId, role, name } = session.user as { id: string; role: string; name?: string };
  const { searchParams } = new URL(req.url);
  const npcId = searchParams.get('npcId');
  const targetUserId = role === 'admin' && searchParams.get('userId') ? searchParams.get('userId')! : userId;

  if (!npcId) {
    return NextResponse.json({ error: 'Missing npcId' }, { status: 400 });
  }

  const npc = getNpcById(npcId);
  if (!npc) {
    return NextResponse.json({ error: 'NPC not found' }, { status: 404 });
  }

  if (role !== 'admin' && npc.allowedUserIds.length > 0 && !npc.allowedUserIds.includes(userId)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const thread = getOrCreateThread(npc, targetUserId, name || 'Operador');
  return NextResponse.json({
    thread: role === 'admin' ? thread : stripPrivateTraces(thread),
    ltm: role === 'admin' ? getNpcLtm(npc.id) : [],
  });
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id: userId, role, name } = session.user as { id: string; role: string; name?: string };
  const body = await req.json();
  const { npcId, message, characterName, dryRun } = body as {
    npcId?: string;
    message?: string;
    characterName?: string;
    dryRun?: boolean;
  };

  if (!npcId || !message || !message.trim()) {
    return NextResponse.json({ error: 'Missing npcId or message' }, { status: 400 });
  }

  const npc = getNpcById(npcId);
  if (!npc) {
    return NextResponse.json({ error: 'NPC not found' }, { status: 404 });
  }

  if (role !== 'admin' && npc.allowedUserIds.length > 0 && !npc.allowedUserIds.includes(userId)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  if (npc.channelStatus === 'offline' && role !== 'admin') {
    return NextResponse.json({ error: 'Canal offline — sinal perdido.' }, { status: 423 });
  }

  try {
    const { message: npcMessage, thread } = await runNpcCommsTurn({
      npc,
      userId,
      characterName: characterName || name || 'Operador',
      playerMessage: message.trim(),
      dryRun: role === 'admin' ? Boolean(dryRun) : false,
    });

    return NextResponse.json({
      message: role === 'admin' ? npcMessage : { ...npcMessage, privateTrace: undefined },
      thread: role === 'admin' ? thread : stripPrivateTraces(thread),
      ltm: role === 'admin' ? getNpcLtm(npc.id) : [],
      proposals: role === 'admin' ? getProposals() : [],
    });
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : 'Erro desconhecido ao consultar LLM';
    return NextResponse.json(
      {
        error: `Falha na realizacao LLM (${errMsg}). Verifique se o Qwen local esta rodando em CODAK_LLM_BASE_URL ou ative o modo Dry-Run Simbolico.`,
      },
      { status: 502 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { role } = session.user as { id: string; role: string };
  if (role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const threadId = searchParams.get('threadId');
  if (!threadId) {
    return NextResponse.json({ error: 'Missing threadId' }, { status: 400 });
  }

  const ok = resetThread(threadId);
  return NextResponse.json({ success: ok });
}
