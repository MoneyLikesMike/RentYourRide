/** Spoken once, then repeated, so a voice call can read the code twice. */
export function spokenVerificationCode(code: string): string {
  const digits = String(code).replace(/\D/g, '').split('').join(', ');
  return `Your Rent Your Ride code is ${digits}. Again: ${digits}.`;
}

export function voiceCallsConfigured(): boolean {
  return Boolean(
    process.env.SMS_VOICE_ORIGINATION_IDENTITY?.trim() &&
      process.env.AWS_REGION?.trim(),
  );
}
