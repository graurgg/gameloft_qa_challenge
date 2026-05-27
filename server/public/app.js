/* global document, fetch, setTimeout, clearTimeout */
const $ = (sel) => document.querySelector(sel);

const els = {
  runBtn: $('#run-btn'),
  reportLink: $('#report-link'),
  reportFrame: $('#report-frame'),
  statusValue: $('#status-value'),
  runId: $('#run-id'),
  duration: $('#duration'),
  result: $('#result'),
  summaryEmpty: $('#summary-empty'),
  summaryTable: $('#summary-table'),
  summaryBody: $('#summary-body'),
};

const fmtDuration = (ms) => {
  if (ms == null) return '—';
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
};

const setStatus = (label, klass) => {
  els.statusValue.textContent = label;
  els.statusValue.className = 'status-value ' + (klass || '');
};

let pollTimer = null;
let lastSummaryRunId = -1;

async function poll() {
  let s;
  try {
    s = await fetch('/status').then((r) => r.json());
  } catch (err) {
    console.error('status fetch failed', err);
    pollTimer = setTimeout(poll, 1500);
    return;
  }

  if (s.status === 'running') {
    setStatus('running', 'running');
    els.runBtn.disabled = true;
    els.runBtn.textContent = 'Running…';
  } else if (s.status === 'done') {
    const passed = s.exitCode === 0;
    setStatus(passed ? 'passed' : 'failed', passed ? 'done' : 'failed');
    els.runBtn.disabled = false;
    els.runBtn.textContent = 'Run tests';
    els.reportLink.setAttribute('aria-disabled', 'false');
  } else {
    setStatus('idle', '');
    els.runBtn.disabled = false;
    els.runBtn.textContent = 'Run tests';
  }

  els.runId.textContent = s.runId || '—';
  els.duration.textContent = fmtDuration(s.durationMs);
  if (s.status === 'done') {
    els.result.textContent = s.exitCode === 0 ? 'all passed' : `exit ${s.exitCode}`;
  } else if (s.status === 'running') {
    els.result.textContent = '…';
  }

  if (s.status === 'done' && s.runId !== lastSummaryRunId) {
    lastSummaryRunId = s.runId;
    await renderSummary();
    refreshReportFrame();
  }

  // Keep polling while a run is in progress; otherwise back off.
  pollTimer = setTimeout(poll, s.status === 'running' ? 800 : 4000);
}

function refreshReportFrame() {
  // Cache-bust the iframe so a new run replaces the embedded report.
  els.reportFrame.src = `/report/index.html?ts=${Date.now()}`;
}

async function renderSummary() {
  let json;
  try {
    json = await fetch('/summary').then((r) => (r.ok ? r.json() : null));
  } catch {
    json = null;
  }
  if (!json) {
    els.summaryEmpty.textContent = 'Report ready, but JSON summary was not found.';
    return;
  }

  const rows = [];
  const walk = (suites) => {
    if (!suites) return;
    for (const suite of suites) {
      walk(suite.suites);
      for (const spec of suite.specs ?? []) {
        for (const t of spec.tests ?? []) {
          const result = t.results?.[0];
          if (!result) continue;
          rows.push({
            file: spec.file || suite.file || '',
            title: spec.title,
            duration: result.duration,
            status: result.status,
          });
        }
      }
    }
  };
  walk(json.suites);

  if (rows.length === 0) {
    els.summaryEmpty.hidden = false;
    els.summaryTable.hidden = true;
    return;
  }

  els.summaryEmpty.hidden = true;
  els.summaryTable.hidden = false;

  els.summaryBody.innerHTML = rows
    .map((r) => {
      const klass =
        r.status === 'passed' ? 'status-pass'
          : r.status === 'failed' || r.status === 'timedOut' ? 'status-fail'
          : 'status-skip';
      return `
        <tr>
          <td><span class="spec-path">${escapeHtml(r.file)}</span></td>
          <td>${escapeHtml(r.title)}</td>
          <td class="num">${fmtDuration(r.duration)}</td>
          <td class="${klass}">${r.status}</td>
        </tr>`;
    })
    .join('');
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

els.runBtn.addEventListener('click', async () => {
  els.runBtn.disabled = true;
  els.runBtn.textContent = 'Starting…';
  try {
    const r = await fetch('/run', { method: 'POST' });
    if (!r.ok && r.status !== 409) {
      const err = await r.json().catch(() => ({}));
      alert('Failed to start run: ' + (err.error || r.statusText));
    }
  } catch (err) {
    alert('Could not reach server: ' + err.message);
  } finally {
    if (pollTimer) clearTimeout(pollTimer);
    poll();
  }
});

// Initial state probe + try to load an existing report into the iframe.
poll();
fetch('/report/index.html', { method: 'HEAD' })
  .then((r) => {
    if (r.ok) {
      refreshReportFrame();
      els.reportLink.setAttribute('aria-disabled', 'false');
      renderSummary();
      lastSummaryRunId = 0;
    }
  })
  .catch(() => {});
