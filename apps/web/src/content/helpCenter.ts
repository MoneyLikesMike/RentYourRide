/**
 * Help centre knowledge base powering the search and topic filters on /contact.
 * Answers are plain text so they can be matched by search; anything that needs
 * the full legal wording links out to the policy pages.
 */

import { POLICY_COPY, RENTAL_POLICY } from '../constants/rentalPolicy.generated';

export type HelpAudience = 'guest' | 'host' | 'both';

export type HelpTopicId =
  | 'booking'
  | 'hosting'
  | 'payments'
  | 'insurance'
  | 'changes'
  | 'account';

export type HelpTopic = {
  id: HelpTopicId;
  label: string;
  blurb: string;
};

export type HelpArticle = {
  id: string;
  topic: HelpTopicId;
  audience: HelpAudience;
  question: string;
  /** Leading paragraphs, shown before any steps. */
  answer: string[];
  /** Rendered as a numbered list under the answer. */
  steps?: string[];
  link?: { label: string; to: string };
};

export const HELP_TOPICS: HelpTopic[] = [
  {
    id: 'booking',
    label: 'Booking a ride',
    blurb: 'Finding a vehicle, requesting it and picking it up.',
  },
  {
    id: 'hosting',
    label: 'Listing your ride',
    blurb: 'Getting your vehicle listed and earning from it.',
  },
  {
    id: 'payments',
    label: 'Payments & payouts',
    blurb: 'Fees, when you are charged and when you get paid.',
  },
  {
    id: 'insurance',
    label: 'Insurance & protection',
    blurb: 'Coverage by province, tickets and damage.',
  },
  {
    id: 'changes',
    label: 'Changes & cancellations',
    blurb: 'Refunds, moving a trip and cancelled bookings.',
  },
  {
    id: 'account',
    label: 'Account & safety',
    blurb: 'Requirements, check in, check out and your account.',
  },
];

