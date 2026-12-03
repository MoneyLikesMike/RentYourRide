# Hosting — build notes

## Answer 27 — Stripe test signup (3 Dec 2026)

A Custom individual account was created in Stripe test mode with only the 13a–13b fields: Canada, `transfers` requested, MCC `7512`, product description “Renting my vehicle to guests on Rent Your Ride”, no `business_profile.url`, date of birth `1901-01-01`, address line 1 `address_full_match`, Winnipeg MB `R3C 0A1`, phone, email, terms accepted with a real IP and `service_agreement: full`, and the Canadian test bank (transit `11000`, institution `000`, account `000123456789`). No SIN and no ID document were sent.

Stripe’s response:

- `requirements.currently_due`: `business_profile.url`, `individual.relationship.title`
- `requirements.eventually_due`: `business_profile.url`, `individual.relationship.title`
- `requirements.past_due`: `business_profile.url`, `individual.relationship.title`
- `requirements.disabled_reason`: `requirements.past_due`
- `payouts_enabled`: false

Screens 13a–13d were not built. Those two fields are due at signup, which is more than answers 18–23 and 27 allow the form to collect.
