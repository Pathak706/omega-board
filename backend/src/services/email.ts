/**
 * Email service — sends transactional emails via Resend.
 * Falls back to console.log when RESEND_API_KEY is not configured.
 */

import { Resend } from 'resend';
import { config } from '../config/index.js';

let resend: Resend | null = null;

function getClient(): Resend | null {
  if (!config.email.enabled) return null;
  if (!resend) {
    resend = new Resend(config.email.resendApiKey);
  }
  return resend;
}

// ============================================================================
// SEND EMAIL
// ============================================================================

export interface SendEmailOptions {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
}

export async function sendEmail(options: SendEmailOptions): Promise<{ id?: string; error?: string }> {
  const client = getClient();

  if (!client) {
    console.log(`[Email] (dry run) To: ${options.to} | Subject: ${options.subject}`);
    return { id: 'dry-run' };
  }

  try {
    const result = await client.emails.send({
      from: config.email.from,
      to: Array.isArray(options.to) ? options.to : [options.to],
      subject: options.subject,
      html: options.html,
      text: options.text,
      replyTo: options.replyTo,
    });

    if (result.error) {
      console.error('[Email] Send failed:', result.error);
      return { error: result.error.message };
    }

    return { id: result.data?.id };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    console.error('[Email] Send error:', msg);
    return { error: msg };
  }
}

// ============================================================================
// TEMPLATES
// ============================================================================

export function notificationEmail(params: {
  recipientName: string;
  title: string;
  body: string;
  boardName?: string;
  itemName?: string;
  actionUrl?: string;
}): { subject: string; html: string } {
  const { recipientName, title, body, boardName, itemName, actionUrl } = params;

  return {
    subject: title,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: #6366f1; padding: 20px 24px; border-radius: 8px 8px 0 0;">
          <h2 style="color: white; margin: 0; font-size: 18px;">Omega Board</h2>
        </div>
        <div style="background: #ffffff; border: 1px solid #e5e7eb; border-top: none; padding: 24px; border-radius: 0 0 8px 8px;">
          <p style="color: #374151; margin: 0 0 8px;">Hi ${recipientName},</p>
          <p style="color: #111827; font-size: 16px; font-weight: 600; margin: 12px 0 8px;">${title}</p>
          <p style="color: #6b7280; margin: 0 0 16px;">${body}</p>
          ${boardName ? `<p style="color: #9ca3af; font-size: 13px; margin: 0 0 4px;">Board: ${boardName}</p>` : ''}
          ${itemName ? `<p style="color: #9ca3af; font-size: 13px; margin: 0 0 16px;">Item: ${itemName}</p>` : ''}
          ${actionUrl ? `<a href="${actionUrl}" style="display: inline-block; background: #6366f1; color: white; padding: 10px 20px; border-radius: 6px; text-decoration: none; font-size: 14px; font-weight: 500;">View in Omega Board</a>` : ''}
        </div>
        <p style="color: #9ca3af; font-size: 12px; text-align: center; margin-top: 16px;">
          You're receiving this because of your notification settings in Omega Board.
        </p>
      </div>
    `,
  };
}

export function itemCreatedFromEmailTemplate(params: {
  senderName: string;
  senderEmail: string;
  subject: string;
  boardName: string;
  itemUrl?: string;
}): { subject: string; html: string } {
  return {
    subject: `New item from email: ${params.subject}`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <p>A new item was created from an email by <strong>${params.senderName}</strong> (${params.senderEmail}):</p>
        <p style="font-size: 16px; font-weight: 600;">${params.subject}</p>
        <p>Board: ${params.boardName}</p>
        ${params.itemUrl ? `<a href="${params.itemUrl}">View item</a>` : ''}
      </div>
    `,
  };
}
