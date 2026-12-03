import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { customAccountCreateParams, payoutBusinessUrl, representativeParams, PLATFORM_URL, PRODUCT_DESCRIPTION } from './custom-account';
import { PayoutSetupDto } from './payout-setup.dto';

function individual(): PayoutSetupDto {
  return {
    firstName: 'Ada',
    lastName: 'Host',
    email: 'ada@example.com',
    dateOfBirth: '1990-04-12',
    addressLine1: '1 Main St',
    city: 'Winnipeg',
    region: 'MB',
    postalCode: 'R3C 0A1',
    country: 'CA',
    phone: '2045550100',
    currency: 'CAD',
    bankCountry: 'CA',
    accountNumber: '000123456789',
    transitNumber: '11000',
    institutionNumber: '000',
    businessType: 'individual',
    tosAccepted: true,
  };
}

describe('custom connected account payloads', () => {
  const now = new Date('2026-12-03T15:00:00Z');

  it('builds an individual account with transfers only and the automatic profile fields', () => {
    const params = customAccountCreateParams(individual(), '203.0.113.8', now);
    assert.equal(params.type, 'custom');
    assert.deepEqual(params.capabilities, { transfers: { requested: true } });
    assert.deepEqual(params.business_profile, {
      mcc: '7512',
      product_description: PRODUCT_DESCRIPTION,
      url: PLATFORM_URL,
    });
    assert.equal(params.individual?.relationship?.title, 'Owner');
    const listingId = '11111111-2222-3333-4444-555555555555';
    const live = customAccountCreateParams(individual(), '203.0.113.8', now, { publishedListingId: listingId });
    assert.equal(live.business_profile.url, payoutBusinessUrl({ publishedListingId: listingId }));
    assert.equal(
      payoutBusinessUrl({ profileUrl: 'https://rentyourride.ca/hosts/ada' }),
      'https://rentyourride.ca/hosts/ada',
    );
    assert.deepEqual(params.tos_acceptance, {
      date: Math.floor(now.getTime() / 1000),
      ip: '203.0.113.8',
      service_agreement: 'full',
    });
    assert.equal(params.individual?.first_name, 'Ada');
    assert.deepEqual(params.individual?.dob, { day: 12, month: 4, year: 1990 });
    assert.equal(params.external_account.routing_number, '11000-000');
    assert.equal(params.external_account.account_number, '000123456789');
    assert.equal(representativeParams(individual()), null);
  });

  it('builds a company account and a representative role', () => {
    const dto: PayoutSetupDto = {
      ...individual(),
      businessType: 'company',
      companyName: 'Host Cars Ltd',
      businessNumber: '123456789',
      roleTitle: 'Owner',
      owner: true,
      ownershipPercent: 100,
      director: true,
      executive: true,
    };
    const params = customAccountCreateParams(dto, '203.0.113.9', now);
    assert.equal(params.business_type, 'company');
    assert.equal(params.company?.name, 'Host Cars Ltd');
    assert.equal(params.company?.tax_id, '123456789');
    assert.equal('individual' in params, false);
    assert.equal(params.external_account.account_holder_type, 'company');
    assert.equal(params.business_profile.support_phone, '+12045550100');
    const person = representativeParams(dto);
    assert.equal(person?.first_name, 'Ada');
    assert.equal(person?.email, 'ada@example.com');
    assert.equal(person?.phone, '+12045550100');
    assert.deepEqual(person?.dob, { day: 12, month: 4, year: 1990 });
    assert.equal(person?.address.line1, '1 Main St');
    assert.deepEqual(person?.relationship, {
      representative: true,
      title: 'Owner',
      owner: true,
      percent_ownership: 100,
      director: true,
      executive: true,
    });
  });
});
