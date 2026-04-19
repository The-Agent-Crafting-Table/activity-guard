# activity-guard — Rolling-Window Rate Limiter for Agent Actions

A single-file Node.js rate limiter that prevents AI agents from spam-flagging, over-committing, or hammering external APIs. Records actions to a rolling JSON log, checks counts against configurable per-action thresholds, and exits with a structured status code so any shell or script can gate on the result.

> Part of [The Agent Crafting Table](https://github.com/The-Agent-Crafting-Table) — standalone agent system components for Claude Code.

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

### In a Claude Code CLAUDE.md (or any shell script)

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

## Default Thresholds

| Action | Max | Window | Warn at |
|---|---|---|---|
| `git_commit` | 3 | 24h | 2 |
| `git_push` | 5 | 24h | 3 |
| `api_call:github` | 20 | 1h | 15 |
| `api_call:discord` | 30 | 1h | 25 |
| `api_call:gmail` | 20 | 1h | 15 |
| `email_sent` | 10 | 24h | 7 |
| `cron_trigger` | 10 | 1h | 8 |
| `file_delete` | 20 | 24h | 15 |

Change these in the `THRESHOLDS` object at the top of the file. Add any action name you want tracked — actions without a threshold entry always return OK.

## Log Format

`data/activity-log.json` is a flat JSON array, pruned to 7 days on every write:

```json
[
  { "ts": 1713523200, "action": "git_commit", "note": "feat: add auth", "date": "2026-04-19" },
  { "ts": 1713526800, "action": "api_call:github", "note": "PR #42", "date": "2026-04-19" }
]
```

## Customizing Action Names

Action names are freeform strings. Use namespacing (`api_call:github`, `api_call:stripe`) to group related actions under different limits. The `check` and `log` commands both accept any string — only names with entries in `THRESHOLDS` are rate-limited; others are logged but always return OK.

## Status View

```
📊 Activity Guard Status

  ✅ git_commit           1/3 today
  ⚠️  api_call:github     16/20 last 1h

  Thresholds:
    git_commit             max=3 warn=2 window=24h
    git_push               max=5 warn=3 window=24h
    ...

  Recent entries (latest first):
    2026-04-19 14:32  git_commit  — feat: add auth
    2026-04-19 14:15  api_call:github  — PR #42
```
