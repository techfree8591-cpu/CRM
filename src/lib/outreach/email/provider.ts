import crypto from "crypto";

export interface EmailSendResult {
  id: string;
  success: boolean;
  error?: string;
}

export interface WebhookEvent {
  type: "sent" | "delivered" | "opened" | "bounced" | "complained" | "unsubscribed" | "failed";
  emailId: string;
  email: string;
  timestamp: string;
  eventId?: string;
}

export interface EmailProvider {
  send(params: {
    from: string;
    to: string;
    subject: string;
    html: string;
    text?: string;
    replyTo?: string;
    tags?: { name: string; value: string }[];
  }): Promise<EmailSendResult>;

  sendTest(params: {
    from: string;
    to: string;
    subject: string;
    html: string;
    text?: string;
  }): Promise<EmailSendResult>;

  schedule(params: {
    from: string;
    to: string;
    subject: string;
    html: string;
    text?: string;
    replyTo?: string;
    sendAt: Date;
    tags?: { name: string; value: string }[];
  }): Promise<EmailSendResult>;

  getStatus(id: string): Promise<{
    status: "queued" | "sent" | "delivered" | "opened" | "bounced" | "failed";
    error?: string;
  }>;

  handleWebhook(body: unknown): Promise<WebhookEvent | null>;

  isConfigured(): boolean;
}

/**
 * Resend email provider implementation
 */
export class ResendProvider implements EmailProvider {
  private apiKey: string;
  private baseUrl = "https://api.resend.com";
  private webhookSecret: string;

  constructor(apiKey: string, webhookSecret?: string) {
    this.apiKey = apiKey;
    this.webhookSecret = webhookSecret || process.env.RESEND_WEBHOOK_SECRET || "";
  }

  isConfigured(): boolean {
    return !!this.apiKey && this.apiKey.startsWith("re_") && this.apiKey.length > 10;
  }

  async send(params: {
    from: string;
    to: string;
    subject: string;
    html: string;
    text?: string;
    replyTo?: string;
    tags?: { name: string; value: string }[];
  }): Promise<EmailSendResult> {
    if (!this.isConfigured()) {
      return { id: "", success: false, error: "Email provider not configured. Add RESEND_API_KEY to your environment variables." };
    }

    try {
      const body: Record<string, unknown> = {
        from: params.from,
        to: [params.to],
        subject: params.subject,
        html: params.html,
        tags: params.tags || [{ name: "outreach", value: "campaign" }],
      };

      if (params.text) body.text = params.text;
      if (params.replyTo) body.reply_to = params.replyTo;

      const response = await fetch(`${this.baseUrl}/emails`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const errorText = await response.text();
        let errorMessage = `Provider error (${response.status})`;

        try {
          const errorData = JSON.parse(errorText);
          errorMessage = errorData.message || errorData.error?.message || errorMessage;
        } catch {
          errorMessage = errorText.slice(0, 200) || errorMessage;
        }

        // Map common Resend errors to user-friendly messages
        if (response.status === 422) {
          errorMessage = "Invalid email parameters: " + errorMessage;
        } else if (response.status === 429) {
          errorMessage = "Rate limit exceeded. Please wait a moment and try again.";
        } else if (response.status === 403) {
          errorMessage = "Email sending forbidden. Check your Resend API key and domain verification.";
        }

        return { id: "", success: false, error: errorMessage };
      }

      const data = await response.json();
      return { id: data.id, success: true };
    } catch (error) {
      if (error instanceof Error) {
        if (error.name === "AbortError") {
          return { id: "", success: false, error: "Request timed out. Please try again." };
        }
        return { id: "", success: false, error: error.message };
      }
      return { id: "", success: false, error: "Unknown error occurred" };
    }
  }

  async sendTest(params: {
    from: string;
    to: string;
    subject: string;
    html: string;
    text?: string;
  }): Promise<EmailSendResult> {
    return this.send({
      ...params,
      tags: [{ name: "outreach", value: "test" }],
    });
  }

