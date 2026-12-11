import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/server/auth-config';
import {
  ensureLocalQwenRunning,
  getLocalQwenStatus,
  stopLocalQwen,
} from '@/lib/server/local-qwen-manager';

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const snapshot = await getLocalQwenStatus();
  return NextResponse.json(snapshot);
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { role } = session.user as { id: string; role: string };
  if (role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body = (await req.json().catch(() => ({}))) as { action?: 'start' | 'stop' };
  if (body.action === 'stop') {
    const result = await stopLocalQwen();
    return NextResponse.json(result);
  }

  if (body.action === 'start') {
    try {
      const snapshot = await ensureLocalQwenRunning();
      return NextResponse.json({ started: true, snapshot });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao iniciar Qwen local';
      const snapshot = await getLocalQwenStatus();
      return NextResponse.json({ error: msg, snapshot }, { status: 500 });
    }
  }

  return NextResponse.json({ error: 'Invalid action (use start or stop)' }, { status: 400 });
}
