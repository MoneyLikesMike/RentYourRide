import { POLICY_COPY } from './rentalPolicy.generated';

/**
 * Full text shown on the host verify & sign (rental agreement check-in) screen.
 */
export const HOST_RENTAL_ACKNOWLEDGMENT_TERMS = `I acknowledge that I am the host for this vehicle and that I am responsible for providing it in the condition described in this check-in, with valid registration and insurance as required. I acknowledge that I have read and accepted the rental agreement terms and conditions. I also understand and agree to the following.

1. The vehicle must be clean and in good working order at handover; misrepresentation may result in fees or trip cancellation per platform policy.

2. Smoking and animals policies communicated in your listing apply; failure to disclose restrictions may affect claims or reviews.

3. Any agreed geographic or mileage limits must be clearly stated and honored.

4. I will cooperate with documentation of the vehicle’s condition at check-in and check-out, including photos where applicable.

5. I understand that traffic fines or violations during the guest’s possession are generally the guest’s responsibility as described in the guest acknowledgment.

6. I confirm that insurance and deductible responsibilities are understood by both parties as outlined in the rental agreement.

7. I understand that if the guest returns the vehicle late, the late-return charge is pre-filled and made automatically to the guest's saved payment method when I close the trip, or ${POLICY_COPY.chargeWindowLabel} after the return time, unless I switch it off. The ${POLICY_COPY.inconvenienceLabel} inconvenience fee goes to me, and a late extension fee of ${POLICY_COPY.lateExtensionFeeLabel} goes to me when the guest extends after the return time.`;