export const HELP_ARTICLES: HelpArticle[] = [
  {
    id: 'book-a-ride',
    topic: 'booking',
    audience: 'guest',
    question: 'How do I book a ride?',
    answer: ['Booking a vehicle on Rent Your Ride takes five steps.'],
    steps: [
      'Join the family. The RYR platform is a way to build relationships — by joining you’re joining a safe, trusted community.',
      'Find the perfect ride. Search available listings in your city and refine your results to best suit your trip.',
      'Send a booking request. The host will accept or deny your request. If it’s an instant booking you’ll get an automatic approval.',
      'Meet the host. Bring your license, do a full walk around of the vehicle and complete the check in process through the app.',
      'Return the vehicle clean and with a full tank. Do a walk around, complete the checkout process through the app and leave a review for your host.',
    ],
    link: { label: 'See how it works', to: '/how-it-works' },
  },
  {
    id: 'guest-guidelines',
    topic: 'booking',
    audience: 'guest',
    question: 'Where can I read the guest guidelines?',
    answer: [
      'Our Guest Guidelines cover signing up, picking your ride, booking a trip, pickup/drop-off, and what to do after your trip — the same guidance shown in the Rent Your Ride app.',
    ],
    link: {
      label: 'Guest Guidelines',
      to: '/terms-conditions?section=guest-guidelines',
    },
  },
  {
    id: 'minimum-age',
    topic: 'booking',
    audience: 'guest',
    question: 'What is the minimum age to rent a vehicle?',
    answer: [
      'The minimum age required to rent a vehicle on our platform is 18. We want to make sure the Rent Your Ride community is safe for both guests and hosts, so it is also up to the host whether they rent their vehicle out to a certain age group.',
    ],
  },
  {
    id: 'instant-booking',
    topic: 'booking',
    audience: 'guest',
    question: 'What is the difference between a request and an instant booking?',
    answer: [
      'On a standard listing you send a booking request and the host accepts or denies it. On an instant booking listing your reservation is approved automatically as soon as you book, so there is no waiting on the host.',
    ],
  },
  {
    id: 'list-a-ride',
    topic: 'hosting',
    audience: 'host',
    question: 'How do I list my ride?',
    answer: ['Listing your vehicle and earning from it takes five steps.'],
    steps: [
      'Join the family. By joining RYR you’re joining a safe, trusted community.',
      'List your ride and start making money. Set your daily price, add a description and upload some pictures.',
      'Start responding to your guests. Guests can instantly book your ride or send a request based on your listing.',
      'Meet your guest. Provide a clean vehicle with a full tank of fuel, do a walk around and complete the check in process on the app.',
      'Receive your ride back with money in your pocket. Do a walk around, complete the checkout process through the app and leave a review for your guest.',
    ],
    link: { label: 'List your ride', to: '/profile/list-your-ride' },
  },
  {
    id: 'host-guidelines',
    topic: 'hosting',
    audience: 'host',
    question: 'Where can I read the host guidelines?',
    answer: [
      'Our Host Guidelines cover hospitality tips, listing your vehicle, maintaining it, managing trips, and pickup/drop-off best practices — the same guidance shown in the Rent Your Ride app.',
    ],
    link: {
      label: 'Host Guidelines',
      to: '/terms-conditions?section=host-guidelines',
    },
  },
  {
    id: 'earnings',
    topic: 'hosting',
    audience: 'host',
    question: 'How much will I earn?',
    answer: [
      'You earn 75% of your daily rental price and 100% of any extras you include. For example, if your daily rental price is $100 a day you are paid $75 a day at the end of the trip, and if you charge a $35 delivery fee you keep all $35.',
      'For any reimbursements — fuel, tickets, excess mileage, cleaning and smoking — you receive 100% of the reimbursement. The late return inconvenience fee and the late extension fee go to you too.',
    ],
  },
  {
    id: 'taxes',
    topic: 'hosting',
    audience: 'host',
    question: 'How do taxes work?',
    answer: [
      'Income earned by sharing your car is taxable. You can see your total earnings in the completed trips section of the app, and we are happy to send you receipts of your trip earnings on request.',
    ],
  },
  {
    id: 'get-paid',
    topic: 'payments',
    audience: 'host',
    question: 'How do I get paid?',
    answer: [
      'Add your payout information while listing your first ride and we deposit your earnings directly into your account. We send your payout through Stripe the day after the trip ends, and banks usually show it within about two business days.',
    ],
    link: { label: 'Payments', to: '/profile/payments' },
  },
  {
    id: 'when-charged',
    topic: 'payments',
    audience: 'guest',
    question: 'When do I pay for the rental?',
    answer: [
      'When you request a vehicle your payment method is authorized. That does not mean funds have been debited — a temporary hold is placed on them. When the host accepts your request the total trip amount is charged to your payment method (card, Apple Pay or Google Pay) and a receipt is sent to you.',
    ],
  },
  {
    id: 'fees',
    topic: 'payments',
    audience: 'both',
    question: 'What fees will I pay?',
    answer: [
      'The trip fee is the one fee on every rental: 10% of the total trip price. It covers costs like transaction fees and our support team so we can keep the platform safe and low risk.',
      'A delivery fee may also apply if the host drops the vehicle off to you. That amount is set by the host. Hosts can also add after-trip charges, for example if a ride comes back late, dirty or with less fuel.',
    ],
    link: {
      label: 'Fees and charges',
      to: '/terms-conditions?section=fees',
    },
  },
  {
    id: 'insurance-mb',
    topic: 'insurance',
    audience: 'both',
    question: 'How does insurance work in Manitoba?',
    answer: [
      'Vehicles in Manitoba must be insured under “Udrive” insurance to have full coverage while being rented. Udrive covers up to $50,000 of vehicle value, and you can increase your maximum insured value if you want more.',
      'Liability is $200,000 with a $500 deductible, which can also be increased through extended coverage. Manitoba locals can buy additional rental car insurance through a local Autopac agent.',
    ],
    link: { label: 'Insurance details', to: '/insurance' },
  },
  {
    id: 'insurance-sk',
    topic: 'insurance',
    audience: 'both',
    question: 'How does insurance work in Saskatchewan?',
    answer: [
      'Vehicles in Saskatchewan must be insured under “Udrive” insurance to have full coverage while being rented. Udrive covers up to $50,000 of vehicle value and you can increase your maximum insured value. Liability is $200,000 with a $700 deductible.',
    ],
    link: { label: 'Insurance details', to: '/insurance' },
  },
  {
    id: 'tickets',
    topic: 'insurance',
    audience: 'both',
    question: 'What happens if the guest gets a parking or speeding ticket?',
    answer: [
      'The guest is responsible for any ticket received during their trip and it must be paid in full immediately. Guests should let the host know about any fines they had to pay, and proof of payment can be shared to keep everything transparent.',
      'If a ticket arrives later and matches the time the guest had the vehicle, send it to our support team — we authenticate it, match it to the trip and make the guest responsible. If the host was not notified during the trip or within 24 hours of the vehicle being returned, we add the full cost of the ticket and any related fees to the guest’s account.',
    ],
    link: {
      label: 'Tickets policy',
      to: '/terms-conditions?section=driving-parking-tickets',
    },
  },
  {
    id: 'refunds',
    topic: 'changes',
    audience: 'guest',
    question: 'Can I get a refund?',
    answer: ['Of course you can get a refund — here is how it works.'],
    steps: [
      'Free: more than 24 hours before pickup, or within 1 hour of booking when the trip starts within 24 hours. Pending requests are always free. If the host cancels, you get a full refund.',
      'Late (under 24 hours) or no-show: you pay one day on a trip of two days or more, or half the trip on a shorter one, plus half of any delivery fee. The trip fee and the rest are refunded to your card.',
      'During the trip: no refund. Returning the car early doesn\'t give a refund for the unused days. Travel credit you used comes back to your account. If the cancellation is due to a dispute, Rent Your Ride investigates and acts on its findings.',
      'If the car breaks down and you can\'t continue, message us. We\'ll refund the unused days.',
    ],
    link: {
      label: 'Cancellation policy',
      to: '/terms-conditions?section=cancelation',
    },
  },
  {
    id: 'returning-late',
    topic: 'changes',
    audience: 'guest',
    question: 'What if I return the ride late?',
    answer: [
      `${POLICY_COPY.graceNote} Returns and extensions within it don't incur late fees.`,
      POLICY_COPY.lateReturnRule,
      POLICY_COPY.lateReturnHostCharges,
    ],
    steps: [
      'Message your host as soon as you know you will be late.',
      'Extend your trip in the app or on the website. Do it before the return time if you can.',
      'If you can’t extend, return the ride as soon as you can. The sooner you return it, the lower the charge.',
    ],
    link: {
      label: 'Late returns and extensions',
      to: '/terms-conditions?section=additional-usage',
    },
  },
  {
    id: 'extending-trip',
    topic: 'changes',
    audience: 'guest',
    question: 'How do I extend my trip?',
    answer: [
      'You can ask your host for more time from the trip page, in the app or on the website. Ask before the trip ends if you can: we remind you 2 hours and 30 minutes before your return time, with an Extend button. If you still have the ride after the return time, you can still ask.',
      'Extra days are priced at the normal extension price, and part of a day counts as a full day. When the host accepts, the extension is charged to your saved payment method (card, Apple Pay or Google Pay).',
      POLICY_COPY.lateExtensionRule,
    ],
    steps: [
      'Open your trip and tap Extend.',
      'Choose your new return date and time.',
      'Send the request. Your host has up to 12 hours to reply if you send it a day before, and less if you send it closer to the return time. A request sent after the return time is answered as soon as the host can.',
      'If the host accepts, your trip is updated and the charge is made. If they decline or don’t reply, nothing is charged.',
    ],
    link: { label: 'Booking times', to: '/terms-conditions?section=booking-time-rules' },
  },
  {
    id: 'book-same-ride-again',
    topic: 'changes',
    audience: 'guest',
    question: 'What if I book the same ride again while I still have it?',
    answer: [
      POLICY_COPY.autoExtendRule,
      'If your return time and the grace period have passed, the late extension fee applies. You never pay it together with a late return fee for the same hours.',
    ],
    link: {
      label: 'Late returns and extensions',
      to: '/terms-conditions?section=additional-usage',
    },
  },
  {
    id: 'after-trip-charges-guest',
    topic: 'payments',
    audience: 'guest',
    question: 'What are after-trip charges?',
    answer: [
      'After your trip, your host can charge for extra kilometres, fuel, cleaning, smoking or pets, tickets and tolls, an improper return, or a late return. The host adds photos and the charge comes from the rates on the listing.',
      POLICY_COPY.paymentMethodsRule,
      POLICY_COPY.lateReturnHostCharges,
      `Some charges include an inconvenience fee that goes to the host. After-trip charges also include a ${POLICY_COPY.processingLabel} processing fee (minimum $1). If something looks wrong, ask for help within 48 hours of the charge, from the trip page or the Help centre.`,
    ],
    link: { label: 'Fees and charges', to: '/terms-conditions?section=fees' },
  },
  {
    id: 'change-reservation',
    topic: 'changes',
    audience: 'guest',
    question: 'What if I want to change my reservation?',
    answer: [
      'We understand that plans change. Changing a reservation more than 24 hours in advance does not result in any fees. To change a reservation, cancel your current booking and send a new booking request.',
    ],
    link: {
      label: 'Cancellation policy',
      to: '/terms-conditions?section=cancelation',
    },
  },
  {
    id: 'host-cancels',
    topic: 'changes',
    audience: 'both',
    question: 'What if the host cancels the reservation?',
    answer: [
      'Hosts can cancel up to 24 hours in advance without a cancellation fee. Cancelling less than 24 hours in advance incurs one. If your host cancels, Rent Your Ride will help you find a new vehicle for your trip.',
    ],
    link: {
      label: 'Cancellation policy',
      to: '/terms-conditions?section=cancelation',
    },
  },
  {
    id: 'host-late-returns',
    topic: 'hosting',
    audience: 'host',
    question: 'Late returns and late fees',
    answer: [
      `${POLICY_COPY.graceNote.replace('You have a', 'Guests have a')} Returns and extensions within it don't incur late fees.`,
      POLICY_COPY.lateNoticeHost,
      `After the grace period, a return ${RENTAL_POLICY.lateReturn.halfDayFromMinutes} minutes to under ${RENTAL_POLICY.lateReturn.fullDayFromMinutes / 60} hours late is charged half of the trip’s average daily rate. A return ${RENTAL_POLICY.lateReturn.fullDayFromMinutes / 60} hours or more late is charged a full day, and each further day is another full day. The guest also pays the trip fee, a ${POLICY_COPY.inconvenienceLabel} inconvenience fee that goes to you, and a ${POLICY_COPY.processingLabel} processing fee.`,
      'The late return charge is pre-filled and ticked when you close the trip. It’s only charged if you send it. Untick it or close with no charges and the guest isn’t charged for the late return.',
      `If the guest extends after the return time and the grace period, a ${POLICY_COPY.lateExtensionFeeLabel} late extension fee goes to you as well. The guest never pays both fees for the same hours.`,
    ],
    steps: [
      'When the grace period ends, we tell you and the guest.',
      'Message the guest, or wait. The late return charge is pre-filled for you.',
      'When you close the trip, the late return charge is ticked for you. Send it to charge the guest.',
      `To waive it, untick it or close with no charges. If you do nothing for ${POLICY_COPY.chargeWindowLabel}, nothing is charged for the late return.`,
    ],
    link: {
      label: 'Late returns and extensions',
      to: '/terms-conditions?section=additional-usage',
    },
  },
  {
    id: 'host-extension-requests',
    topic: 'hosting',
    audience: 'host',
    question: 'Extension requests',
    answer: [
      'A guest can ask for more time from the trip page. You get a notification and can accept or decline. The guest is only charged if you accept.',
      'How long you have to reply depends on when the guest sends it: 30 minutes if they send it 1 hour before the trip ends, 1 hour if 2 hours before, and 12 hours if 1 day before. A request sent after the return time is answered as soon as you can.',
      'Extensions are charged to the guest’s saved payment method. If the guest extends after the return time and the grace period, the price starts from the original return time and includes a late extension fee that goes to you.',
      'If the same guest books your ride again before returning it, the new dates are added to the current trip as an extension instead of a second booking.',
    ],
    link: { label: 'Booking times', to: '/terms-conditions?section=booking-time-rules' },
  },
  {
    id: 'check-in-out',
    topic: 'account',
    audience: 'both',
    question: 'How do check in and check out work?',
    answer: [
      'At pickup, meet your host, bring your license and do a full walk around of the vehicle before completing check in through the app. At drop off, do another walk around and complete the checkout process in the app.',
      'Both steps capture the condition the vehicle went out and came back in, which protects the host and the guest if anything is ever disputed.',
    ],
  },
  {
    id: 'verification',
    topic: 'account',
    audience: 'both',
    question: 'Why do I need to verify my license?',
    answer: [
      'Verification keeps the community safe. We confirm your driver’s license before you can book or list a vehicle so hosts know who is driving and guests know they are renting from a verified member.',
    ],
    link: { label: 'Login and security', to: '/profile/security' },
  },
  {
    id: 'account-changes',
    topic: 'account',
    audience: 'both',
    question: 'How do I update or delete my account?',
    answer: [
      'You can change your details any time from your profile. To delete your account, go to Profile → Delete account in the app, or Login and security on the website. For security, you must sign in again (password, Apple, or Google) before deletion starts. You cannot delete an account while you have an active or upcoming trip or an outstanding balance. Your account is deactivated immediately. You have 30 days to cancel by signing back in. After 30 days, your personal information is permanently removed. Guest and Host profiles are deleted together. Past trip records for the other guest or host may remain without your personal details.',
    ],
    link: { label: 'Login and security', to: '/profile/security' },
  },
];

/** Free-text match across question, answer, steps and topic label. */
export function searchHelpArticles(
  articles: HelpArticle[],
  query: string,
): HelpArticle[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return articles;

  return articles.filter((article) => {
    const topic = HELP_TOPICS.find((item) => item.id === article.topic);
    const haystack = [
      article.question,
      ...article.answer,
      ...(article.steps ?? []),
      topic?.label ?? '',
    ]
      .join(' ')
      .toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}
