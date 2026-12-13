import {
  cardLayoutV1Schema,
  renderCardSvg,
  type RenderData,
} from "@gaurav-ganguly/cardforge-card-renderer";

import { AppError } from "../../shared/errors/app-error.js";

function avatarDataUrl(
  label: string,
  background: string,
  foreground = "#ffffff",
): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="400" viewBox="0 0 320 400"><rect width="320" height="400" fill="${background}"/><circle cx="160" cy="150" r="62" fill="${foreground}" opacity="0.9"/><path d="M40 400c0-72 54-124 120-124s120 52 120 124z" fill="${foreground}" opacity="0.9"/><text x="160" y="372" font-family="Arial, sans-serif" font-size="30" font-weight="bold" fill="${background}" text-anchor="middle">${label}</text></svg>`;

  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

/**
 * Placeholder data used to preview a template before any card is issued.
 * It mirrors the snapshot shape that issued cards use for their bindings.
 */
export const templatePreviewData: RenderData = {
  cardNumber: "RVS-2026-000123",
  issuedAt: "2026-01-01T00:00:00.000Z",
  person: {
    firstName: "Asha",
    middleName: null,
    lastName: "Kumar",
    displayName: "Asha Kumar",
    fullName: "Asha Kumar",
    dateOfBirth: "2001-04-18",
    email: "asha.kumar@example.com",
    phone: "+91 98765 43210",
    photoUrl: avatarDataUrl("AK", "#4f46e5"),
    address: {
      addressLine1: "12 Lake View Road",
      city: "Bengaluru",
      state: "Karnataka",
      postalCode: "560001",
      country: "India",
    },
  },
  organization: {
    name: "Riverside School",
    code: "RVS",
    email: "office@riverside.example",
    phone: "+91 80 4123 9000",
    logoUrl: avatarDataUrl("RS", "#0f172a"),
    address: {
      addressLine1: "1 Riverside Campus",
      city: "Bengaluru",
      state: "Karnataka",
      postalCode: "560002",
      country: "India",
    },
  },
  membership: {
    externalIdentifier: "EMP-1042",
    status: "active",
    validFrom: "2026-01-01",
    validUntil: "2027-12-31",
    customData: { department: "Science" },
  },
  membershipType: { code: "STAFF", name: "Staff" },
  template: { name: "Staff card", versionNumber: 1 },
};

export function renderTemplatePreview(
  version: { frontLayout: unknown; backLayout: unknown },
  side: "front" | "back",
): string {
  const rawLayout =
    side === "front" ? version.frontLayout : version.backLayout;

  if (rawLayout === null || rawLayout === undefined) {
    throw new AppError(
      400,
      "TEMPLATE_SIDE_NOT_DESIGNED",
      `This template has no ${side} design.`,
    );
  }

  const layout = cardLayoutV1Schema.safeParse(rawLayout);

  if (!layout.success) {
    throw new AppError(
      500,
      "TEMPLATE_LAYOUT_INVALID",
      `The ${side} layout of this template is invalid.`,
    );
  }

  return renderCardSvg(layout.data, templatePreviewData);
}
