import { HttpException, HttpStatus } from '@nestjs/common';

export const PAYMENT_AUTHENTICATION_REQUIRED = 'PAYMENT_AUTHENTICATION_REQUIRED';

/**
 * 402: the card needs the bank's verification (3D Secure) before the hold can be placed.
 * Only sent to clients that said they can handle it (`supportsAuthentication: true`).
 */
export class PaymentAuthenticationRequiredException extends HttpException {
  constructor(clientSecret: string, paymentIntentId: string) {
    super(
      {
        statusCode: HttpStatus.PAYMENT_REQUIRED,
        code: PAYMENT_AUTHENTICATION_REQUIRED,
        message: 'This card needs verification with your bank.',
        clientSecret,
        paymentIntentId,
      },
      HttpStatus.PAYMENT_REQUIRED,
    );
  }
}
