// Keep the loopback HTTP tests working even when real keys are configured.
const localFetch = globalThis.fetch;
globalThis.fetch = async (input, options) => {
  const { hostname } = new URL(input.url ?? input);
  if (!['localhost', '127.0.0.1'].includes(hostname)) {
    throw new Error('External fetch blocked during offline tests. Supply a mocked provider.');
  }
  return localFetch(input, { ...options, redirect: 'error' });
};
