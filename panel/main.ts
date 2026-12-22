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
const choose = document.querySelector<HTMLButtonElement>('#choose')!;
const last = document.querySelector('#last')!;
const message = document.querySelector('#message')!;
const reference = document.querySelector<HTMLElement>('#reference')!;
const confirmation = document.querySelector<HTMLElement>('#confirmation')!;
const confirmationText = document.querySelector('#confirmation-text')!;
const actionButtons = document.querySelector<HTMLElement>('main > .buttons')!;
const full = mountButton(document.querySelector<HTMLElement>('#full')!, {
  label: 'Estimate with Dubias (full)',
  variant: 'secondary',
  disabled: true,
  onClick: () => askToRun('full'),
});
const eco = mountButton(document.querySelector<HTMLElement>('#eco')!, {
  label: 'Estimate with Dubias (1 pass ECO)',
  variant: 'secondary',
  disabled: true,
  onClick: () => askToRun('eco'),
});
const confirm = mountButton(document.querySelector<HTMLElement>('#confirm')!, {
  label: 'Continue with estimate',
  onClick: () => {
    const mode = pendingMode;
    pendingMode = undefined;
    confirmation.hidden = true;
    if (mode) void run(mode);
  },
});
const cancel = mountButton(document.querySelector<HTMLElement>('#cancel')!, {
  label: 'Cancel',
  variant: 'outline',
  onClick: () => {
    pendingMode = undefined;
    confirmation.hidden = true;
    render();
  },
});

let selected: string | undefined;
let selectedSession: string | undefined;
let directory: string | undefined;
let request = 0;
let status: Status | undefined;
let submitting = false;
let pendingMode: Mode | undefined;
let localError = '';
let locale = 'en';

function render() {
  const storedEstimate = status?.estimate;
  const estimate = storedEstimate ?? null;
  const running = status?.running;
  const disabled = !selected || !status || !!status.reason || !!running || submitting;
  const mode = estimate?.mode === 'eco' ? 'Dubias ECO' : 'Dubias full';

  result.textContent = estimate?.candidate ?? 'Not estimated yet';
  pair.textContent = selected ?? 'Open a session with a model to get started.';
  choose.hidden = !selected || !host.pickModel;
  choose.disabled = submitting;
  last.textContent = estimate ? `Last estimation: ${new Date(estimate.finishedAt).toLocaleDateString(locale)} (${mode})` : '';
  reference.hidden = !estimate;
  if (estimate) {
    let detail = `${estimate.samples} ${estimate.samples === 1 ? 'sample' : 'samples'}`;
    if (estimate.probability !== null) {
      detail += ` · ${new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 }).format(estimate.probability)} within the reference bank`;
    }
    reference.textContent = `${detail}. Closest reference match; model identity is unverified.`;
  }
  message.textContent = localError || status?.failure || (running || submitting ? 'Estimating…' : '');
  full.update({ disabled });
  eco.update({ disabled });
  confirmation.hidden = !pendingMode;
  actionButtons.hidden = !!pendingMode;
  confirmationText.textContent = pendingMode === 'full'
    ? 'This starts three separate probe sessions on the target model. They may use provider quota or incur charges. ECO uses one sample and is less reliable. Results are relative to the Dubias reference bank and do not confirm identity.'
    : 'This starts one separate probe session on the target model. It may use provider quota or incur charges. One sample is less reliable and cannot provide Dubias’ calibrated probability. Results do not confirm identity.';
}

function askToRun(mode: Mode) {
  if (!selected || !status || status.reason || status.running || submitting) return;
  pendingMode = mode;
  render();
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
  if (!selected || !status || status.reason || status.running || submitting || pendingMode) return;
  const pairAtStart = selected;
  submitting = true;
  localError = '';
  render();
  try {
    const reply = await host.serviceRequest({
      method: 'POST',
      path: '/estimate',
      query: { pair: selected, mode, ...(directory ? { directory } : {}) },
    });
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

function setTarget(pair: string | undefined) {
  if (selected === pair) return;
  selected = pair;
  request += 1;
  status = undefined;
  submitting = false;
  localError = '';
  pendingMode = undefined;
  render();
  void refresh();
}

function select(session: { id?: string; model?: string } | null | undefined) {
  const key = session ? `${session.id ?? ''}\u0000${session.model ?? ''}` : undefined;
  if (selectedSession === key) return;
  selectedSession = key;
  setTarget(session?.model);
}

async function chooseModel() {
  if (!host.pickModel || submitting) return;
  const slash = selected?.indexOf('/') ?? -1;
  const current = selected && slash > 0
    ? { providerID: selected.slice(0, slash), modelID: selected.slice(slash + 1) }
    : undefined;
  const model = await host.pickModel(current ? { current } : undefined).catch(() => null);
  if (!model) return;
  setTarget(`${model.providerID}/${model.modelID}`);
}

host.onReady((context) => {
  applyHostReady(context, document.documentElement);
  locale = context.locale || 'en';
  directory = context.directory || undefined;
  select(context.session);
  render();
});
host.onDirectory((value) => {
  directory = value || undefined;
});
host.onSession((session) => select(session));
choose.addEventListener('click', () => void chooseModel());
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
