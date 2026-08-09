#!/usr/bin/env node
/**
 * ERGO HQ pipeline mirror — extends the stock bridge.
 *
 * Parses the real pipeline sources on this machine into Postgres tables the
 * dashboard reads:
 *   - hermes cron list (default + ergo-box profiles) → "CronJobStatus"
 *   - ergo-box/marketing/send-log-*.md + hot-leads.md → "OutreachLead"
 *   - job auto-apply state (latest cron output dirs) → "JobApplication" (best-effort)
 *
 * Env: DATABASE_URL (required). Mirrors run on MIRROR_MS (default 120s).
 */
import pg from "pg";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const execFileP = promisify(execFile);
const MIRROR_MS = Number(process.env.PIPELINE_MIRROR_MS || 120000);
const ERGO_DIR = process.env.ERGO_DIR || "/home/hermes/ergo-box";
const MARKETING = path.join(ERGO_DIR, "marketing");
const HERMES = process.env.HERMES_BIN || "hermes";

const DB_URL = process.env.DATABASE_URL || "";
if (!DB_URL) { console.error("DATABASE_URL required"); process.exit(1); }
const pool = new pg.Pool({ connectionString: DB_URL, max: 3, ssl: { rejectUnauthorized: false } });
const q = (t, p) => pool.query(t, p);
const log = (...a) => console.log(new Date().toISOString(), ...a);

