import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// Read-only JobApplication list for the /jobs page.
export async function GET() {
  const jobs = await prisma.jobApplication.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return NextResponse.json({ jobs });
}
