"use client";

import { ApprovalInbox } from "@/components/approval-inbox";
import { SectionHeader } from "@/components/ui/kit";

export default function ApprovalsPage() {
  return (
    <div className="relative z-10 w-full mx-auto pb-16 max-w-3xl">
      <div className="hq-rise pt-4 pb-8">
        <div className="eyebrow mb-2.5">Inbox</div>
        <h1 className="text-[32px] font-semibold tracking-[-0.025em] leading-none text-[var(--text)]">
          Approvals
        </h1>
        <p className="text-[13px] text-[var(--text-3)] mt-3">
          Everything that needs your tap — side-effecting work waits here until you decide.
        </p>
      </div>
      <div className="hq-rise" style={{ animationDelay: "60ms" }}>
        <SectionHeader label="Awaiting decision" />
        <ApprovalInbox />
      </div>
    </div>
  );
}
