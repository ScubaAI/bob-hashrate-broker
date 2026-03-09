/**
 * EmailService
 *
 * Reads incoming emails to extract OTP / 2FA codes for LEDN automation.
 *
 * TODO: Choose email access method (IMAP, Gmail API, Mailgun webhook, etc.)
 * TODO: Implement OTP extraction via regex from email body
 * TODO: Implement polling or push-notification mode
 * TODO: Handle email timeouts and retries
 * TODO: Mask/redact sensitive data in logs
 */

export class EmailService {
    constructor() {
        // TODO: configure email provider credentials from env
    }

    async getLatestOTP(sender: string, timeoutMs = 30_000): Promise<string> {
        // TODO: poll inbox for recent email from `sender` and extract OTP
        throw new Error('Not implemented');
    }
}
