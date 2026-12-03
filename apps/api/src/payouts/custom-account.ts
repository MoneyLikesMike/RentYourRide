import { BadRequestException } from '@nestjs/common';
import type { PayoutSetupDto } from './payout-setup.dto';

export const RENTAL_MCC = '7512';
export const PRODUCT_DESCRIPTION = 'Renting my vehicle to guests on Rent Your Ride';
export const PLATFORM_URL = 'https://rentyourride.ca';

/** Host profile page if the site has one, else the first live listing, else the homepage. */
export function payoutBusinessUrl(input?: { profileUrl?: string | null; publishedListingId?: string | null }) {
  const profile = input?.profileUrl?.trim();
  if (profile) return profile;
  const listingId = input?.publishedListingId?.trim();
  if (listingId) return `${PLATFORM_URL}/find-your-car/${encodeURIComponent(listingId)}`;
  return PLATFORM_URL;
}

export function toE164(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  if (digits.length === 10) return `+1${digits}`;
  return raw.startsWith('+') ? raw : `+${digits}`;
}

function address(dto: PayoutSetupDto, prefix: 'home' | 'company' = 'home') {
  const line1 = prefix === 'company' && dto.companyAddressLine1 ? dto.companyAddressLine1 : dto.addressLine1;
  const city = prefix === 'company' && dto.companyCity ? dto.companyCity : dto.city;
  const region = prefix === 'company' && dto.companyRegion ? dto.companyRegion : dto.region;
  const postal = prefix === 'company' && dto.companyPostalCode ? dto.companyPostalCode : dto.postalCode;
  return {
    line1,
    line2: prefix === 'home' ? dto.addressLine2 || undefined : undefined,
    city,
    state: region,
    postal_code: String(postal || '').replace(/\s+/g, ''),
    country: dto.country,
  };
}

function person(dto: PayoutSetupDto) {
  const [year, month, day] = dto.dateOfBirth.split('-').map(Number);
  const relationship = dto.businessType === 'company'
    ? {
        representative: true,
        title: dto.roleTitle,
        owner: dto.owner === true,
        percent_ownership: dto.owner ? Number(dto.ownershipPercent) || undefined : undefined,
        director: dto.director === true,
        executive: dto.executive === true,
      }
    : { title: 'Owner' };
  return {
    first_name: dto.firstName,
    last_name: dto.lastName,
    email: dto.email,
    phone: toE164(dto.phone),
    dob: { day, month, year },
    address: address(dto),
    relationship,
  };
}

export function externalAccount(dto: PayoutSetupDto) {
  const routing = dto.bankCountry === 'CA'
    ? `${dto.transitNumber ?? ''}-${dto.institutionNumber ?? ''}`
    : (dto.routingNumber ?? '');
  if (routing.replace(/\D/g, '').length < 3) {
    throw new BadRequestException('Bank routing details are incomplete.');
  }
  return {
    object: 'bank_account' as const,
    country: dto.bankCountry,
    currency: dto.currency.toLowerCase(),
    account_holder_name: `${dto.firstName} ${dto.lastName}`.trim(),
    account_holder_type: dto.businessType === 'company' ? 'company' as const : 'individual' as const,
    routing_number: routing,
    account_number: dto.accountNumber,
  };
}

/** Custom connected account create params. Transfers only. URL and title are filled in, not asked. */
export function customAccountCreateParams(
  dto: PayoutSetupDto,
  ip: string,
  now = new Date(),
  urlInput?: { profileUrl?: string | null; publishedListingId?: string | null },
) {
  if (!dto.tosAccepted) throw new BadRequestException('Agree to the Stripe terms to finish.');
  if (!ip) throw new BadRequestException('Could not record the terms acceptance.');
  const businessType = dto.businessType === 'company' ? 'company' : 'individual';
  const base = {
    type: 'custom' as const,
    country: dto.country,
    email: dto.email,
    business_type: businessType,
    capabilities: { transfers: { requested: true } },
    business_profile: {
      mcc: RENTAL_MCC,
      product_description: PRODUCT_DESCRIPTION,
      url: payoutBusinessUrl(urlInput),
      ...(businessType === 'company' ? { support_phone: toE164(dto.phone) } : {}),
    },
    tos_acceptance: {
      date: Math.floor(now.getTime() / 1000),
      ip,
      service_agreement: 'full' as const,
    },
    external_account: externalAccount(dto),
  };
  if (businessType === 'company') {
    return {
      ...base,
      company: {
        name: dto.companyName,
        tax_id: dto.businessNumber || undefined,
        phone: toE164(dto.phone),
        address: address(dto, dto.companyAddressLine1 ? 'company' : 'home'),
        owners_provided: dto.ownersProvided !== false,
        directors_provided: dto.directorsProvided !== false,
        executives_provided: dto.executivesProvided !== false,
      },
    };
  }
  return { ...base, individual: person(dto) };
}

/** Company accounts also need the representative person. */
export function representativeParams(dto: PayoutSetupDto) {
  if (dto.businessType !== 'company') return null;
  return person(dto);
}
