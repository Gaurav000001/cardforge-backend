import { env } from "../../config/env.js";
import { ConsoleMailer } from "./console.mailer.js";
import type { Mailer } from "./mailer.interface.js";
import { SmtpMailer } from "./smtp.mailer.js";

function createMailer(): Mailer {
  return env.MAIL_TRANSPORT === "smtp" ? new SmtpMailer() : new ConsoleMailer();
}

export const mailer = createMailer();
