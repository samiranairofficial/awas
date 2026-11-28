import { redirect } from 'next/navigation';
import { DEFAULT_DEVICE_ID } from '@/lib/constants';

/** `/kiosk` with no device named is the first kiosk. */
export default function KioskIndex() {
  redirect(`/kiosk/${DEFAULT_DEVICE_ID}`);
}
