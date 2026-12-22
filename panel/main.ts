import { connectHost } from '@openchamber/sdk';
import { applyHostReady, mountButton } from '@openchamber/sdk/ui';
import type { Estimate, Mode } from '../service/dubias';

type Status = {
  provider?: string;
  model?: string;
  reason?: string;
  failure?: string;
  running?: Mode;
  estimate: Estimate | null;
};

const host = connectHost();
const result = document.querySelector('#result')!;
const pair = document.querySelector('#pair')!;
const last = document.querySelector('#last')!;
const message = document.querySelector('#message')!;
const reference = document.querySelector<HTMLElement>('#reference')!;
const full = mountButton(document.querySelector<HTMLElement>('#full')!, {
  label: 'Estimate with Dubias (full)',
  variant: 'secondary',
  disabled: true,
  onClick: () => void run('full'),
});
const eco = mountButton(document.querySelector<HTMLElement>('#eco')!, {
  label: 'Estimate with Dubias (1 pass ECO)',
  variant: 'secondary',
  disabled: true,
  onClick: () => void run('eco'),
});

let selected: string | undefined;
let request = 0;
let status: Status | undefined;
let submitting = false;
let localError = '';
let locale = 'en';

function render() {
  const estimate = status?.estimate;
  const running = status?.running;
  const disabled = !status || !!status.reason || !!running || submitting;
  const mode = estimate?.mode === 'eco' ? 'Dubias ECO' : 'Dubias full';

  result.textContent = estimate?.candidate ?? 'Not estimated yet';
  pair.textContent = status?.provider && status.model
    ? `Provider: ${status.provider}\nModel: ${status.model}`
    : selected ?? 'Open a session with a model to get started.';
  last.textContent = estimate ? `Last estimation: ${new Date(estimate.finishedAt).toLocaleDateString(locale)} (${mode})` : '';
  reference.hidden = !estimate;
  if (estimate) {
    let detail = `${estimate.samples} ${estimate.samples === 1 ? 'sample' : 'samples'}`;
    if (estimate.probability !== null) {
      detail += ` · ${new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 }).format(estimate.probability)} within the reference bank`;
    }
    reference.textContent = `${detail}. Closest reference match; model identity is unverified.`;
  }
  message.textContent = localError || status?.reason || status?.failure
    || (running || submitting ? 'Estimating…' : '');
  full.update({ disabled });
  eco.update({ disabled });
}

async function refresh() {
  if (!selected) return;
  const revision = ++request;
  try {
    const reply = await host.serviceRequest({ method: 'GET', path: '/estimate', query: { pair: selected } });
    const data = JSON.parse(reply.body) as Status;
    if (revision !== request) return;
    if (reply.status !== 200) throw new Error(data.reason);
    status = data;
  } catch {
    if (revision !== request) return;
    status = undefined;
    localError = 'Could not load the estimate. Reopen this panel to try again.';
  }
  render();
}

async function run(mode: Mode) {
  if (!selected || !status || status.reason || status.running || submitting) return;
  const pairAtStart = selected;
  submitting = true;
  localError = '';
  render();
  try {
    const reply = await host.serviceRequest({ method: 'POST', path: '/estimate', query: { pair: selected, mode } });
    if (reply.status !== 202 && selected === pairAtStart) {
      localError = JSON.parse(reply.body).reason || 'Could not start the estimate.';
    }
  } catch {
    if (selected === pairAtStart) localError = 'Could not reach the estimator.';
  } finally {
    if (selected === pairAtStart) {
      submitting = false;
      await refresh();
    }
  }
}

function select(pair: string | undefined) {
  if (selected === pair) return;
  selected = pair;
  request += 1;
  status = undefined;
  submitting = false;
  localError = '';
  render();
  void refresh();
}

host.onReady((context) => {
  applyHostReady(context, document.documentElement);
  locale = context.locale || 'en';
  select(context.session?.model);
  render();
});
host.onSession((session) => select(session?.model));
host.onSettings(() => {
  localError = '';
  void refresh();
});
host.onServiceEvent(({ topic, data }) => {
  if (topic === 'estimate-changed' && data === selected) {
    localError = '';
    void refresh();
  }
});

new ResizeObserver(([entry]) => {
  void host.setHeight(Math.ceil(entry.target.getBoundingClientRect().height)).catch(() => {});
}).observe(document.querySelector('main')!);
