"use client";

import { useCallback, useEffect, useState } from "react";
import { Pill, Panel, SectionHeader, EmptyState, Skeleton } from "@/components/ui/kit";

interface Lead {
  id: string;
  boxName: string;
  contact: string | null;
  email: string | null;
  city: string | null;
  status: string;
  lastContactAt: string | null;
  nextFollowUpAt: string | null;
  notes: string | null;
  createdAt: string;
}

function tone(status: string): "up" | "warn" | "down" | "neutral" {
  if (status === "client" || status === "hot") return "up";
  if (status === "dead") return "down";
  if (status === "followup_due") return "warn";
  return "neutral";
}

function fmtDate(d: string | null): string {
  if (!d) return "—";
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export default function OutreachPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/outreach");
      if (r.ok) {
        const d = await r.json();
        setLeads(Array.isArray(d.leads) ? d.leads : []);
      }
    } catch { /* ignore */ }
    setLoaded(true);
  }, []);

  useEffect(() => {
    load();
    const iv = setInterval(load, 30000);
    return () => clearInterval(iv);
  }, [load]);

  const counts = leads.reduce<Record<string, number>>((acc, l) => {
    acc[l.status] = (acc[l.status] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="relative z-10 w-full mx-auto pb-16">
      <div className="hq-rise pt-4 pb-8 flex flex-wrap items-end justify-between gap-6">
        <div>
          <div className="eyebrow mb-2.5">Pipeline</div>
          <h1 className="text-[32px] font-semibold tracking-[-0.025em] leading-none text-[var(--text)]">
            Outreach
          </h1>
          <p className="text-[13px] text-[var(--text-3)] mt-3">
            ERGO BOX lead pipeline · {leads.length} boxes tracked
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(counts).map(([k, v]) => (
            <Pill key={k} tone={tone(k)}>
              {k.replace(/_/g, " ")} <span className="num">{v}</span>
            </Pill>
          ))}
        </div>
      </div>

      <div className="hq-rise" style={{ animationDelay: "60ms" }}>
        <SectionHeader label="Leads" />
        {!loaded ? (
          <div className="space-y-3">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : leads.length === 0 ? (
          <Panel className="p-2">
            <EmptyState title="No leads yet." hint="Outreach rows will appear once the pipeline starts filling." />
          </Panel>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--line)]">
                  <th className="eyebrow !text-[9.5px] px-4 py-2.5">Box</th>
                  <th className="eyebrow !text-[9.5px] px-4 py-2.5">Contact</th>
                  <th className="eyebrow !text-[9.5px] px-4 py-2.5">City</th>
                  <th className="eyebrow !text-[9.5px] px-4 py-2.5">Status</th>
                  <th className="eyebrow !text-[9.5px] px-4 py-2.5">Last contact</th>
                  <th className="eyebrow !text-[9.5px] px-4 py-2.5">Next follow-up</th>
                  <th className="eyebrow !text-[9.5px] px-4 py-2.5">Notes</th>
                </tr>
              </thead>
              <tbody>
                {leads.map((l) => (
                  <tr key={l.id} className="border-b border-[var(--line)] last:border-0 hover:bg-[var(--surface-1)] transition-colors">
                    <td className="px-4 py-3 text-[13px] font-medium text-[var(--text)]">{l.boxName}</td>
                    <td className="px-4 py-3 text-[13px] text-[var(--text-2)]">
                      {l.contact || "—"}
                      {l.email && <span className="block text-[11.5px] text-[var(--text-3)]">{l.email}</span>}
                    </td>
                    <td className="px-4 py-3 text-[13px] text-[var(--text-2)]">{l.city || "—"}</td>
                    <td className="px-4 py-3"><Pill tone={tone(l.status)}>{l.status.replace(/_/g, " ")}</Pill></td>
                    <td className="px-4 py-3 num text-[12px] text-[var(--text-3)]">{fmtDate(l.lastContactAt)}</td>
                    <td className="px-4 py-3 num text-[12px] text-[var(--text-3)]">{fmtDate(l.nextFollowUpAt)}</td>
                    <td className="px-4 py-3 text-[12px] text-[var(--text-3)] max-w-[220px] truncate">{l.notes || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
