export function apiOrigin(): string {
  const raw = import.meta.env.VITE_API_ORIGIN?.trim();
  if (raw) return raw.replace(/\/$/, '');
  return '';
}

export function isProductionApi(): boolean {
  const origin = apiOrigin().toLowerCase();
  if (!origin) return false;
  return (
    origin.includes('backend.rentyourride.ca') ||
    (origin.includes('rentyourride') && !origin.includes('bedev') && !origin.includes('admindev'))
  );
}

export function envChipLabel(): 'DEV' | 'PRODUCTION' {
  return isProductionApi() ? 'PRODUCTION' : 'DEV';
}