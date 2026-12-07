import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { openBookingConversation } from '../api/messaging';
import { openCrispChat } from '../components/CrispChat';
import { useToast } from '../components/ui';
import { tripNumber } from './tripsList';

/** Opens (or creates) the trip's conversation in Messages. */
export function useMessageTrip(bookingId: string | undefined) {
  const navigate = useNavigate();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const open = useCallback(async () => {
    if (!bookingId || busy) return;
    setBusy(true);
    try {
      const convo = await openBookingConversation(bookingId);
      navigate(`/messages?c=${encodeURIComponent(convo.id)}`);
    } catch (err) {
      toast.show(err instanceof Error ? err.message : 'Couldn’t open messages. Try again.', 'error');
    } finally {
      setBusy(false);
    }
  }, [bookingId, busy, navigate, toast]);
  return { open, busy };
}

/** Crisp with "Trip RYR-4821 · Get help" filled in. */
export function openTripHelp(bookingId: string, topic = 'Get help'): void {
  openCrispChat(`Trip ${tripNumber(bookingId)} · ${topic}`);
}
