# activity-guard — Rolling-Window Rate Limiter for Agent Actions

A single-file Node.js rate limiter that prevents AI agents from spam-flagging, over-committing, or hammering external APIs. Records actions to a rolling JSON log, checks counts against configurable per-action thresholds, and exits with a structured status code so any shell or script can gate on the result.

> Part of [The Agent Crafting Table](https://github.com/Agent-Crafting-Table) — standalone Claude Code agent components.

## How It Works

```mermaid
flowchart TD
    A[Agent wants to perform action
e.g. git_commit, email_sent, api_call] --> B[activity-guard.js check action]
    B --> C[Read data/activity-log.json
rolling 7-day log]
    C --> D[Count actions in window
per configured threshold]

    D --> E{Compare to limits}
    E -->|count < soft threshold| F[exit 0: OK
action within limits]
    E -->|count >= soft threshold
< hard limit| G[exit 1: WARN
approaching limit — batch remaining work]
    E -->|count >= hard limit| H[exit 2: BLOCK
limit reached — do not proceed]

    F --> I[Agent proceeds]
    I --> J[activity-guard.js log action description]
    J --> K[Append to activity-log.json
with timestamp]

    G --> L{Agent decides}
    L -->|batch remaining| I
    L -->|stop| M[Agent halts, schedules for later]
    H --> M

    subgraph "Rolling Window"
        C --> C1[Prune entries older than window
e.g. last 24h or last 1h]
        C1 --> D
    end
```

```mermaid
graph LR
    subgraph "Default Thresholds"
        T1[git_commit: 3/day]
        T2[git_push: 2/day]
        T3[email_sent: 10/day]
        T4[api_call:github: 20/hour]
        T5[api_call:external: 50/hour]
    end

    subgraph "Status Output"
        S1["✅ OK: git_commit (1/3 today)"]
        S2["⚠️  WARN: api_call:github (16/20 last 1h)"]
        S3["🚫 BLOCK: email_sent (10/10 today)"]
    end
```

## Drop-in

```bash
# Copy to your agent workspace
cp activity-guard.js /your/workspace/scripts/activity-guard.js
```

Add to your `CLAUDE.md` (or `AGENTS.md`):

```markdown
## Activity Guard
- Check before: git commits, pushes, emails, API calls
- `node scripts/activity-guard.js check <action>` → WARN: batch remaining | BLOCK: stop
- Log after: `node scripts/activity-guard.js log <action> "description"`
```

## Why

Autonomous agents that can push code, send emails, and call APIs need guardrails that don't require a human to review every action. `activity-guard` gives you:

- **Hard limits** — block when an action count exceeds the max for its window (e.g. max 3 git commits per 24h)
- **Soft warnings** — warn when approaching the limit so the agent can batch remaining work
- **Audit trail** — rolling 7-day JSON log of everything the agent did

## Exit Codes

| Code | Meaning |
|---|---|
| 0 | OK — action is within limits |
| 1 | Warn — approaching limit, batch remaining work |
| 2 | Block — limit reached, do not proceed |

## Usage

```bash
# Check before doing something
node activity-guard.js check git_commit
# exit 0 = ok, 1 = warn, 2 = blocked

# Log after doing it
node activity-guard.js log git_commit "feat: add user auth"

# View current activity
node activity-guard.js status
```

### In a CLAUDE.md or shell script

```bash
# Before committing:
node scripts/activity-guard.js check git_commit || exit 1
git commit -m "..."
node scripts/activity-guard.js log git_commit "message"
```

### Typical output

```
✅ OK: git_commit (1/3 today)
⚠️  WARN: api_call:github (16/20 last 1h) — approaching limit, batch remaining changes
🚫 BLOCK: email_sent (10/10 today) — daily limit reached, wait until tomorrow or get explicit approval
```

## Requirements

- Node.js 16+
- Zero runtime dependencies
- Creates `data/activity-log.json` relative to the script's parent directory
