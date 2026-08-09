import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

// ─── ERGO HQ seed ────────────────────────────────────────────────
// Seeds the pipeline tables + a few hermes bus rows so the dashboard
// has something to show before the bridge has synced real data.

const DEFAULT_AGENTS = [
  { id: 'max', name: 'Max', emoji: '🐺', role: 'Chief of Staff · Orchestrator' },
  { id: 'sage', name: 'Sage', emoji: '🌿', role: 'Outreach · Research' },
  { id: 'knox', name: 'Knox', emoji: '🔐', role: 'Ops · Automations' },
  { id: 'nova', name: 'Nova', emoji: '⭐', role: 'Instagram · Content' },
  { id: 'pixel', name: 'Pixel', emoji: '🎨', role: 'Web App Specialist' },
]

async function seedAgentStates() {
  for (const a of DEFAULT_AGENTS) {
    await prisma.agentState.upsert({
      where: { id: a.id },
      update: {},
      create: { id: a.id, name: a.name, emoji: a.emoji, role: a.role, status: 'offline', tasksCompleted: 0, totalCost: 0, recentActivity: [] },
    })
  }
  console.log(`🤖 Seeded ${DEFAULT_AGENTS.length} agent states`)
}

async function seedCronStatus() {
  const jobs = [
    { id: 'daily-brief', name: 'Daily brief', schedule: '0 8 * * *', lastStatus: 'ok' },
    { id: 'outreach-followups', name: 'Outreach follow-ups', schedule: '0 9 * * 1-5', lastStatus: 'ok' },
    { id: 'ig-content-idea', name: 'IG content idea', schedule: '0 10 * * *', lastStatus: 'ok' },
    { id: 'floor-tech-budget', name: 'Floor-tech budget PDF', schedule: '0 7 1 * *', lastStatus: 'ok' },
  ]
  for (const j of jobs) {
    await prisma.cronJobStatus.upsert({
      where: { id: j.id },
      update: { name: j.name, schedule: j.schedule, lastStatus: j.lastStatus, lastRunAt: new Date() },
      create: { id: j.id, name: j.name, schedule: j.schedule, lastStatus: j.lastStatus, lastRunAt: new Date() },
    })
  }
  console.log(`⏰ Seeded ${jobs.length} cron jobs`)
}

async function seedOutreach() {
  const leads = [
    { boxName: 'Iron Temple CrossFit', city: 'Austin, TX', status: 'contacted' },
    { boxName: 'Forge Athletics', city: 'Denver, CO', status: 'followup_due', nextFollowUpAt: new Date(Date.now() + 86400000) },
    { boxName: 'Primal Fitness', city: 'Nashville, TN', status: 'replied' },
    { boxName: 'Rogue Box', city: 'Portland, OR', status: 'hot', nextFollowUpAt: new Date(Date.now() + 86400000 * 2) },
    { boxName: 'Northside CrossFit', city: 'Chicago, IL', status: 'visit_scheduled' },
    { boxName: 'Steel Mill Gym', city: 'Pittsburgh, PA', status: 'client' },
    { boxName: 'Old Town Athletics', city: 'Savannah, GA', status: 'dead' },
  ]
  for (const l of leads) {
    await prisma.outreachLead.create({ data: l })
  }
  console.log(`📞 Seeded ${leads.length} outreach leads`)
}

async function seedJobs() {
  const jobs = [
    { title: 'Senior Product Designer', company: 'Figma', roleLevel: 'Senior', decision: 'auto_sent', atsScore: 84, appliedAt: new Date(Date.now() - 86400000 * 2) },
    { title: 'Staff Product Designer', company: 'Linear', roleLevel: 'Staff', decision: 'auto_sent', atsScore: 91, appliedAt: new Date(Date.now() - 86400000) },
    { title: 'Lead Product Designer', company: 'Notion', roleLevel: 'Lead', decision: 'held', atsScore: 72 },
    { title: 'Principal Designer', company: 'Anthropic', roleLevel: 'Principal', decision: 'held', atsScore: 68 },
    { title: 'Head of Design', company: 'Ramp', roleLevel: 'Head', decision: 'skipped_rtw', atsScore: 41 },
    { title: 'Product Designer', company: 'Stripe', roleLevel: null, decision: 'pending', atsScore: 55 },
  ]
  for (const j of jobs) {
    await prisma.jobApplication.create({ data: j })
  }
  console.log(`💼 Seeded ${jobs.length} job applications`)
}

async function seedBus() {
  await prisma.agentRequest.create({
    data: {
      origin: 'hermes',
      kind: 'oneshot',
      title: 'Draft outreach email for Iron Temple CrossFit',
      prompt: 'Write a short cold email introducing ERGO BOX maintenance services, referencing their box name.',
      status: 'done',
      sideEffecting: false,
      finishedAt: new Date(Date.now() - 3600000),
    },
  })
  await prisma.agentRequest.create({
    data: {
      origin: 'web',
      kind: 'kanban',
      title: 'Build floor-tech budget PDF for Q3',
      prompt: 'Generate the floor construction budget PDF.',
      sideEffecting: true,
      status: 'awaiting_approval',
    },
  })
  await prisma.agentEvent.create({
    data: { kind: 'run', title: 'Bridge polled — no queued requests', level: 'info', agent: 'hermes' },
  })
  await prisma.agentEvent.create({
    data: { kind: 'activity', title: 'Outreach follow-ups scanned: 1 due', level: 'up', agent: 'sage' },
  })
  console.log('🚌 Seeded agent request/event rows')
}

async function main() {
  console.log('🌱 Starting ERGO HQ data seed...\n')
  await seedAgentStates()
  await seedCronStatus()
  await seedOutreach()
  await seedJobs()
  await seedBus()
  console.log('\n✅ All done! ERGO HQ database is seeded.')
}

main()
  .catch((e) => { console.error('❌ Seed failed:', e); process.exit(1) })
  .finally(() => prisma.$disconnect())
