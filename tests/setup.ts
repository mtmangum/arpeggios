import { afterEach } from 'vitest';

// The app writes its state into the address bar. A page that survives into the next test would
// open it with the last test's key and tempo, so every test starts from a clean address.
afterEach(() => {
  if (typeof window !== 'undefined') window.history.replaceState(null, '', '/');
});
