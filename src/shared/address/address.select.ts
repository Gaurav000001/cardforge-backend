export const addressSelect = {
  id: true,
  addressLine1: true,
  locality: true,
  city: true,
  postalCode: true,
  countryId: true,
  stateId: true,
  country: { select: { id: true, name: true } },
  state: { select: { id: true, name: true } },
} as const;
