import { useEffect, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ADDITIONAL_USAGE_POLICY_BLOCKS } from '../content/additionalUsagePolicyContent';
import { BOOKING_TIME_RULES_BLOCKS } from '../content/bookingTimeRulesContent';
import { CANCELATION_POLICY_BLOCKS } from '../content/cancelationPolicyContent';
import {
  GUEST_GUIDELINE_SECTIONS,
  HOST_GUIDELINE_SECTIONS,
  type GuidelineSection,
} from '../content/communityGuidelinesContent';
import { DAMAGE_POLICY_BLOCKS } from '../content/damagePolicyContent';
import { DRIVING_PARKING_TICKETS_POLICY_BLOCKS } from '../content/drivingParkingTicketsPolicyContent';
import { OUT_OF_APP_POLICY_BLOCKS } from '../content/outOfAppPolicyContent';
import { PRIVACY_POLICY_BLOCKS } from '../content/privacyPolicyContent';
import { TERMS_OF_SERVICE_BLOCKS } from '../content/termsOfServiceContent';
import { VEHICLE_CLEANING_POLICY_BLOCKS } from '../content/vehicleCleaningPolicyContent';
import { FEES_AND_CHARGES_BLOCKS } from '../content/feesAndChargesContent';
import {
  RENTAL_TERMS,
  RENTAL_TERMS_INTRO,
  RENTAL_TERMS_VERSION,
} from '../content/rentalTerms';
import PageMeta, { breadcrumbLd, SITE_ORIGIN } from '../components/PageMeta';
import { PageShell } from '../components/ui';
import { CONTACT_MAILTO } from '../components/SiteHeader';
import type { ContentBlock } from './legalContentTypes';

const PLACEHOLDER =
  'Content for this section is coming soon. Please check back shortly for the full policy details.';

const RENTAL_AGREEMENT_BLOCKS: ContentBlock[] = [
  { type: 'updated', text: `Version ${RENTAL_TERMS_VERSION}` },
  { type: 'p', text: RENTAL_TERMS_INTRO },
  {
    type: 'bullets',
    items: RENTAL_TERMS.map((t, i) => `${i + 1}. ${t}`),
  },
];

/** Old ?section= values → current ids (app deep links keep working). */
const SECTION_ALIASES: Record<string, string> = {
  'terms-conditions': 'terms-of-service',
  'drivers-acknowledgment': 'rental-agreement',
  'host-rules': 'host-guidelines',
  community: 'guest-guidelines',
  cancellation: 'cancelation',
  fees: 'fees',
};

const SUPPORT_EMAIL = 'support@rentyourride.ca';

function linkifySupportEmail(text: string): ReactNode {
  if (!text.includes(SUPPORT_EMAIL)) return text;
  const parts = text.split(SUPPORT_EMAIL);
  return parts.reduce<ReactNode[]>((nodes, part, index) => {
    if (index > 0) {
      nodes.push(
        <a key={`email-${index}`} className="terms-email-link" href={CONTACT_MAILTO}>
          {SUPPORT_EMAIL}
        </a>,
      );
    }
    if (part) nodes.push(part);
    return nodes;
  }, []);
}

type LegalSection = {
  id: string;
  title: string;
  heading?: string;
  body?: string;
  blocks?: ContentBlock[];
  guidelines?: GuidelineSection[];
};

type LegalGroup = {
  id: string;
  title: string;
  sections: LegalSection[];
};

