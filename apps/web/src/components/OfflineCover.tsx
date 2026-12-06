import { useEffect, useState } from 'react';
import { Button, StateScreen } from './ui';

/** Full-screen "You're offline" while the browser reports no connection. Reconnects on its own. */
export default function OfflineCover() {
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  if (online) return null;
  return (
    <div className="ui-offline" role="alertdialog" aria-labelledby="offline-title">
      <StateScreen
        illustration="offline"
        title="You’re offline"
        text="We’ll reconnect automatically."
        actions={
          <Button
            onClick={() => {
              if (navigator.onLine) setOnline(true);
            }}
          >
            Try again
          </Button>
        }
      />
    </div>
  );
}
