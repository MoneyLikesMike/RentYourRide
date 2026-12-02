/** Licence simulation exists only on the bedev API. Production must 404. */
export function diditSimulationAllowed(publicBaseUrl: string | undefined): boolean {
  const base = (publicBaseUrl || '').trim().replace(/\/$/, '').toLowerCase();
  return base === 'https://bedev.rentyourride.ca';
}
