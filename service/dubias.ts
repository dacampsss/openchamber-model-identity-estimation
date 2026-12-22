import { generateChallenges, loadDetector, type Output } from 'lmfpd-sdk';
import type { ServiceHost } from '@openchamber/sdk';

export type Mode = 'full' | 'eco';

export type Estimate = {
  mode: Mode;
  finishedAt: string;
  candidate: string;
  candidateId: string;
  samples: number;
  probability: number | null;
};

let detector: ReturnType<typeof loadDetector> | undefined;

export async function estimateModel(host: ServiceHost, directory: string | null, pair: string, mode: Mode): Promise<Estimate> {
  detector ??= loadDetector({ source: 'https://lm.ikale.io/data/' }).catch((error) => {
    detector = undefined;
    throw error;
  });
  const reference = await detector.catch(() => {
    throw new Error('Could not load the Dubias reference bank. Try again when lm.ikale.io is reachable.');
  });

  const challenges = generateChallenges(mode === 'full' ? 3 : 1);
  const outputs: Output[] = [];

  for (let index = 0; index < challenges.length; index += 1) {
    const challenge = challenges[index];
    let sessionId: string | undefined;
    try {
      const session = await host.sessions.start({
        prompt: `${challenge.prompt}\n\nRespond only with the requested numbers. Do not use tools.`,
        ...(directory ? { directory } : {}),
        model: pair,
        title: `Dubias model probe (${mode}, ${index + 1}/${challenges.length})`,
      });
      sessionId = session.sessionId;
      const deadline = Date.now() + 10 * 60 * 1000;
      while (Date.now() < deadline) {
        const { status } = await host.sessions.status(sessionId);
        if (status === 'waiting') {
          throw new Error('A Dubias probe session is waiting for user input; check the session and retry.');
        }
        if (status === 'idle') break;
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
      if (Date.now() >= deadline) {
        await host.sessions.stop(sessionId).catch(() => {});
        throw new Error('A Dubias probe session timed out after 10 minutes.');
      }
      const { reply } = await host.sessions.lastReply(sessionId);
      if (!reply) throw new Error('The model did not return a reply to a Dubias challenge.');
      outputs.push({ text: reply, expected_count: challenge.expected_count });
    } catch (error) {
      if (sessionId) await host.sessions.stop(sessionId).catch(() => {});
      throw error instanceof Error
        ? error
        : new Error('Could not run a Dubias challenge in the selected model session.');
    }
  }
  const analysis = reference.analyze(outputs);
  if (!analysis.results.length) {
    throw new Error('Dubias could not rank the replies. Try a full estimate or retry the session.');
  }

  return {
    mode,
    finishedAt: new Date().toISOString(),
    candidate: analysis.results[0].display_name || analysis.results[0].model,
    candidateId: analysis.results[0].model,
    samples: analysis.used_outputs,
    probability: analysis.probability,
  };
}
