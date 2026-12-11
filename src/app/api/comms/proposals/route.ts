import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/server/auth-config';
import { getProposals, updateProposalStatus } from '@/lib/server/comms-storage';

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { role } = session.user as { id: string; role: string };
  if (role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { proposalId, status } = (await req.json()) as {
    proposalId?: string;
    status?: 'approved' | 'rejected';
  };
  if (!proposalId || (status !== 'approved' && status !== 'rejected')) {
    return NextResponse.json({ error: 'Invalid proposal update' }, { status: 400 });
  }

  const updated = updateProposalStatus(proposalId, status);
  if (!updated) {
    return NextResponse.json({ error: 'Proposal not found' }, { status: 404 });
  }

  return NextResponse.json({
    success: true,
    proposal: updated,
    proposals: getProposals(),
  });
}
