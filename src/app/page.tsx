"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Inbox,
  Activity,
  Clock,
  GitBranch,
  CheckCircle2,
  ArrowUpRight,
} from "lucide-react";
import {
  Panel,
  Pill,
  Eyebrow,
  SectionHeader,
  EmptyState,
  Skeleton,
} from "@/components/ui/kit";
import { ApprovalInbox } from "@/components/approval-inbox";

// ── Types ─────────────────────────────────────────────────
interface Ev {
  id: string;
  kind: string;
  title: string;
  detail: string | null;
  agent: string | null;
  level: string;
  createdAt: string;
}

interface CronJob {
  id: string;
  name: string;
  schedule: string | null;
  lastRunAt: string | null;
  lastStatus: string | null;
  lastError: string | null;
  nextRunAt: string | null;
  updatedAt: string;
}

interface DoneReq {
  id: string;
  kind: string;
  title: string;
  prompt: string | null;
  result: string | null;
  finishedAt: string | null;
  createdAt: string;
}

interface HomeData {
  pendingApprovals: number;
  events: Ev[];
  crons: CronJob[];
  outreachCounts: Record<string, number>;
  outreachTotal: number;
  jobCounts: Record<string, number>;
  jobsTotal: number;
  done: DoneReq[];
}

const EMPTY: HomeData = {
  pendingApprovals: 0,
  events: [],
  crons: [],
  outreachCounts: {},
  outreachTotal: 0,
  jobCounts: {},
  jobsTotal: 0,
  done: [],
};

// ── Helpers ───────────────────────────────────────────────
function timeAgo(d: string | null): string {
  if (!d) return "—";
  const diff = Date.now() - new Date(d).getTime();
  if (Number.isNaN(diff)) return "—";
  const s = Math.floor(diff / 1000);
  if (s < 45) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.floor(h / 24);
  return `${days}d ago`;
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  if (h < 21) return "Good evening";
  return "Still up";
}

const levelColor: Record<string, string> = {
  info: "var(--text-3)",
  up: "var(--up)",
  warn: "var(--warn)",
  down: "var(--down)",
};

function statusTone(s: string): "up" | "warn" | "down" | "neutral" {
  if (s === "ok") return "up";
  if (s === "failed") return "down";
  if (s === "running") return "warn";
  return "neutral";
}

// ── Event feed row ───────────────────────────────────────
function EventRow({ ev }: { ev: Ev }) {
  return (
    <div className="flex items-start gap-3 py-2.5 border-b border-[var(--line)] last:border-0">
      <span
        className="w-1.5 h-1.5 rounded-full shrink-0 mt-1.5"
        style={{ background: levelColor[ev.level] || "var(--text-3)" }}
      />
      <div className="flex-1 min-w-0">
        <p className="text-[13px] text-[var(--text-2)] leading-snug">{ev.title}</p>
        {ev.detail && (
          <p className="text-[12px] text-[var(--text-3)] leading-snug mt-0.5 line-clamp-1">
            {ev.detail}
          </p>
        )}
      </div>
      <span className="num text-[10.5px] text-[var(--text-4)] shrink-0 mt-0.5">
        {timeAgo(ev.createdAt)}
      </span>
    </div>
  );
}

// ── Pipeline summary card ────────────────────────────────
function PipelineCard({
  title,
  icon,
  href,
  total,
  rows,
}: {
  title: string;
  icon: React.ReactNode;
  href: string;
  total: number;
  rows: { label: string; count: number; tone: "up" | "warn" | "down" | "neutral" }[];
}) {
  return (
    <Panel interactive href={href} className="p-6 h-full">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <span className="text-[var(--accent)]">{icon}</span>
          <Eyebrow>{title}</Eyebrow>
        </div>
        <span className="num text-[22px] font-semibold text-[var(--text)]">
          {total}
        </span>
      </div>
      {rows.length === 0 ? (
        <EmptyState title="Nothing tracked yet." hint="Rows will appear as the bridge syncs." />
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {rows.map((r) => (
            <Pill key={r.label} tone={r.tone}>
              {r.label} <span className="num">{r.count}</span>
            </Pill>
          ))}
        </div>
      )}
      <div className="mt-4 flex items-center gap-1 text-[var(--text-4)] text-[11px] font-medium group-hover:text-[var(--text-2)] transition-colors">
        Open pipeline <ArrowUpRight className="w-3 h-3" />
      </div>
    </Panel>
  );
}

