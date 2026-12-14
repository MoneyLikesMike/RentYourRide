/** Plain-language audit action labels for admin History. */
export function auditActionLabel(
  action: string,
  afterJson?: Record<string, unknown> | null,
): string {
  const key = String(action || '').trim();
  switch (key) {
    case 'crisp_message': {
      const template = String(afterJson?.template || '').trim();
      const map: Record<string, string> = {
        licence: 'Licence check',
        stripe: 'Stripe needs info',
        bank: 'Payout returned',
        trip: 'About your trip',
        blank: 'Blank',
      };
      const label = map[template] || (template ? template : null);
      return label ? `Sent Crisp message · ${label}` : 'Sent Crisp message';
    }
    case 'licence_recheck':
      return 'Re-checked licence';
    case 'user_patch':
      return 'Updated member';
    case 'user_delete':
      return 'Deleted member';
    case 'user_block':
      return 'Blocked member';
    case 'user_unblock':
      return 'Unblocked member';
    case 'user_verify_email_resend':
      return 'Resent verification email';
    case 'payout_link':
      return 'Created payout setup link';
    case 'support_case_update':
      return 'Updated support case';
    case 'trip_report_handled':
      return 'Marked trip report handled';
    case 'breakdown_decline':
      return 'Declined breakdown hold';
    case 'breakdown_refund':
      return 'Refunded breakdown';
    case 'after_trip_refund':
      return 'Refunded after-trip charge';
    case 'merge_into_extension':
      return 'Merged trip into extension';
    case 'ride_verify':
      return 'Verified listing';
    case 'ride_unverify':
      return 'Removed listing verification';
    case 'ride_show_in_search':
      return 'Showed listing in search';
    case 'ride_hide_from_search':
      return 'Hid listing from search';
    default:
      return key
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
  }
}
