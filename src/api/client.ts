import { z } from 'zod';

export class MoodeError extends Error {
  readonly status?: number;

  constructor(
    message: string,
    options?: { status?: number; cause?: unknown },
  ) {
    super(message);
    this.name = 'MoodeError';
    this.status = options?.status;
    if (options && 'cause' in options) {
      this.cause = options.cause;
    }
  }
}

export function normalizeBaseUrl(input: string): string {
  let value = input.trim();
  if (value === '') return '';
  if (!/^https?:\/\//i.test(value)) value = `http://${value}`;
  return value.replace(/\/+$/, '');
}

/**
 * Returns a user-facing error if the entered base URL cannot work, else null.
 * Android's resolver usually cannot handle `.local` (mDNS) names, so those are
 * rejected up front with an explanation instead of failing at request time.
 */
export function baseUrlError(raw: string): string | null {
  const normalized = normalizeBaseUrl(raw);
  if (normalized === '') return 'Enter the address of your moOde player, e.g. http://192.168.1.50';
  let url: URL;
  try {
    url = new URL(normalized);
  } catch {
    return 'Enter a valid address, e.g. http://192.168.1.50';
  }
  if (url.hostname.endsWith('.local')) {
    return 'Android often cannot resolve .local (mDNS) names — use the IP address of your moOde player';
  }
  return null;
}

const DEFAULT_TIMEOUT_MS = 8000;

/** Narrower than `typeof fetch` so tests can inject a jest mock without casts. */
export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export interface MoodeClientOptions {
  timeoutMs?: number;
  fetchFn?: FetchLike;
}

/**
 * Client for the moOde REST API (`/command/?cmd=...`, CLI-safe, no auth).
 * See https://github.com/moode-player/docs/blob/main/moode_api.md
 */
export function createMoodeClient(baseUrlInput: string, options: MoodeClientOptions = {}) {
  const baseUrl = normalizeBaseUrl(baseUrlInput);
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const fetchFn = options.fetchFn ?? fetch;

  async function rawCmd(command: string): Promise<unknown> {
    const url = `${baseUrl}/command/?cmd=${encodeURIComponent(command)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response: Response;
    try {
      response = await fetchFn(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
    } catch (error) {
      throw new MoodeError(
        `Request to moOde failed: ${error instanceof Error ? error.message : String(error)}`,
        { cause: error },
      );
    } finally {
      clearTimeout(timer);
    }
    const text = await response.text();
    if (!response.ok) {
      throw new MoodeError(`moOde answered HTTP ${response.status}`, { status: response.status });
    }
    try {
      return JSON.parse(text) as unknown;
    } catch {
      throw new MoodeError('moOde returned a non-JSON response', { cause: text.slice(0, 200) });
    }
  }

  async function cmd<T>(command: string, schema: z.ZodType<T>): Promise<T> {
    const raw = await rawCmd(command);
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      throw new MoodeError(`Unexpected response shape for cmd "${command}"`, {
        cause: parsed.error.issues,
      });
    }
    return parsed.data;
  }

  return { baseUrl, rawCmd, cmd };
}

export type MoodeClient = ReturnType<typeof createMoodeClient>;
