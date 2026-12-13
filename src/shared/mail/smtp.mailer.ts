import nodemailer, { type Transporter } from "nodemailer";

import { env } from "../../config/env.js";
import type { Mailer, MailMessage } from "./mailer.interface.js";

export class SmtpMailer implements Mailer {
  private readonly transporter: Transporter;
  
  constructor() {
    if (!env.SMTP_HOST) {
      throw new Error("SMTP_HOST is required when MAIL_TRANSPORT=smtp");
    }
    
    this.transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth:
        env.SMTP_USER && env.SMTP_PASS
          ? {
              user: env.SMTP_USER,
              pass: env.SMTP_PASS,
            }
          : undefined,
    });
  }

  async send(message: MailMessage): Promise<void> {
    await this.transporter.sendMail({
      from: env.MAIL_FROM,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
  }
}
