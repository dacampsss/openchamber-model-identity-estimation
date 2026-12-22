import { loadDetector, type DetectConfig } from 'lmfpd-sdk';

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

export async function estimateModel(config: DetectConfig, mode: Mode): Promise<Estimate> {
  detector ??= loadDetector({ source: 'https://lm.ikale.io/data/' }).catch((error) => {
    detector = undefined;
    throw error;
  });
  const reference = await detector.catch(() => {
    throw new Error('Could not load the Dubias reference bank. Try again when lm.ikale.io is reachable.');
  });

  const count = mode === 'full' ? 3 : 1;
  const { analysis } = await reference.detect({
    ...config,
    count,
    stream: false,
    timeout: 100,
  }).catch(() => {
    throw new Error('Dubias could not run the probe. Check the provider settings.');
  });
  if (!analysis || !analysis.results.length) {
    throw new Error('Dubias could not rank the replies. Check the endpoint, API format, and credentials.');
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
