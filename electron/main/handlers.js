const { spawn } = require('child_process');
const { createParser } = require('./progress-parser');

const WORK_DIR = process.env.FOCUS_WORK_DIR || '/home/abrecan/dev/FOCUS-AUTO';
const CLAUDE_MODEL = process.env.CLAUDE_MODEL || 'claude-opus-4-7';

// Tracks active subprocess per issue so we can cancel it.
const active = new Map();

function runSkill(issueKey, skill, onEvent) {
  return new Promise((resolve) => {
    onEvent({ type: 'processing-start', skill });
    const proc = spawn('claude', ['--model', CLAUDE_MODEL, '-p', `/${skill} ${issueKey}`], {
      cwd: WORK_DIR,
      env: { ...process.env },
    });
    active.set(issueKey, proc);

    const stdoutParser = createParser(skill, onEvent);
    const stderrParser = createParser(skill, onEvent);

    proc.stdout.on('data', d => stdoutParser(d.toString()));
    proc.stderr.on('data', d => stderrParser(d.toString()));
    proc.on('close', (code, signal) => {
      active.delete(issueKey);
      const cancelled = signal === 'SIGTERM' || signal === 'SIGKILL';
      onEvent({
        type: 'processing-end',
        outcome: cancelled ? 'cancelled' : code === 0 ? 'success' : 'error',
        exitCode: code,
        signal,
      });
      resolve({ code, signal, cancelled });
    });
  });
}

function cancelSkill(issueKey) {
  const proc = active.get(issueKey);
  if (!proc) return false;
  proc.kill('SIGTERM');
  return true;
}

module.exports = { runSkill, cancelSkill };
