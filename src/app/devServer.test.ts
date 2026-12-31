import { afterEach, expect, it, vi } from 'vitest';

interface Proxy {
  target: string;
  bypass: (req: { method: string }) => false | undefined;
}

async function proxyFor(api: string) {
  vi.stubEnv('AURORA_API', api);
  vi.resetModules();
  const { default: config } = await import('../../vite.config');
  return (config as { server: { proxy: { '/v1': Proxy } } }).server.proxy['/v1'];
}

afterEach(() => {
  vi.unstubAllEnvs();
});

it.each([
  ['', false],
  ['https://aurora.sosin.biz', false],
  ['https://localhost.example.com', false],
  ['http://localhost:3000', true],
  ['http://host.docker.internal:3000', true],
])('with the API "%s" lets changes pass: %s', async (api, passes) => {
  const { target, bypass } = await proxyFor(api);
  expect(target).toBe(api || 'https://aurora.sosin.biz');
  expect(bypass({ method: 'GET' })).toBeUndefined();
  for (const method of ['POST', 'PUT', 'DELETE']) {
    expect(bypass({ method })).toBe(passes ? undefined : false);
  }
});
