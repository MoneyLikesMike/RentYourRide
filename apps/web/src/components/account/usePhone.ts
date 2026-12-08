import { useEffect, useState } from 'react';
import { isPhoneWidth } from './format';

export function usePhone(): boolean {
  const [phone, setPhone] = useState(isPhoneWidth);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setPhone(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  return phone;
}
