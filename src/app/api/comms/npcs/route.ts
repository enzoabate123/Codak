import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/server/auth-config';
import {
  deleteNpc,
  getCampaignGlobalState,
  getNpcsForUser,
  getProposals,
  saveCampaignGlobalState,
  saveNpc,
} from '@/lib/server/comms-storage';
import { NpcContact } from '@/types/comms';

function sanitizeNpcForPlayer(npc: NpcContact): NpcContact {
  return {
    ...npc,
    staticSchema: {
      ...npc.staticSchema,
      secrets: [],
      forbiddenActions: [],
    },
    dynamicSchema: {
      ...npc.dynamicSchema,
      dmDirective: '',
    },
  };
}

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id: userId, role } = session.user as { id: string; role: string };
  const npcs = getNpcsForUser(userId, role);
  const campaign = getCampaignGlobalState();

  return NextResponse.json({
    npcs: role === 'admin' ? npcs : npcs.map(sanitizeNpcForPlayer),
    campaign,
    proposals: role === 'admin' ? getProposals() : [],
  });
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

  const body = await req.json();

  if (body.campaign) {
    const saved = saveCampaignGlobalState(body.campaign);
    return NextResponse.json({ success: true, campaign: saved });
  }

  if (body.npc && body.npc.id) {
    const saved = saveNpc(body.npc as NpcContact);
    return NextResponse.json({ success: true, npc: saved });
  }

  return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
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
  const id = searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'Missing id' }, { status: 400 });
  }

  const deleted = deleteNpc(id);
  return NextResponse.json({ success: deleted });
}
