/**
 * Word-for-word from the app:
 * - `constants/rentalTerms.js` → RENTAL_TERMS_VERSION
 * - `constants/guestRentalAcknowledgmentTerms.js` → GUEST_RENTAL_ACKNOWLEDGMENT_TERMS
 * Keep in step with `apps/api/src/bookings/agreement-record.ts`.
 */
import { POLICY_COPY } from '../constants/rentalPolicy.generated';

export const RENTAL_TERMS_VERSION = '2026-12-14';

export const RENTAL_TERMS_INTRO =
  "I acknowledge that I have a valid driver's licence and I am responsible for any damage to the vehicle, including any deductible, while the vehicle is in my possession. I have read the rental agreement and I agree to it. I also understand and agree to the following.";

export const RENTAL_TERMS: string[] = [
  'Return it clean: $150.00 plus an inconvenience fee of $10.00 and a processing fee.',
  'No smoking or animals: $150.00 plus an inconvenience fee of $10.00 and a processing fee.',
  'Tickets and fines: the fine amount plus an inconvenience fee of $10.00.',
  'Same fuel or charge: the refuel value plus an inconvenience fee of $10.00 and a processing fee.',
  `Return on time: ${POLICY_COPY.lateReturnRule} ${POLICY_COPY.lateExtensionAgreement} ${POLICY_COPY.lateReturnHostCharges}`,
  'Return it to the right spot: The vehicle must be returned to the agreed location. If it is returned somewhere else, abandoned, or the guest stops responding, an improper return fee of $50.00 plus a processing fee will be charged, in addition to any other charges.',
  'The insurance deductible for any damage incurred on the vehicle while in possession of the guest must be paid by the guest.',
];
