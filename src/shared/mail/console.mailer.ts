import type { Mailer, MailMessage } from "./mailer.interface.js";

/**
 * Development transport. It prints the whole email to the terminal so you can
 * copy OTP codes and invite links without configuring an email provider.
 */
export class ConsoleMailer implements Mailer {
  async send(message: MailMessage): Promise<void> {
    console.log("\n=== EMAIL (console transport) ===");
    console.log(`To: ${message.to}`);
    console.log(`Subject: ${message.subject}`);
    console.log("");
    console.log(message.text);
    console.log("=== END EMAIL ===\n");
  }
}