  async schedule(params: {
    from: string;
    to: string;
    subject: string;
    html: string;
    text?: string;
    replyTo?: string;
    sendAt: Date;
    tags?: { name: string; value: string }[];
  }): Promise<EmailSendResult> {
    if (!this.isConfigured()) {
      return { id: "", success: false, error: "Email provider not configured" };
    }

    try {
      const body: Record<string, unknown> = {
        from: params.from,
        to: [params.to],
        subject: params.subject,
        html: params.html,
        scheduled_at: params.sendAt.toISOString(),
        tags: params.tags || [{ name: "outreach", value: "campaign" }],
      };

      if (params.text) body.text = params.text;
      if (params.replyTo) body.reply_to = params.replyTo;

      const response = await fetch(`${this.baseUrl}/emails`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const error = await response.text();
        return { id: "", success: false, error };
      }

      const data = await response.json();
      return { id: data.id, success: true };
    } catch (error) {
      return {
        id: "",
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
      };
    }
  }

  async getStatus(id: string) {
    if (!this.isConfigured()) {
      return { status: "failed" as const, error: "Email provider not configured" };
    }

    try {
      const response = await fetch(`${this.baseUrl}/emails/${id}`, {
        headers: { Authorization: `Bearer ${this.apiKey}` },
      });

      if (!response.ok) {
        return { status: "failed" as const, error: "Email not found" };
      }

      const data = await response.json();
      return { status: data.status || ("sent" as const) };
    } catch {
      return { status: "failed" as const, error: "Request failed" };
    }
  }

  async handleWebhook(
    body: unknown
  ): Promise<WebhookEvent | null> {
    const event = body as {
      type: string;
      created_at: string;
      data: {
        email_id: string;
        from: string;
        to: string[];
        created_at: string;
      };
    };

    const typeMap: Record<string, WebhookEvent["type"]> = {
      "email.sent": "sent",
      "email.delivered": "delivered",
      "email.opened": "opened",
      "email.bounced": "bounced",
      "email.complained": "complained",
      "email.delivery_delayed": "sent",
      "email.failed": "failed",
    };

    const type = typeMap[event.type];
    if (!type) return null;

    return {
      type,
      emailId: event.data?.email_id || "",
      email: event.data?.to?.[0] || "",
      timestamp: event.data?.created_at || event.created_at || new Date().toISOString(),
      eventId: (body as Record<string, unknown>).webhook_id as string | undefined,
    };
  }

  /**
   * Verify Resend webhook signature (if webhook secret is configured)
   */
  verifyWebhookSignature(
    payload: string,
    signatureHeader: string | null
  ): boolean {
    if (!this.webhookSecret) {
      // In production, webhook secret MUST be configured
      const isProduction = process.env.NODE_ENV === "production";
      if (isProduction) {
        console.error("RESEND_WEBHOOK_SECRET not configured in production - rejecting webhook");
        return false;
      }
      console.warn("RESEND_WEBHOOK_SECRET not configured - webhook signature not verified (dev mode)");
      return true;
    }

    if (!signatureHeader) return false;

    // Resend uses svix for webhook signatures
    // Format: "v1,<base64_signature>" or multiple signatures
    const signatures = signatureHeader.split(" ");

    for (const sig of signatures) {
      const parts = sig.split(",");
      if (parts.length !== 2) continue;

      const [version, signature] = parts;
      if (version !== "v1") continue;

      try {
        const expectedSignature = crypto
          .createHmac("sha256", this.webhookSecret)
          .update(payload)
          .digest("base64");

        if (crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature))) {
          return true;
        }
      } catch {
        // Continue to next signature
      }
    }

    return false;
  }
}

/**
 * Factory: create the appropriate email provider
 */
export function createEmailProvider(
  provider: string = "resend",
  apiKey?: string
): EmailProvider {
  const key = apiKey || process.env.RESEND_API_KEY || "";

  switch (provider) {
    case "resend":
    default:
      return new ResendProvider(key);
  }
}

/**
 * Check if email sending is configured
 */
export function isEmailConfigured(): { configured: boolean; error?: string } {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return { configured: false, error: "Email provider not configured" };
  }
  if (!apiKey.startsWith("re_")) {
    return { configured: false, error: "Invalid RESEND_API_KEY format" };
  }
  return { configured: true };
}
