/**
 * Real-network fetch for live tests. jest-expo replaces global fetch with the
 * React Native whatwg-fetch polyfill, which does not perform real HTTP in the
 * node test environment — so live tests (integration.live / e2e) inject this
 * node:http-based implementation instead.
 *
 * Uses require() and local any-types on purpose: this project has no
 * @types/node, and adding it to a React Native app risks global type conflicts.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
declare function require(name: string): any;

// eslint-disable-next-line @typescript-eslint/no-var-requires
const http = require('node:http');

export type LiveFetch = (url: string, init?: { method?: string; headers?: any; signal?: any }) => Promise<Response>;

export const liveFetch: LiveFetch = (url, init) =>
  new Promise<Response>((resolve, reject) => {
    const req = http.request(
      url,
      { method: init?.method ?? 'GET', headers: init?.headers },
      (res: any) => {
        const chunks: Uint8Array[] = [];
        res.on('data', (chunk: Uint8Array) => chunks.push(chunk));
        res.on('end', () => {
          const total = chunks.reduce((n, c) => n + c.length, 0);
          const body = new Uint8Array(total);
          let offset = 0;
          for (const c of chunks) { body.set(c, offset); offset += c.length; }
          resolve(
            new Response(body.buffer as ArrayBuffer, {
              status: res.statusCode ?? 0,
              headers: res.headers,
            }),
          );
        });
      },
    );
    req.on('error', reject);
    if (init?.signal) {
      init.signal.addEventListener('abort', () => req.destroy(new Error('aborted')));
    }
    req.end();
  });
