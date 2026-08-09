import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// ERGO HQ home feed — answers Jon's daily questions:
//   a) what needs my approval?   → approvals (AgentRequest awaiting_approval)
//   b) what's happening now?     → events (recent AgentEvent)
//   c) are the automations OK?   → crons (CronJobStatus mirror)
//   d) how are the pipelines?    → outreach + job counts
//   e) what got done recently?   → done (AgentRequest status=done, last 20)

export async function GET() {
  const [approvalsRes, eventsRes, cronsRes, outreachRes, jobsRes, doneRes] =
    await Promise.allSettled([
      prisma.agentRequest.findMany({
        where: { status: "awaiting_approval" },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
      prisma.agentEvent.findMany({ orderBy: { createdAt: "desc" }, take: 12 }),
      prisma.cronJobStatus.findMany({ orderBy: { updatedAt: "desc" } }),
      prisma.outreachLead.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.jobApplication.groupBy({ by: ["decision"], _count: { _all: true } }),
      prisma.agentRequest.findMany({
        where: { status: "done" },
        orderBy: { finishedAt: "desc" },
        take: 20,
      }),
    ]);

  const approvals =
    approvalsRes.status === "fulfilled" ? approvalsRes.value : [];
  const events = eventsRes.status === "fulfilled" ? eventsRes.value : [];
  const crons = cronsRes.status === "fulfilled" ? cronsRes.value : [];

  const outreachCounts: Record<string, number> = {};
  if (outreachRes.status === "fulfilled") {
    for (const g of outreachRes.value) outreachCounts[g.status] = g._count._all;
  }
  const outreachTotal = Object.values(outreachCounts).reduce((a, b) => a + b, 0);

  const jobCounts: Record<string, number> = {};
  if (jobsRes.status === "fulfilled") {
    for (const g of jobsRes.value) jobCounts[g.decision] = g._count._all;
  }
  const jobsTotal = Object.values(jobCounts).reduce((a, b) => a + b, 0);

  const done = doneRes.status === "fulfilled" ? doneRes.value : [];

  return NextResponse.json(
    {
      pendingApprovals: approvals.length,
      approvals,
      events,
      crons,
      outreachCounts,
      outreachTotal,
      jobCounts,
      jobsTotal,
      done,
    },
    { headers: { "Cache-Control": "no-store, no-cache" } }
  );
}
