/** Shot order is the API contract (app's screens/CheckInCamera.js): 8 car shots, then 2 licence shots on guest check-in. */
import type { PhotoFlow } from './tripFlow';

export type Step = { key: string; title: string; hint: string; stencil: string; after?: 'fuel' | 'odo' };

const CAR: Step[] = [
  { key: 'front', title: 'Front', hint: 'Stand back until the whole front fits the outline.', stencil: '/stencils/stencil-front.png' },
  { key: 'driver', title: 'Driver side', hint: 'Step to the driver side and line up the wheels.', stencil: '/stencils/stencil-driver-side.png' },
  { key: 'rear', title: 'Rear', hint: 'Get the whole back, plate included.', stencil: '/stencils/stencil-rear.png' },
  { key: 'passenger', title: 'Passenger side', hint: 'Same as the driver side, from the other side.', stencil: '/stencils/stencil-passenger-side.png' },
  { key: 'seats', title: 'Front seats', hint: 'Open the driver door and capture the front seats.', stencil: '/stencils/stencil-front-seats.png' },
  { key: 'back', title: 'Back seats', hint: 'Open a back door and capture the whole back seat and floor.', stencil: '/stencils/stencil-back-seats.svg' },
  { key: 'fuel', title: 'Fuel gauge', hint: 'Turn the ignition on so the gauge shows, then pick the level below.', stencil: '/stencils/stencil-fuel-gauge.svg', after: 'fuel' },
  { key: 'odo', title: 'Odometer', hint: 'Fill the frame with the reading, then type it below.', stencil: '/stencils/stencil-odometer.svg', after: 'odo' },
];

const LICENCE: Step[] = [
  { key: 'licFront', title: 'Licence · front', hint: 'Hold the front of your driver’s licence inside the frame. It’s matched to your verified ID.', stencil: '/stencils/stencil-licence-front.svg' },
  { key: 'licBack', title: 'Licence · back', hint: 'Flip it over and capture the back, barcode included.', stencil: '/stencils/stencil-licence-back.svg' },
];

export function stepsForFlow(flow: PhotoFlow): Step[] {
  return flow === 'guestCheckIn' ? [...CAR, ...LICENCE] : CAR;
}

export const FUELS = [
  { key: 'E', label: 'E' },
  { key: '1/4', label: '¼' },
  { key: '1/2', label: '½' },
  { key: '3/4', label: '¾' },
  { key: 'F', label: 'F' },
];

/** Captions for a saved photo list, in shot order; extra close-ups after the steps. */
export function photoCaptions(count: number, licence: boolean): string[] {
  const steps = licence ? [...CAR, ...LICENCE] : CAR;
  return Array.from({ length: count }, (_, i) => steps[i]?.title || 'Close-up');
}
