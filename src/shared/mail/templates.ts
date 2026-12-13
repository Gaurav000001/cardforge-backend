import type { MailContent } from "./mailer.interface.js";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function signupOtpEmail(input: {
  firstName: string;
  code: string;
  expiresMinutes: number;
}): MailContent {
  const firstName = escapeHtml(input.firstName);

  return {
    subject: "Your CardForge verification code",
    text: [
      `Hi ${input.firstName},`,
      "",
      `Your CardForge verification code is ${input.code}.`,
      `It expires in ${input.expiresMinutes} minutes.`,
      "",
      "If you did not create an account, you can ignore this email.",
    ].join("\n"),
    html: `
      <p>Hi ${firstName},</p>
      <p>Your CardForge verification code is:</p>
      <p style="font-size:32px;letter-spacing:8px;font-weight:bold;">${input.code}</p>
      <p>It expires in ${input.expiresMinutes} minutes.</p>
      <p>If you did not create an account, you can ignore this email.</p>
    `.trim(),
  };
}

export function inviteEmail(input: {
  tenantName: string;
  inviterName: string;
  roleLabel: string;
  link: string;
  expiresHours: number;
}): MailContent {
  const tenantName = escapeHtml(input.tenantName);
  const inviterName = escapeHtml(input.inviterName);
  const roleLabel = escapeHtml(input.roleLabel);
  const link = escapeHtml(input.link);

  return {
    subject: `${input.inviterName} invited you to ${input.tenantName} on CardForge`,
    text: [
      `${input.inviterName} invited you to join ${input.tenantName} on CardForge as ${input.roleLabel}.`,
      "",
      "Open this link to set your password and activate your account:",
      input.link,
      "",
      `The link expires in ${input.expiresHours} hours.`,
      "If you were not expecting this invitation, you can ignore this email.",
    ].join("\n"),
    html: `
      <p><strong>${inviterName}</strong> invited you to join <strong>${tenantName}</strong> on CardForge as <strong>${roleLabel}</strong>.</p>
      <p><a href="${link}">Set your password and activate your account</a></p>
      <p>The link expires in ${input.expiresHours} hours.</p>
      <p>If you were not expecting this invitation, you can ignore this email.</p>
    `.trim(),
  };
}
