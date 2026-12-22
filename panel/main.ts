import { connectHost } from '@openchamber/sdk';
import { applyHostReady } from '@openchamber/sdk/ui';

const host = connectHost();
const pair = document.querySelector<HTMLParagraphElement>('#pair')!;

host.onReady((context) => {
  applyHostReady(context, document.documentElement);
  pair.textContent = context.session?.model ?? 'Open a session with a model to get started.';
});

new ResizeObserver(([entry]) => {
  void host.setHeight(Math.ceil(entry.target.getBoundingClientRect().height)).catch(() => {});
}).observe(document.querySelector('main')!);
