"use client";

import { useCallback, useEffect, useState } from "react";
import { Pill, Panel, SectionHeader, EmptyState, Skeleton } from "@/components/ui/kit";

interface Job {
  id: string;
  title: string;
  company: string;
  url: string | null;
  atsScore: number | null;
  decision: string;
  roleLevel: string | null;
  appliedAt: string | null;
  notes: string | null;
  createdAt: string;
}

function tone(decision: string): "up" | "warn" | "down" | "neutral" {
  if (decision === "auto_sent") return "up";
  if (decision === "skipped_rtw") return "down";
  if (decision === "held") return "warn";
  return "neutral";
}

function fmtDate(d: string | null): string {
  if (!d) return "—";
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export default function JobsPage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/jobs");
      if (r.ok) {
        const d = await r.json();
        setJobs(Array.isArray(d.jobs) ? d.jobs : []);
      }
    } catch { /* ignore */ }
    setLoaded(true);
  }, []);

  useEffect(() => {
    load();
    const iv = setInterval(load, 30000);
    return () => clearInterval(iv);
  }, [load]);

  const counts = jobs.reduce<Record<string, number>>((acc, j) => {
    acc[j.decision] = (acc[j.decision] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="relative z-10 w-full mx-auto pb-16">
      <div className="hq-rise pt-4 pb-8 flex flex-wrap items-end justify-between gap-6">
        <div>
          <div className="eyebrow mb-2.5">Pipeline</div>
          <h1 className="text-[32px] font-semibold tracking-[-0.025em] leading-none text-[var(--text)]">
            Job search
          </h1>
          <p className="text-[13px] text-[var(--text-3)] mt-3">
            AI application pipeline · {jobs.length} applications tracked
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
        <SectionHeader label="Applications" />
        {!loaded ? (
          <div className="space-y-3">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : jobs.length === 0 ? (
          <Panel className="p-2">
            <EmptyState title="No applications yet." hint="Job rows will appear once the search pipeline starts filling." />
          </Panel>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--line)]">
                  <th className="eyebrow !text-[9.5px] px-4 py-2.5">Role</th>
                  <th className="eyebrow !text-[9.5px] px-4 py-2.5">Company</th>
                  <th className="eyebrow !text-[9.5px] px-4 py-2.5">Level</th>
                  <th className="eyebrow !text-[9.5px] px-4 py-2.5">ATS</th>
                  <th className="eyebrow !text-[9.5px] px-4 py-2.5">Decision</th>
                  <th className="eyebrow !text-[9.5px] px-4 py-2.5">Applied</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((j) => (
                  <tr key={j.id} className="border-b border-[var(--line)] last:border-0 hover:bg-[var(--surface-1)] transition-colors">
                    <td className="px-4 py-3 text-[13px] font-medium text-[var(--text)]">
                      {j.url ? (
                        <a href={j.url} target="_blank" rel="noreferrer" className="hover:text-[var(--accent)] transition-colors">
                          {j.title}
                        </a>
                      ) : (
                        j.title
                      )}
                    </td>
                    <td className="px-4 py-3 text-[13px] text-[var(--text-2)]">{j.company}</td>
                    <td className="px-4 py-3 text-[12px] text-[var(--text-3)]">{j.roleLevel || "—"}</td>
                    <td className="px-4 py-3 num text-[12px] text-[var(--text-3)]">{j.atsScore ?? "—"}</td>
                    <td className="px-4 py-3"><Pill tone={tone(j.decision)}>{j.decision.replace(/_/g, " ")}</Pill></td>
                    <td className="px-4 py-3 num text-[12px] text-[var(--text-3)]">{fmtDate(j.appliedAt)}</td>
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
