import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
});

it('initializes without network I/O and authenticates SDK queries with the secret key', async () => {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify([{ id: 1 }]), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  }));
  vi.stubGlobal('fetch', fetchMock);

  const { supabase } = await import('../src/infrastructure/database/supabase.js');
  expect(fetchMock).not.toHaveBeenCalled();

  // Only the mocked HTTP transport is used; this table is not created or queried remotely.
  const { data, error } = await supabase.from('test_items').select('id');
  expect(error).toBeNull();
  expect(data).toEqual([{ id: 1 }]);
  expect(fetchMock).toHaveBeenCalledOnce();

  const [url, options] = fetchMock.mock.calls[0]!;
  expect(String(url)).toBe('https://example.supabase.co/rest/v1/test_items?select=id');
  const headers = new Headers(options?.headers);
  expect(headers.get('apikey')).toBe('sb_secret_test_key');
  expect(headers.get('authorization')).toBe('Bearer sb_secret_test_key');
});
