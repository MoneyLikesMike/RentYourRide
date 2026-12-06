/** "I agree to the Terms of Service and Privacy Policy." Links open in a new tab so nothing typed is lost. */
export default function TermsLabel({ lead = 'I agree to the' }: { lead?: string }) {
  return (
    <>
      {lead}{' '}
      <a href="/terms-conditions?section=terms-of-service" target="_blank" rel="noopener noreferrer">
        Terms of Service
      </a>{' '}
      and{' '}
      <a href="/terms-conditions?section=privacy" target="_blank" rel="noopener noreferrer">
        Privacy Policy
      </a>
      .
    </>
  );
}
