// The clock of the tests: nothing in the unit run waits for real time. Timers and dates are the mocked
// ones of node:test; what is left to wait for is work that is already queued.

/**
 * Resolves once everything already queued has run: one turn of the event loop, before which every promise
 * chain without a timer in it runs to its end, however long it is.
 */
export function settled(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}