const GROUPS: LegalGroup[] = [
  {
    id: 'general-terms',
    title: 'General terms',
    sections: [
      {
        id: 'terms-of-service',
        title: 'Terms of Service',
        heading: 'Terms of Service',
        blocks: TERMS_OF_SERVICE_BLOCKS,
      },
      {
        id: 'privacy',
        title: 'Privacy Policy',
        heading: 'Privacy Policy',
        blocks: PRIVACY_POLICY_BLOCKS,
      },
      {
        id: 'cancelation',
        title: 'Cancellation policy',
        heading: 'Cancellation policy',
        blocks: CANCELATION_POLICY_BLOCKS,
      },
      {
        id: 'fees',
        title: 'Fees and charges',
        heading: 'Fees and charges',
        blocks: FEES_AND_CHARGES_BLOCKS,
      },
      {
        id: 'rental-agreement',
        title: 'Rental agreement terms',
        heading: 'Rental agreement terms',
        blocks: RENTAL_AGREEMENT_BLOCKS,
      },
    ],
  },
  {
    id: 'policies-rules',
    title: 'Trip policies',
    sections: [
      {
        id: 'additional-usage',
        title: 'Late returns and extensions',
        heading: 'Late returns and extensions',
        blocks: ADDITIONAL_USAGE_POLICY_BLOCKS,
      },
      {
        id: 'vehicle-cleaning',
        title: 'Cleaning, smoking and pets',
        heading: 'Cleaning, smoking and pets',
        blocks: VEHICLE_CLEANING_POLICY_BLOCKS,
      },
      {
        id: 'driving-parking-tickets',
        title: 'Tickets, tolls and towing',
        heading: 'Tickets, tolls and towing',
        blocks: DRIVING_PARKING_TICKETS_POLICY_BLOCKS,
      },
      {
        id: 'damage',
        title: 'Damage',
        heading: 'Damage',
        blocks: DAMAGE_POLICY_BLOCKS,
      },
      {
        id: 'booking-time-rules',
        title: 'Booking times',
        heading: 'Booking times',
        blocks: BOOKING_TIME_RULES_BLOCKS,
      },
      {
        id: 'out-of-app',
        title: 'Payments outside the app',
        heading: 'Payments outside the app',
        blocks: OUT_OF_APP_POLICY_BLOCKS,
      },
    ],
  },
  {
    id: 'community-guidelines',
    title: 'Community',
    sections: [
      {
        id: 'guest-guidelines',
        title: 'Community guidelines',
        heading: 'Community guidelines',
        guidelines: GUEST_GUIDELINE_SECTIONS,
      },
      {
        id: 'host-guidelines',
        title: 'Host rules',
        heading: 'Host rules',
        guidelines: HOST_GUIDELINE_SECTIONS,
      },
    ],
  },
];

const ALL_SECTIONS = GROUPS.flatMap((g) => g.sections);

function GuidelineBlocks({ sections }: { sections: GuidelineSection[] }) {
  return (
    <div className="guidelines-body">
      {sections.map((section, i) => {
        if (section.type === 'title') {
          return (
            <h3 key={i} className="guidelines-title">
              {section.text}
            </h3>
          );
        }
        if (section.type === 'bullet') {
          return (
            <p key={i} className="guidelines-copy">
              <span className="guidelines-lead">• {section.lead}</span>
              {section.rest}
            </p>
          );
        }
        if (section.type === 'item') {
          return (
            <p key={i} className="guidelines-copy guidelines-copy--item">
              {section.text}
            </p>
          );
        }
        if (section.type === 'emphasis') {
          return (
            <p key={i} className="guidelines-emphasis">
              {linkifySupportEmail(section.text)}
            </p>
          );
        }
        return (
          <p key={i} className="guidelines-copy">
            {linkifySupportEmail(section.text)}
          </p>
        );
      })}
    </div>
  );
}

