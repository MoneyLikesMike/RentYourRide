import { useEffect, useState } from 'react';
import { quoteBooking, type BookingQuote } from '../api/bookings';
import { ApiError } from '../api/http';
import type { TripWindow } from './tripWindow';

export type QuoteOptions = {
  extraUnlimitedKm?: boolean;
  extraPrepaidFuel?: boolean;
  extraPrepaidClean?: boolean;
  deliveryEnabled?: boolean;
};

/** Server quote for a listing and trip window (the same endpoint the app uses). */
export function useBookingQuote(
  listingId: string | undefined,
  window: TripWindow | null,
  opts: QuoteOptions = {},
): { quote: BookingQuote | null; error: string | null; loading: boolean } {
  const [state, setState] = useState<{ quote: BookingQuote | null; error: string | null; loading: boolean }>({
    quote: null,
    error: null,
    loading: false,
  });
  const key = [
    listingId,
    window?.start,
    window?.end,
    opts.extraUnlimitedKm,
    opts.extraPrepaidFuel,
    opts.extraPrepaidClean,
    opts.deliveryEnabled,
  ].join('|');

  useEffect(() => {
    if (!listingId || !window) {
      setState({ quote: null, error: null, loading: false });
      return;
    }
    let cancelled = false;
    setState((s) => ({ ...s, error: null, loading: true }));
    const timer = setTimeout(() => {
      quoteBooking({
        listingId,
        bookingDates: { start: window.start, end: window.end },
        extraUnlimitedKm: opts.extraUnlimitedKm,
        extraPrepaidFuel: opts.extraPrepaidFuel,
        extraPrepaidClean: opts.extraPrepaidClean,
        deliveryEnabled: opts.deliveryEnabled,
      })
        .then((quote) => {
          if (!cancelled) setState({ quote, error: null, loading: false });
        })
        .catch((err) => {
          if (cancelled) return;
          setState({
            quote: null,
            loading: false,
            error: err instanceof ApiError || err instanceof Error ? err.message : 'Could not price this trip.',
          });
        });
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return state;
}
