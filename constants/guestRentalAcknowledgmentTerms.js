import { POLICY_COPY } from './rentalPolicy.generated';

/**
 * Full text shown on the rental agreement. Version 2026-12-14.
 * Change the date in rentalTerms.js and the API constant together.
 * Late-return and late-extension wording comes from policy/rental-policy.mjs (npm run policy:sync).
 */
export const GUEST_RENTAL_ACKNOWLEDGMENT_TERMS = `I acknowledge that I have a valid driver's licence and I am responsible for any damage to the vehicle, including any deductible, while the vehicle is in my possession. I have read the rental agreement and I agree to it. I also understand and agree to the following.

1. Return it clean: $150.00 plus an inconvenience fee of $10.00 and a processing fee.

2. No smoking or animals: $150.00 plus an inconvenience fee of $10.00 and a processing fee.

3. Tickets and fines: the fine amount plus an inconvenience fee of $10.00.

4. Same fuel or charge: the refuel value plus an inconvenience fee of $10.00 and a processing fee.

5. Return on time: ${POLICY_COPY.lateReturnRule} ${POLICY_COPY.lateExtensionAgreement} ${POLICY_COPY.lateReturnHostCharges}

6. Return it to the right spot: The vehicle must be returned to the agreed location. If it is returned somewhere else, abandoned, or the guest stops responding, an improper return fee of $50.00 plus a processing fee will be charged, in addition to any other charges.

7. The insurance deductible for any damage incurred on the vehicle while in possession of the guest must be paid by the guest.`;
