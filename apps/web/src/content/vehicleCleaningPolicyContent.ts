import type { ContentBlock } from '../pages/legalContentTypes';

export const VEHICLE_CLEANING_POLICY_BLOCKS: ContentBlock[] = [
  { type: 'updated', text: 'Last updated: December 7, 2026' },
  { type: 'section', title: 'Cleaning policy' },
  {
    type: 'p',
    text: 'Hosts provide a clean vehicle before the trip starts. Guests return a clean vehicle when the trip ends.',
  },
  {
    type: 'p',
    text: 'If you arrive and the vehicle is unacceptably dirty, contact Rent Your Ride support and take photos. We’ll help you find another ride or resolve it with the host.',
  },
  {
    type: 'p',
    text: 'If a guest returns the vehicle unacceptably dirty, the host documents it with photos within the after-trip window. Cleaning is a flat $150 with a photo, plus a $10 inconvenience fee and the processing fee.',
  },
  { type: 'section', title: 'Guidance: clean vs dirty' },
  {
    type: 'p',
    text: 'Clean: light dirt, water spots or bugs from daily driving; minimal trash; mats that shake out or vacuum easily; marks that wipe off by hand. Not eligible for a cleaning charge.',
  },
  {
    type: 'p',
    text: 'Dirty: heavy stains or residue that need a detail, large amounts of dirt, or a vehicle that clearly needs professional cleaning. Eligible for the flat cleaning charge above.',
  },
  { type: 'section', title: 'Smoking' },
  {
    type: 'p',
    text: 'Smoking is not permitted in a non-smoking vehicle. If the host of a non-smoking vehicle reports a smoke smell within 24 hours of return, with photos, the guest is charged $150 plus a $10 inconvenience fee and the processing fee, and may be removed from the community.',
  },
  {
    type: 'p',
    text: 'Each listing must say whether the vehicle is smoking or non-smoking. If a host mislabels a smoked-in vehicle, the guest may cancel without charge for a full refund.',
  },
  { type: 'section', title: 'Pets' },
  {
    type: 'p',
    text: 'Pets are not allowed without the host’s explicit permission. Bringing a pet without permission is charged $150 plus a $10 inconvenience fee and the processing fee, and may affect the guest’s standing on Rent Your Ride.',
  },
  { type: 'section', title: 'Fee overview' },
  {
    type: 'table',
    headers: ['Situation', 'Charge'],
    rows: [
      ['Cleaning (with photo)', '$150 + $10 + processing fee'],
      ['Smoking in a non-smoking vehicle', '$150 + $10 + processing fee'],
      ['Pets without permission', '$150 + $10 + processing fee'],
      ['Host listing a dirty vehicle at pickup', 'Cancel / resolve with support'],
    ],
  },
];
