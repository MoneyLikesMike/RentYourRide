import { useEffect } from 'react';
import PageMeta from '../components/PageMeta';

function adminContentUrl(): string {
  const api = (import.meta.env.VITE_API_ORIGIN ?? '').toLowerCase();
  const host = typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';
  if (api.includes('bedev') || host.includes('fedev')) {
    return 'https://admindev.rentyourride.ca/content';
  }
  return 'https://admin.rentyourride.ca/content';
}

export default function StudioPage() {
  useEffect(() => {
    window.location.replace(adminContentUrl());
  }, []);

  return (
    <>
      <PageMeta title="Studio | Rent Your Ride" noindex />
      <p style={{ padding: '2rem', fontFamily: 'system-ui' }}>Redirecting to admin Content…</p>
    </>
  );
}