async function cli(args, timeout = 20000) {
  const { stdout } = await execFileP(HERMES, args, { timeout, maxBuffer: 4 * 1024 * 1024 });
  return stdout;
}
const strip = (s) => s.replace(/\x1b\[[0-9;]*m/g, "");

/* ── Crons → CronJobStatus ─────────────────────────────────────── */
function parseCronList(out, profile) {
  const text = strip(out);
  const jobs = [];
  // blocks start with "  <id> [status]"
  const re = /^ {2}([0-9a-f]{12}) \[(\w+)\]\s*\n([\s\S]*?)(?=^ {2}[0-9a-f]{12} \[|\s*$)/gm;
  let m;
  while ((m = re.exec(text))) {
    const [, id, active, block] = m;
    const grab = (k) => { const mm = block.match(new RegExp(`${k}:\\s+(.+)`)); return mm ? mm[1].trim() : null; };
    const lastLine = grab("Last run") || "";
    const lm = lastLine.match(/^(\S+)\s+(ok|failed|running|error)?/);
    jobs.push({
      id: `${profile}:${id}`,
      name: grab("Name") || id,
      schedule: grab("Schedule"),
      nextRunAt: grab("Next run"),
      lastRunAt: lm ? lm[1] : null,
      lastStatus: lm && lm[2] ? (lm[2] === "ok" ? "ok" : lm[2] === "failed" ? "failed" : "running") : (active === "paused" ? "paused" : null),
      lastError: null,
    });
  }
  return jobs;
}
const dt = (s) => { if (!s) return null; const d = new Date(s); return isNaN(d) ? null : d; };

async function mirrorCrons() {
  const seen = [];
  for (const profile of ["default", "ergo-box"]) {
    try {
      const args = profile === "default" ? ["cron", "list", "--all"] : ["-p", profile, "cron", "list", "--all"];
      const jobs = parseCronList(await cli(args), profile);
      for (const j of jobs) {
        seen.push(j.id);
        await q(
          `INSERT INTO "CronJobStatus" (id, name, schedule, "lastRunAt", "lastStatus", "lastError", "nextRunAt", "updatedAt")
           VALUES ($1,$2,$3,$4,$5,$6,$7, now())
           ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, schedule=EXCLUDED.schedule,
             "lastRunAt"=EXCLUDED."lastRunAt", "lastStatus"=EXCLUDED."lastStatus",
             "nextRunAt"=EXCLUDED."nextRunAt", "updatedAt"=now()`,
          [j.id, j.name.slice(0, 200), j.schedule, dt(j.lastRunAt), j.lastStatus, null, dt(j.nextRunAt)]
        );
      }
    } catch (e) { log(`cron mirror ${profile} failed:`, e.message.split("\n")[0]); }
  }
  if (seen.length) await q(`DELETE FROM "CronJobStatus" WHERE id <> ALL($1::text[])`, [seen]);
}

/* ── send-log + hot-leads → OutreachLead ───────────────────────── */
function statusFromNotes(notes) {
  if (/HOT/i.test(notes)) return "hot";
  if (/nurture/i.test(notes)) return "nurture";
  if (/RESPUESTA|Conversación/i.test(notes)) return "replied";
  if (/follow-up|FU /i.test(notes)) return "followup_due";
  return "contacted";
}

async function mirrorOutreach() {
  const leads = new Map(); // email -> lead
  // 1) send-log queue section: "N. email — Name (state notes)"
  try {
    const logFile = fs.readdirSync(MARKETING).filter((f) => /^send-log-.*\.md$/.test(f)).sort().pop();
    const txt = fs.readFileSync(path.join(MARKETING, logFile), "utf8");
    const queue = txt.match(/## Verified-email leads[\s\S]*?(?=\n## |$)/);
    if (queue) {
      for (const line of queue[0].split("\n")) {
        const m = line.match(/^\d+\.\s+(\S+@\S+)\s+—\s+([^(\n]+)\s*(?:\(([^)]*)\))?\s*(?:←\s*\*\*(.*?)\*\*)?/);
        if (!m) continue;
        const [, email, name, parens, arrow] = m;
        const notes = [parens, arrow].filter(Boolean).join(" · ");
        const dm = notes.match(/(\d{4}-\d{2}-\d{2})/g);
        leads.set(email.toLowerCase(), {
          email: email.toLowerCase(), boxName: name.trim(), status: statusFromNotes(notes),
          notes: notes || null, lastContactAt: dm ? dt(dm[0]) : null, due: /Due (\d{4}-\d{2}-\d{2})/.exec(notes)?.[1] || null,
        });
      }
    }
  } catch (e) { log("send-log parse failed:", e.message.split("\n")[0]); }
  // 2) hot-leads.md: "## Name — email" + field bullets
  try {
    const txt = fs.readFileSync(path.join(MARKETING, "hot-leads.md"), "utf8");
    for (const m of txt.matchAll(/^## (.+?)\s*—\s*(\S+@\S+|WhatsApp[^\n]*)\n([\s\S]*?)(?=^## |\s*$)/gm)) {
      const [, name, emailRaw, block] = m;
      const f = (k) => { const mm = block.match(new RegExp(`^- ${k}:\\s*(.+)$`, "m")); return mm ? mm[1].trim() : null; };
      const email = emailRaw.toLowerCase();
      const prev = leads.get(email) || {};
      leads.set(email, {
        email, boxName: name.trim(),
        contact: f("Contact") || prev.contact || null,
        status: (f("Status") || prev.status || "hot").toLowerCase(),
        notes: [f("Summary"), f("Next action")].filter(Boolean).join(" — ") || prev.notes || null,
        lastContactAt: dt((f("Received") || "").slice(0, 10)) || prev.lastContactAt || null,
        due: f("Due") || prev.due || null,
      });
    }
  } catch (e) { log("hot-leads parse failed:", e.message.split("\n")[0]); }

  const seen = [];
  for (const l of leads.values()) {
    seen.push(l.email);
    await q(
      `INSERT INTO "OutreachLead" (id, "boxName", contact, email, status, "lastContactAt", "nextFollowUpAt", notes, "createdAt", "updatedAt")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8, now(), now())
       ON CONFLICT (id) DO UPDATE SET "boxName"=EXCLUDED."boxName", contact=EXCLUDED.contact,
         status=EXCLUDED.status, "lastContactAt"=EXCLUDED."lastContactAt",
         "nextFollowUpAt"=EXCLUDED."nextFollowUpAt", notes=EXCLUDED.notes, "updatedAt"=now()`,
      [l.email, l.boxName.slice(0, 200), l.contact, l.email, l.status, l.lastContactAt, dt(l.due), l.notes]
    );
  }
  if (seen.length) await q(`DELETE FROM "OutreachLead" WHERE id <> ALL($1::text[])`, [seen]);
}

/* ── tick ──────────────────────────────────────────────────────── */
async function tick() {
  try { await mirrorCrons(); } catch (e) { log("crons err", e.message); }
  try { await mirrorOutreach(); } catch (e) { log("outreach err", e.message); }
}
async function main() {
  log(`pipeline-mirror up · mirror=${MIRROR_MS}ms · dir=${ERGO_DIR}`);
  await tick();
  setInterval(() => tick().catch((e) => log("tick", e.message)), MIRROR_MS);
}
main().catch((e) => { console.error("fatal", e); process.exit(1); });
