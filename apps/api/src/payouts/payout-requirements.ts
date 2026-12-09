export type RequirementRow = {
  key: string;
  label: string;
  status: 'needed' | 'done';
  kind: 'document' | 'sin' | 'address' | 'stripe';
  field?: string;
};

const ID = /verification\.document(?!.*additional)|individual\.verification\.document$/;
const SIN = /id_number|ssn_last_4|\.ssn$/;
const ADDRESS_DOC = /additional_document|address\.document/;

/** Known Stripe requirement keys → plain admin labels. */
const PLAIN_BY_KEY: Record<string, string> = {
  'individual.dob.day': 'Date of birth',
  'individual.dob.month': 'Date of birth',
  'individual.dob.year': 'Date of birth',
  'individual.dob': 'Date of birth',
  'individual.first_name': 'Legal first name',
  'individual.last_name': 'Legal last name',
  'individual.email': 'Email',
  'individual.phone': 'Phone number',
  'individual.address.line1': 'Home address',
  'individual.address.city': 'Home address',
  'individual.address.state': 'Home address',
  'individual.address.postal_code': 'Home address',
  'individual.address.country': 'Home address',
  'individual.address': 'Home address',
  'individual.verification.document': 'ID document',
  'individual.verification.document.front': 'ID document (front)',
  'individual.verification.document.back': 'ID document (back)',
  'individual.verification.additional_document': 'Proof of address',
  'individual.verification.additional_document.front': 'Proof of address',
  'individual.verification.additional_document.back': 'Proof of address',
  'individual.verification.proof_of_liveness': 'A quick identity check',
  'individual.id_number': 'SIN last digits',
  'individual.ssn_last_4': 'SIN last digits',
  'individual.verification.document.details': 'ID document details',
  'business_profile.mcc': 'Business category',
  'business_profile.url': 'Business website',
  'business_profile.product_description': 'Business description',
  'company.name': 'Business name',
  'company.tax_id': 'Business tax ID',
  'company.address.line1': 'Business address',
  'company.address.city': 'Business address',
  'company.address.state': 'Business address',
  'company.address.postal_code': 'Business address',
  'company.address.country': 'Business address',
  'tos_acceptance.date': 'Accept Stripe terms',
  'tos_acceptance.ip': 'Accept Stripe terms',
  'external_account': 'Bank account',
  'settings.payments.statement_descriptor': 'Statement descriptor',
};

const PLAIN_BY_FRAGMENT: Array<{ test: RegExp; label: string }> = [
  { test: /proof_of_liveness/, label: 'A quick identity check' },
  { test: /ssn_last_4|id_number|\.ssn$/, label: 'SIN last digits' },
  { test: /additional_document|address\.document/, label: 'Proof of address' },
  { test: /verification\.document/, label: 'ID document' },
  { test: /\.dob\b|date_of_birth/, label: 'Date of birth' },
  { test: /address\.(line|city|state|postal|country)/, label: 'Home address' },
  { test: /first_name/, label: 'Legal first name' },
  { test: /last_name/, label: 'Legal last name' },
  { test: /external_account|bank_account/, label: 'Bank account' },
  { test: /tos_acceptance/, label: 'Accept Stripe terms' },
  { test: /tax_id/, label: 'Tax ID' },
  { test: /phone/, label: 'Phone number' },
  { test: /email/, label: 'Email' },
];

/** Turn a Stripe requirement key into a short plain label (never a repeated generic). */
export function plainRequirementLabel(field: string): string {
  const key = String(field || '').trim();
  if (!key) return 'More information';
  if (PLAIN_BY_KEY[key]) return PLAIN_BY_KEY[key]!;
  for (const row of PLAIN_BY_FRAGMENT) {
    if (row.test.test(key)) return row.label;
  }
  return tidyRequirementKey(key);
}

function tidyRequirementKey(field: string): string {
  const leaf = field.split('.').filter(Boolean).pop() || field;
  const words = leaf
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .trim()
    .toLowerCase();
  if (!words) return 'More information';
  // "ssn last 4" → "SIN last digits" style polish for common leftovers
  const polished = words
    .replace(/\bssn\b/g, 'SIN')
    .replace(/\bdob\b/g, 'date of birth')
    .replace(/\bmcc\b/g, 'category');
  return polished.charAt(0).toUpperCase() + polished.slice(1);
}

/**
 * Plain-language Stripe requirement rows for admin + host UI.
 * Dedupes by label so 13 unknown keys never become 13 identical lines.
 */
export function requirementRows(currentlyDue: string[] = [], pastDue: string[] = []): RequirementRow[] {
  const due = [...new Set([...currentlyDue, ...pastDue])];
  const rows: RequirementRow[] = [];
  const take = (test: RegExp) => {
    const hit = due.filter((field) => test.test(field));
    hit.forEach((field) => {
      const index = due.indexOf(field);
      if (index >= 0) due.splice(index, 1);
    });
    return hit;
  };
  if (take(ID).length) {
    rows.push({ key: 'id', label: 'Photo of your ID', status: 'needed', kind: 'document' });
  }
  if (take(SIN).length) {
    rows.push({ key: 'sin', label: 'Social Insurance Number', status: 'needed', kind: 'sin' });
  }
  if (take(ADDRESS_DOC).length) {
    rows.push({ key: 'address', label: 'Proof of address', status: 'needed', kind: 'address' });
  }

  const seenLabels = new Set(rows.map((row) => row.label));
  for (const field of due) {
    const label = plainRequirementLabel(field);
    if (seenLabels.has(label)) continue;
    seenLabels.add(label);
    rows.push({
      key: field,
      label,
      status: 'needed',
      kind: 'stripe',
      field,
    });
  }
  return rows;
}