// ── Main ─────────────────────────────────────────────────
export default function Dashboard() {
  const [data, setData] = useState<HomeData>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [now, setNow] = useState(new Date());

  useEffect(() => setMounted(true), []);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/home");
      if (r.ok) {
        const d = await r.json();
        setData({ ...EMPTY, ...d });
      }
    } catch { /* non-fatal */ }
    setLoaded(true);
  }, []);

  useEffect(() => {
    load();
    const iv = setInterval(load, 30000);
    return () => clearInterval(iv);
  }, [load]);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  if (!mounted) return null;

  const outreachRows = Object.entries(data.outreachCounts).map(([k, v]) => ({
    label: k.replace(/_/g, " "),
    count: v,
    tone: (k === "client" || k === "hot"
      ? "up"
      : k === "dead"
        ? "down"
        : k === "followup_due"
          ? "warn"
          : "neutral") as "up" | "warn" | "down" | "neutral",
  }));

  const jobRows = Object.entries(data.jobCounts).map(([k, v]) => ({
    label: k.replace(/_/g, " "),
    count: v,
    tone: (k === "auto_sent"
      ? "up"
      : k === "skipped_rtw"
        ? "down"
        : k === "held"
          ? "warn"
          : "neutral") as "up" | "warn" | "down" | "neutral",
  }));

  const doneTone = (s: string) =>
    s === "ok" ? "var(--up)" : s === "failed" ? "var(--down)" : s === "running" ? "var(--warn)" : "var(--text-4)";

  return (
    <div className="relative z-10 w-full mx-auto pb-16">
      {/* ── Header ─────────────────────────────────────── */}
      <div className="hq-rise pt-4 pb-8 flex flex-wrap items-end justify-between gap-6">
        <div>
          <div className="eyebrow mb-2.5">{greeting()}</div>
          <h1 className="text-[40px] font-semibold tracking-[-0.025em] leading-none text-[var(--text)]">
            ERGO HQ
          </h1>
          <p className="num text-[var(--text-3)] text-[12.5px] mt-3">
            {now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
            {"  ·  "}
            {now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-white/[0.02] px-2.5 py-1">
            <span className="relative flex w-1.5 h-1.5">
              <span className="absolute inline-flex h-full w-full rounded-full animate-ping" style={{ background: "color-mix(in srgb, var(--up) 60%, transparent)" }} />
              <span className="relative inline-flex w-1.5 h-1.5 rounded-full" style={{ background: "var(--up)" }} />
            </span>
            <span className="eyebrow !text-[9.5px] !text-[var(--text-4)]">Live</span>
          </div>
          <a
            href="/hermes"
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium transition-colors"
            style={{ color: "var(--accent)", border: "1px solid color-mix(in srgb, var(--accent) 28%, transparent)", background: "color-mix(in srgb, var(--accent) 10%, transparent)" }}
          >
            Dispatch to Hermes <ArrowUpRight className="w-3 h-3" />
          </a>
        </div>
      </div>

      {/* ── a) Pending approvals ───────────────────────── */}
      <div className="hq-rise" style={{ animationDelay: "60ms" }}>
        <SectionHeader
          label="Needs you"
          title={
            <span className="inline-flex items-center gap-2">
              <Inbox className="w-4 h-4 text-[var(--warn)]" /> Pending approvals
            </span>
          }
          action={
            <a href="/approvals" className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--accent)]">
              Open inbox <ArrowUpRight className="w-3 h-3" />
            </a>
          }
        />
        <ApprovalInbox compact />
      </div>

      {/* ── b) Happening now + c) Automations ──────────── */}
      <div className="mt-8 grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
        <div className="hq-rise" style={{ animationDelay: "120ms" }}>
          <SectionHeader label="Live" title="Happening now" />
          <Panel className="p-5">
            {!loaded ? (
              <div className="space-y-3">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : data.events.length === 0 ? (
              <EmptyState
                icon={<Activity className="w-6 h-6" />}
                title="Quiet — no events yet."
                hint="Activity from Hermes will stream in here."
              />
            ) : (
              <div>
                {data.events.slice(0, 8).map((ev) => (
                  <EventRow key={ev.id} ev={ev} />
                ))}
              </div>
            )}
          </Panel>
        </div>

        <div className="hq-rise" style={{ animationDelay: "180ms" }}>
          <SectionHeader label="Scheduled" title="Automations" />
          <div className="flex flex-col gap-2.5">
            {!loaded ? (
              <>
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
              </>
            ) : data.crons.length === 0 ? (
              <Panel className="p-2">
                <EmptyState
                  icon={<Clock className="w-6 h-6" />}
                  title="No automations mirrored yet."
                  hint="Cron jobs synced by the bridge will show here with run status."
                />
              </Panel>
            ) : (
              data.crons.map((c) => (
                <Panel key={c.id} className="p-4">
                  <div className="flex items-center gap-3">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ background: doneTone(c.lastStatus || "") }} />
                    <div className="flex-1 min-w-0">
                      <p className="text-[13.5px] font-medium text-[var(--text)] truncate">{c.name}</p>
                      <p className="num text-[11px] text-[var(--text-3)] mt-0.5">
                        {c.schedule || "—"}
                        {c.lastRunAt && <> · last {timeAgo(c.lastRunAt)}</>}
                      </p>
                    </div>
                    <Pill tone={statusTone(c.lastStatus || "")}>
                      {c.lastStatus || "unknown"}
                    </Pill>
                  </div>
                  {c.lastError && (
                    <p className="mt-2 text-[12px] text-[var(--down)] leading-snug line-clamp-2">{c.lastError}</p>
                  )}
                </Panel>
              ))
            )}
          </div>
        </div>
      </div>

      {/* ── d) Pipelines ───────────────────────────────── */}
      <div className="mt-8 hq-rise" style={{ animationDelay: "240ms" }}>
        <SectionHeader label="Pipelines" title="Where things stand" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <PipelineCard
            title="Outreach"
            icon={<GitBranch className="w-4 h-4" />}
            href="/outreach"
            total={data.outreachTotal}
            rows={outreachRows}
          />
          <PipelineCard
            title="Job search"
            icon={<CheckCircle2 className="w-4 h-4" />}
            href="/jobs"
            total={data.jobsTotal}
            rows={jobRows}
          />
        </div>
      </div>

      {/* ── e) Done recently ───────────────────────────── */}
      <div className="mt-8 hq-rise" style={{ animationDelay: "300ms" }}>
        <SectionHeader
          label="Shipped"
          title="Done recently"
          action={
            <a href="/hermes" className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--accent)]">
              All runs <ArrowUpRight className="w-3 h-3" />
            </a>
          }
        />
        <Panel className="p-5">
          {!loaded ? (
            <div className="space-y-3">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          ) : data.done.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="w-6 h-6" />}
              title="Nothing finished yet."
              hint="Completed Hermes runs will land here."
            />
          ) : (
            <div>
              {data.done.map((r) => (
                <div key={r.id} className="flex items-center gap-3 py-2.5 border-b border-[var(--line)] last:border-0">
                  <CheckCircle2 className="w-4 h-4 text-[var(--up)] shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] text-[var(--text-2)] leading-snug truncate">{r.title}</p>
                    {r.result && (
                      <p className="text-[12px] text-[var(--text-3)] leading-snug mt-0.5 line-clamp-1">{r.result}</p>
                    )}
                  </div>
                  <span className="num text-[10.5px] text-[var(--text-4)] shrink-0">
                    {timeAgo(r.finishedAt || r.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
