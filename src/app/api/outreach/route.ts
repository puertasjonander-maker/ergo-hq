import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// Read-only OutreachLead list for the /outreach page.
export async function GET() {
  const leads = await prisma.outreachLead.findMany({
    orderBy: { updatedAt: "desc" },
    take: 200,
  });
  return NextResponse.json({ leads });
}
