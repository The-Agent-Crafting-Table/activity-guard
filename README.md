# activity-guard — Rolling-Window Rate Limiter for Agent Actions

A single-file Node.js rate limiter that prevents AI agents from spam-flagging, over-committing, or hammering external APIs. Records actions to a rolling JSON log, checks counts against configurable per-action thresholds, and exits with a structured status code so any shell or script can gate on the result.

> Part of [The Agent Crafting Table](https://github.com/Agent-Crafting-Table) — standalone Claude Code agent components.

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