function LegalBlocks({ blocks }: { blocks: ContentBlock[] }) {
  return (
    <>
      {blocks.map((block, i) => {
        if (block.type === 'updated') {
          return (
            <p key={i} className="terms-updated">
              {block.text}
            </p>
          );
        }
        if (block.type === 'p') {
          return (
            <p key={i} className="content-page-copy">
              {linkifySupportEmail(block.text)}
            </p>
          );
        }
        if (block.type === 'section') {
          return (
            <h3 key={i} className="terms-section-title">
              {block.title}
            </h3>
          );
        }
        if (block.type === 'acceptance') {
          return (
            <p key={i} className="terms-acceptance">
              {block.text}
            </p>
          );
        }
        if (block.type === 'bullets') {
          return (
            <ul key={i} className="terms-bullets">
              {block.items.map((item, bi) => (
                <li key={bi}>{item}</li>
              ))}
            </ul>
          );
        }
        if (block.type === 'letters') {
          return (
            <ul key={i} className="terms-letters">
              {block.items.map((item, li) => (
                <li key={li}>
                  <span className="terms-letter-mark">{item.mark}</span> {item.text}
                  {item.sub?.length ? (
                    <ul className="terms-letters terms-letters--nested">
                      {item.sub.map((s, si) => (
                        <li key={si}>
                          <span className="terms-letter-mark">{s.mark}</span> {s.text}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              ))}
            </ul>
          );
        }
        if (block.type === 'table') {
          return (
            <div key={i} className="terms-table-wrap">
              <table className="terms-table">
                <thead>
                  <tr>
                    {block.headers.map((header) => (
                      <th key={header} scope="col">
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, ri) => (
                    <tr key={ri}>
                      {row.map((cell, ci) => (
                        <td key={ci}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        if (block.type === 'sub') {
          return (
            <div key={i} className="terms-clause">
              <p className="content-page-copy">
                <span className="terms-clause-num">{block.id}</span>{' '}
                {linkifySupportEmail(block.text)}
              </p>
              {block.letters?.length ? (
                <ul className="terms-letters">
                  {block.letters.map((item, li) => (
                    <li key={li}>
                      <span className="terms-letter-mark">{item.mark}</span> {item.text}
                      {item.sub?.length ? (
                        <ul className="terms-letters terms-letters--nested">
                          {item.sub.map((s, si) => (
                            <li key={si}>
                              <span className="terms-letter-mark">{s.mark}</span> {s.text}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          );
        }
        return (
          <div key={i} className="terms-clause">
            <p className="content-page-copy">
              <span className="terms-clause-num">{block.n}.</span> {block.text}
            </p>
            {block.bullets?.length ? (
              <ul className="terms-bullets">
                {block.bullets.map((item, bi) => (
                  <li key={bi}>{item}</li>
                ))}
              </ul>
            ) : null}
          </div>
        );
      })}
    </>
  );
}

export default function TermsConditionsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawSection = searchParams.get('section');
  const sectionParam =
    (rawSection && (SECTION_ALIASES[rawSection] || rawSection)) || null;
  const initialId =
    ALL_SECTIONS.find((s) => s.id === sectionParam)?.id ?? ALL_SECTIONS[0].id;
  const [activeId, setActiveId] = useState<string>(initialId);
  const active = ALL_SECTIONS.find((s) => s.id === activeId) ?? ALL_SECTIONS[0];

  useEffect(() => {
    if (!sectionParam) return;
    const match = ALL_SECTIONS.find((s) => s.id === sectionParam);
    if (match) setActiveId(match.id);
  }, [sectionParam]);

  const selectSection = (id: string) => {
    setActiveId(id);
    setSearchParams(id === ALL_SECTIONS[0].id ? {} : { section: id }, {
      replace: true,
    });
  };

  return (
    <PageShell>
      <PageMeta
        title="Terms and policies | Rent Your Ride"
        description="Terms of Service, Privacy Policy, cancellation, fees and rental agreement terms."
        canonical={`${SITE_ORIGIN}/terms-conditions`}
        jsonLd={breadcrumbLd([{ name: 'Terms and policies', path: '/terms-conditions' }])}
      />
      <div className="mkt mkt--banded mkt--policies">
        <header className="mkt__intro">
          <p className="mkt__eyebrow">Legal</p>
          <h1 className="mkt__title">
            Terms and <span className="mkt-mark">policies</span>
          </h1>
          <p className="mkt__lead">The rules for everyone who uses Rent Your Ride.</p>
        </header>

        <div className="mkt-policies">
          <label className="mkt-policies__picker">
            <span className="ui-sr-only">Policy section</span>
            <select
              value={activeId}
              onChange={(e) => selectSection(e.target.value)}
              aria-label="Policy section"
            >
              {GROUPS.map((group) => (
                <optgroup key={group.id} label={group.title}>
                  {group.sections.map((section) => (
                    <option key={section.id} value={section.id}>
                      {section.title}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>

          <nav className="mkt-policies__nav" aria-label="Policy sections">
            {GROUPS.map((group) => (
              <div key={group.id} className="mkt-policies__group">
                <p className="mkt-policies__group-title">{group.title}</p>
                {group.sections.map((section) => (
                  <button
                    key={section.id}
                    type="button"
                    className={`mkt-policies__link${activeId === section.id ? ' is-active' : ''}`}
                    onClick={() => selectSection(section.id)}
                  >
                    {section.title}
                  </button>
                ))}
              </div>
            ))}
          </nav>

          <article className="mkt-policies__panel terms-panel">
            <h2 className="content-page-heading">{active.heading ?? active.title}</h2>
            {active.guidelines ? (
              <GuidelineBlocks sections={active.guidelines} />
            ) : active.blocks ? (
              <LegalBlocks blocks={active.blocks} />
            ) : (
              (active.body ?? PLACEHOLDER).split('\n\n').map((para, i) => (
                <p key={i} className="content-page-copy">
                  {para}
                </p>
              ))
            )}
          </article>
        </div>
      </div>
    </PageShell>
  );
}
