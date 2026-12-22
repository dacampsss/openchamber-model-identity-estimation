import type { DetectConfig } from 'lmfpd-sdk';

export function readTarget(pair: string, settings: Record<string, string>) {
  const provider = settings['provider-id']?.trim();
  if (!provider) return { reason: 'Set the OpenCode provider ID in Settings → Integrations.' } as const;
  if (!pair.startsWith(`${provider}/`) || pair.length === provider.length + 1) {
    return { reason: 'The active session uses a different provider. Update the provider ID in Settings → Integrations.' } as const;
  }

  const model = pair.slice(provider.length + 1);
  const baseUrl = settings['base-url']?.trim();
  const api = settings['api-format']?.trim() || 'chat_completions';
  const apiKey = settings['api-key']?.trim();
  if (!baseUrl || !apiKey) {
    return { provider, model, reason: 'Set the provider API URL and API key in Settings → Integrations.' } as const;
  }
  if (api !== 'responses' && api !== 'chat_completions' && api !== 'messages' && api !== 'gemini') {
    return { provider, model, reason: 'Choose a supported API format in Settings → Integrations.' } as const;
  }
  if (!isProviderUrl(baseUrl)) {
    return { provider, model, reason: 'Use an HTTPS API URL or a loopback HTTP URL, without credentials or query parameters.' } as const;
  }

  const config: DetectConfig = { baseUrl, apiKey, api, model };
  return { provider, model, config };
}

function isProviderUrl(value: string) {
  try {
    const url = new URL(value);
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    const secure = url.protocol === 'https:' || (loopback && url.protocol === 'http:');
    return secure && !url.username && !url.password && !url.search && !url.hash;
  } catch {
    return false;
  }
}
