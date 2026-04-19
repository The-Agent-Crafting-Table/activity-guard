#!/usr/bin/env node
// activity-guard.js — self-regulating rate limiter for external actions
// Prevents spam flags and over-triggering by tracking rolling-window action counts

const fs = require('fs');
const path = require('path');

const LOG_FILE = path.join(__dirname, '../data/activity-log.json');
const PRUNE_DAYS = 7;

const THRESHOLDS = {
  git_commit:         { max: 3,  windowHours: 24, warn: 2 },
  git_push:           { max: 5,  windowHours: 24, warn: 3 },
  'api_call:github':  { max: 20, windowHours: 1,  warn: 15 },
  'api_call:discord': { max: 30, windowHours: 1,  warn: 25 },
  'api_call:gmail':   { max: 20, windowHours: 1,  warn: 15 },
  email_sent:         { max: 10, windowHours: 24, warn: 7 },
  cron_trigger:       { max: 10, windowHours: 1,  warn: 8 },
  file_delete:        { max: 20, windowHours: 24, warn: 15 },
};

// ── helpers ──────────────────────────────────────────────────────────────────

function loadLog() {
  if (!fs.existsSync(LOG_FILE)) return [];
  try {
    return JSON.parse(fs.readFileSync(LOG_FILE, 'utf8'));
  } catch {
    return [];
  }
}

function saveLog(entries) {
  const cutoff = Date.now() - PRUNE_DAYS * 24 * 60 * 60 * 1000;
  const pruned = entries.filter(e => e.ts * 1000 >= cutoff);
  fs.writeFileSync(LOG_FILE, JSON.stringify(pruned, null, 2));
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function countInWindow(entries, action, windowHours) {
  const cutoff = Date.now() - windowHours * 60 * 60 * 1000;
  return entries.filter(e => e.action === action && e.ts * 1000 >= cutoff).length;
}

function windowLabel(windowHours) {
  return windowHours >= 24 ? 'today' : `last ${windowHours}h`;
}

// ── commands ─────────────────────────────────────────────────────────────────

function cmdLog(action, note = '') {
  const entries = loadLog();
  entries.push({
    ts: Math.floor(Date.now() / 1000),
    action,
    note,
    date: today(),
  });
  saveLog(entries);

  const threshold = THRESHOLDS[action];
  if (threshold) {
    const count = countInWindow(entries, action, threshold.windowHours);
    const label = windowLabel(threshold.windowHours);
    console.log(`📝 Logged: ${action} (${count}/${threshold.max} ${label})${note ? ` — ${note}` : ''}`);
  } else {
    console.log(`📝 Logged: ${action}${note ? ` — ${note}` : ''} (no threshold defined)`);
  }
}

function cmdCheck(action) {
  const threshold = THRESHOLDS[action];
  if (!threshold) {
    console.log(`✅ OK: ${action} — no threshold configured`);
    process.exit(0);
  }

  const entries = loadLog();
  const count = countInWindow(entries, action, threshold.windowHours);
  const label = windowLabel(threshold.windowHours);
  const display = `${action} (${count}/${threshold.max} ${label})`;

  if (count >= threshold.max) {
    const unit = threshold.windowHours >= 24 ? 'tomorrow' : `${threshold.windowHours}h window reset`;
    console.log(`🚫 BLOCK: ${display} — daily limit reached, wait until ${unit} or get explicit approval`);
    process.exit(2);
  } else if (count >= threshold.warn) {
    console.log(`⚠️  WARN: ${display} — approaching limit, batch remaining changes`);
    process.exit(1);
  } else {
    console.log(`✅ OK: ${display}`);
    process.exit(0);
  }
}

function cmdStatus() {
  const entries = loadLog();
  const now = Date.now();

  console.log('📊 Activity Guard Status\n');

  const allActions = new Set([
    ...Object.keys(THRESHOLDS),
    ...entries.map(e => e.action),
  ]);

  let hasActivity = false;

  for (const action of [...allActions].sort()) {
    const threshold = THRESHOLDS[action];
    if (!threshold) continue;

    const count = countInWindow(entries, action, threshold.windowHours);
    if (count === 0) continue;

    hasActivity = true;
    const label = windowLabel(threshold.windowHours);
    const pct = count / threshold.max;
    const bar = pct >= 1 ? '🚫' : pct >= threshold.warn / threshold.max ? '⚠️ ' : '✅';
    console.log(`  ${bar} ${action.padEnd(22)} ${count}/${threshold.max} ${label}`);
  }

  if (!hasActivity) {
    console.log('  (no activity in current windows)');
  }

  console.log('\n  Thresholds:');
  for (const [action, t] of Object.entries(THRESHOLDS)) {
    const label = t.windowHours >= 24 ? '24h' : `${t.windowHours}h`;
    console.log(`    ${action.padEnd(22)} max=${t.max} warn=${t.warn} window=${label}`);
  }

  // Recent log tail
  const recent = entries.slice(-10).reverse();
  if (recent.length > 0) {
    console.log('\n  Recent entries (latest first):');
    for (const e of recent) {
      const d = new Date(e.ts * 1000).toISOString().replace('T', ' ').slice(0, 16);
      console.log(`    ${d}  ${e.action}${e.note ? `  — ${e.note}` : ''}`);
    }
  }
}

// ── main ─────────────────────────────────────────────────────────────────────

const [,, cmd, ...args] = process.argv;

switch (cmd) {
  case 'log':
    if (!args[0]) { console.error('Usage: activity-guard.js log <action> [note]'); process.exit(1); }
    cmdLog(args[0], args.slice(1).join(' '));
    break;
  case 'check':
    if (!args[0]) { console.error('Usage: activity-guard.js check <action>'); process.exit(1); }
    cmdCheck(args[0]);
    break;
  case 'status':
    cmdStatus();
    break;
  default:
    console.log('Usage:');
    console.log('  activity-guard.js log <action> [note]   — record an action');
    console.log('  activity-guard.js check <action>        — check if safe (exit 0=ok, 1=warn, 2=block)');
    console.log('  activity-guard.js status                — show activity summary');
    console.log('\nTracked actions:', Object.keys(THRESHOLDS).join(', '));
    process.exit(1);
}
