import type { Prisma } from "../../generated/prisma/client.js";

export const CARD_SNAPSHOT_VERSION = 1;

interface AddressSnapshot {
  addressLine1: string | null;
  locality: string | null;
  city: string | null;
  postalCode: string | null;
  country: string | null;
  state: string | null;
}

function addressSnapshot(
  address:
    | {
        addressLine1: string | null;
        locality: string | null;
        city: string | null;
        postalCode: string | null;
        country: { name: string } | null;
        state: { name: string } | null;
      }
    | null,
): AddressSnapshot | null {
  if (!address) {
    return null;
  }

  return {
    addressLine1: address.addressLine1,
    locality: address.locality,
    city: address.city,
    postalCode: address.postalCode,
    country: address.country?.name ?? null,
    state: address.state?.name ?? null,
  };
}

function dateOnly(value: Date | null): string | null {
  return value ? value.toISOString().slice(0, 10) : null;
}

/**
 * A snapshot freezes everything the card shows at the moment it is issued.
 * Reprinting an old card always produces the same result, even if the person
 * later moves or changes their name.
 */
export function buildCardSnapshot(input: {
  cardNumber: string;
  issuedAt: Date;
  membership: {
    id: number;
    externalIdentifier: string | null;
    status: string;
    validFrom: Date | null;
    validUntil: Date | null;
    customData: Prisma.JsonValue;
    person: {
      id: number;
      firstName: string;
      middleName: string | null;
      lastName: string | null;
      displayName: string | null;
      dateOfBirth: Date | null;
      email: string | null;
      phone: string | null;
      photoAttachmentId: number | null;
      address: Parameters<typeof addressSnapshot>[0];
    };
    organization: {
      id: number;
      name: string;
      code: string | null;
      email: string | null;
      phone: string | null;
      attachmentId: number | null;
      address: Parameters<typeof addressSnapshot>[0];
    };
    membershipType: { code: string; name: string };
  };
  template: { name: string; versionNumber: number };
}) {
  const { membership } = input;

  return {
    version: CARD_SNAPSHOT_VERSION,
    cardNumber: input.cardNumber,
    issuedAt: input.issuedAt.toISOString(),
    person: {
      id: membership.person.id,
      firstName: membership.person.firstName,
      middleName: membership.person.middleName,
      lastName: membership.person.lastName,
      displayName: membership.person.displayName,
      fullName: [
        membership.person.firstName,
        membership.person.middleName,
        membership.person.lastName,
      ]
        .filter(Boolean)
        .join(" "),
      dateOfBirth: dateOnly(membership.person.dateOfBirth),
      email: membership.person.email,
      phone: membership.person.phone,
      photoUrl:
        membership.person.photoAttachmentId !== null
          ? `/api/attachments/${membership.person.photoAttachmentId}`
          : null,
      address: addressSnapshot(membership.person.address),
    },
    organization: {
      id: membership.organization.id,
      name: membership.organization.name,
      code: membership.organization.code,
      email: membership.organization.email,
      phone: membership.organization.phone,
      logoUrl:
        membership.organization.attachmentId !== null
          ? `/api/attachments/${membership.organization.attachmentId}`
          : null,
      address: addressSnapshot(membership.organization.address),
    },
    membership: {
      id: membership.id,
      externalIdentifier: membership.externalIdentifier,
      status: membership.status,
      validFrom: dateOnly(membership.validFrom),
      validUntil: dateOnly(membership.validUntil),
      customData: membership.customData,
    },
    membershipType: {
      code: membership.membershipType.code,
      name: membership.membershipType.name,
    },
    template: {
      name: input.template.name,
      versionNumber: input.template.versionNumber,
    },
  };
}
