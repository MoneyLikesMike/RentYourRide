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

function stripeLabel(field: string) {
  if (field.includes('proof_of_liveness')) return 'A quick identity check';
  return 'Stripe needs more information';
}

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
  if (take(ID).length) rows.push({ key: 'id', label: 'Photo of your ID', status: 'needed', kind: 'document' });
  if (take(SIN).length) rows.push({ key: 'sin', label: 'Social Insurance Number', status: 'needed', kind: 'sin' });
  if (take(ADDRESS_DOC).length) rows.push({ key: 'address', label: 'Proof of address', status: 'needed', kind: 'address' });
  due.forEach((field) => {
    rows.push({ key: field, label: stripeLabel(field), status: 'needed', kind: 'stripe', field });
  });
  return rows;
}
