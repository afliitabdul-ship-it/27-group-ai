# 27 Group AI — AI Operating System

> Centralized AI platform for managing multiple business verticals through intelligent agents, human-supervised automation, and unified management.

---

## Phase 1 — Core Foundation ✅

This repository is the complete Phase 1 implementation.

### What's Built

| Layer | Status | Stack |
|-------|--------|-------|
| Monorepo | ✅ Ready | pnpm + Turborepo |
| Shared Types | ✅ Ready | TypeScript |
| Core API | ✅ Ready | Node.js + Express + TypeScript |
| Auth System | ✅ Ready | Supabase Auth + JWT |
| RBAC Middleware | ✅ Ready | Permission-based |
| Database Schema | ✅ Ready | PostgreSQL + Supabase |
| RLS Policies | ✅ Ready | Row Level Security |
| Approval Engine | ✅ Ready | Full state machine |
| Agent Factory | ✅ Ready | OpenAI function-calling loop |
| Task Runner | ✅ Ready | Async agent execution |
| Tool Registry | ✅ Ready | 5 tools (Phase 1) |
| Audit Logging | ✅ Ready | Every mutation logged |
| Dashboard | ✅ Ready | Next.js 14 + Tailwind |
| Automation | ✅ Ready | n8n workflows |
| Docker | ✅ Ready | Multi-stage build |

---

## Quick Start

### Prerequisites
- Node.js ≥ 20
- pnpm ≥ 9
- Supabase account (or local Supabase CLI)
- Docker (optional)

### 1. Clone and install

```bash
git clone https://github.com/your-org/27-group-ai.git
cd 27-group-ai
pnpm install
```

### 2. Configure environment

```bash
# Copy root env template
cp .env.example .env.local

# Copy dashboard env template
cp apps/dashboard/.env.example apps/dashboard/.env.local

# Fill in your values:
# - SUPABASE_URL
# - SUPABASE_ANON_KEY
# - SUPABASE_SERVICE_ROLE_KEY
# - OPENAI_API_KEY
# - ENCRYPTION_KEY (generate: openssl rand -base64 32)
```

### 3. Set up Supabase

```bash
# Install Supabase CLI
npm install -g supabase

# Link to your project
supabase link --project-ref YOUR_PROJECT_REF

# Push migrations (runs all 4 migration files)
supabase db push

# Bootstrap your first organization and admin user
# (Run this in Supabase SQL editor after creating your auth user)
SELECT bootstrap_platform(
  '27 Group AI',
  '27-group-ai',
  'your-email@example.com',
  'Your Name'
);
```

### 4. Generate TypeScript types from Supabase

```bash
pnpm db:types
```

### 5. Start development servers

```bash
# Start everything
pnpm dev

# Or start individually
pnpm api:dev          # API on http://localhost:4000
pnpm dashboard:dev    # Dashboard on http://localhost:3000
```

### 6. Start with Docker

```bash
cd infrastructure/docker
docker-compose up -d
```

---

## Project Structure

```
27-group-ai/
├── apps/
│   ├── api/                    # Node.js API (port 4000)
│   │   └── src/
│   │       ├── config/         # env.ts, supabase.ts
│   │       ├── middleware/     # auth, rbac, validate, audit, errorHandler
│   │       ├── routes/         # auth, projects, agents, tasks, approvals, users, reports
│   │       ├── services/       # approval, notification, audit services
│   │       ├── agents/         # AgentFactory, TaskRunner, Tool Registry
│   │       └── utils/          # logger, errors, response
│   └── dashboard/              # Next.js 14 (port 3000)
│       ├── app/
│       │   ├── (auth)/         # Login page
│       │   └── (platform)/     # Dashboard, Projects, Approvals, Agents...
│       ├── components/         # Sidebar, SummaryCards, PendingApprovals
│       ├── hooks/              # SWR hooks for API data
│       └── lib/                # Supabase clients, API client
├── packages/
│   └── shared-types/           # Entities, Permissions, API types
└── infrastructure/
    ├── supabase/migrations/    # 001 schema, 002 RLS, 003 roles, 004 functions
    ├── n8n/workflows/          # Approval notifier, cron jobs
    └── docker/docker-compose.yml
```

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | /v1/auth/login | Login |
| GET | /v1/auth/me | Current user + permissions |
| GET | /v1/projects | List projects |
| POST | /v1/projects | Create project |
| GET | /v1/projects/:id/stats | Project KPIs |
| GET | /v1/agents | List agents |
| POST | /v1/agents | Create agent |
| POST | /v1/agents/:id/execute | Dispatch agent task |
| GET | /v1/tasks | List tasks (with filters) |
| POST | /v1/tasks | Create task |
| GET | /v1/approvals | Pending approvals |
| POST | /v1/approvals/:id/approve | Approve action |
| POST | /v1/approvals/:id/reject | Reject action |
| GET | /v1/reports/summary | Platform metrics |

---

## User Roles

| Role | Scope | Key Permissions |
|------|-------|----------------|
| `super_admin` | Global | Everything |
| `project_manager` | Project | Approve actions, manage tasks, trigger workflows |
| `operator` | Project | Create tasks, read agents |
| `viewer` | Project | Read-only |

---

## Agent System

Agents are configured in the database — not hardcoded. Add a new agent via API or dashboard:

```json
POST /v1/agents
{
  "name": "Lead Qualifier",
  "role": "Real Estate Lead Qualification Specialist",
  "goal": "Qualify incoming leads based on budget, timeline, and property preferences",
  "tools": ["database_read", "web_search", "request_approval", "create_task"],
  "model": "gpt-4o",
  "temperature": 0.3,
  "project_id": "your-real-estate-project-id"
}
```

Then execute it:

```json
POST /v1/agents/:id/execute
{
  "task_description": "Qualify this lead: Ahmed Al Rashid, budget AED 2M, looking for 3-bed in Dubai Marina",
  "project_id": "your-real-estate-project-id",
  "priority": "high"
}
```

The agent will run, and if it needs to send a message to the lead, it will call `request_approval` — pausing execution until a human approves via the dashboard.

---

## Approval Flow

```
Agent needs to act
  → Creates approval record (status: pending)
  → Notifies project_manager via dashboard + email
  → Manager reviews full context in dashboard
  → Approves → Agent resumes execution
  → Rejects → Agent logs rejection reason, stops
  → Expired → Escalated, new approval auto-created
```

---

## What's Next (Phase 2)

- [ ] Job queue (BullMQ/Redis) for async agent tasks at scale
- [ ] WhatsApp + Email tools for agents
- [ ] First real business project onboarded (Real Estate)
- [ ] Multi-agent crews (Lead Gen → Research → Follow-up)
- [ ] Workflow builder UI
- [ ] Mobile-responsive dashboard improvements

---

## Environment Variables Reference

See `.env.example` for the full list with documentation.

---

*27 Group AI — Phase 1 Core Foundation*
*Build clean. Scale fast. Stay in control.*
