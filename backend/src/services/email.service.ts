// ============================================================================
// EMAIL SERVICE
// ============================================================================
// Handles sending emails for invitations, notifications, etc.
// Uses Microsoft Graph API for sending emails via Azure AD

import { ConfidentialClientApplication } from '@azure/msal-node';

const APP_NAME = 'OmegaBoard';
const APP_URL = process.env.FRONTEND_URL || 'https://monday-backend-569d8e0eeb39.herokuapp.com';

// Microsoft Graph API configuration
const GRAPH_API_BASE = 'https://graph.microsoft.com/v1.0';

// Azure AD credentials (reuse from azure-ad.routes.ts)
const AZURE_CLIENT_ID = process.env.AZURE_AD_CLIENT_ID || '';
const AZURE_CLIENT_SECRET = process.env.AZURE_AD_CLIENT_SECRET || '';
const AZURE_TENANT_ID = process.env.AZURE_AD_TENANT_ID || '';
const EMAIL_FROM = process.env.EMAIL_FROM || 'Mayur.Beldar@techconsulting.net';

// MSAL configuration for app-only authentication
let msalClient: ConfidentialClientApplication | null = null;

const getMsalClient = () => {
  if (!AZURE_CLIENT_ID || !AZURE_CLIENT_SECRET || !AZURE_TENANT_ID) {
    console.warn('[Email] Azure AD credentials not configured. Emails will be logged to console.');
    return null;
  }

  if (!msalClient) {
    msalClient = new ConfidentialClientApplication({
      auth: {
        clientId: AZURE_CLIENT_ID,
        clientSecret: AZURE_CLIENT_SECRET,
        authority: `https://login.microsoftonline.com/${AZURE_TENANT_ID}`,
      },
    });
  }
  return msalClient;
};

// Get access token for Microsoft Graph API
const getGraphAccessToken = async (): Promise<string | null> => {
  const client = getMsalClient();
  if (!client) return null;

  try {
    const result = await client.acquireTokenByClientCredential({
      scopes: ['https://graph.microsoft.com/.default'],
    });
    return result?.accessToken || null;
  } catch (error) {
    console.error('[Email] Failed to get Graph API token:', error);
    return null;
  }
};

// Send email using Microsoft Graph API
const sendEmailViaGraph = async (
  to: string,
  subject: string,
  htmlContent: string,
  textContent: string
): Promise<boolean> => {
  const accessToken = await getGraphAccessToken();
  
  if (!accessToken) {
    console.log('[Email] No access token available. Email logged to console.');
    console.log('  To:', to);
    console.log('  Subject:', subject);
    return false;
  }

  const emailMessage = {
    message: {
      subject,
      body: {
        contentType: 'HTML',
        content: htmlContent,
      },
      toRecipients: [
        {
          emailAddress: {
            address: to,
          },
        },
      ],
    },
    saveToSentItems: false,
  };

  try {
    // Use /users/{email}/sendMail for application permissions
    const response = await fetch(`${GRAPH_API_BASE}/users/${EMAIL_FROM}/sendMail`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(emailMessage),
    });

    if (response.ok || response.status === 202) {
      console.log(`[Email] Sent successfully to ${to} via Microsoft Graph`);
      return true;
    }

    const errorText = await response.text();
    console.error(`[Email] Graph API error: ${response.status} - ${errorText}`);
    return false;
  } catch (error) {
    console.error('[Email] Failed to send via Graph API:', error);
    return false;
  }
};

interface InviteEmailParams {
  to: string;
  inviterName: string;
  workspaceName?: string;
  role: string;
  inviteLink: string;
  expiresAt: Date;
}

export async function sendInviteEmail(params: InviteEmailParams): Promise<boolean> {
  const { to, inviterName, workspaceName, role, inviteLink, expiresAt } = params;

  const subject = workspaceName 
    ? `${inviterName} invited you to join ${workspaceName} on ${APP_NAME}`
    : `${inviterName} invited you to join ${APP_NAME}`;

  const expiresDate = new Date(expiresAt).toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const htmlContent = generateInviteEmailHTML({
    inviterName,
    workspaceName,
    role,
    inviteLink,
    expiresDate,
  });

  const textContent = generateInviteEmailText({
    inviterName,
    workspaceName,
    role,
    inviteLink,
    expiresDate,
  });

  // Send email via Microsoft Graph API
  return await sendEmailViaGraph(to, subject, htmlContent, textContent);
}

interface EmailTemplateParams {
  inviterName: string;
  workspaceName?: string;
  role: string;
  inviteLink: string;
  expiresDate: string;
}

function generateInviteEmailHTML(params: EmailTemplateParams): string {
  const { inviterName, workspaceName, role, inviteLink, expiresDate } = params;

  const destination = workspaceName 
    ? `the <strong>${workspaceName}</strong> workspace`
    : APP_NAME;

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>You're Invited to ${APP_NAME}</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f4f4f5;">
  <table role="presentation" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td align="center" style="padding: 40px 20px;">
        <table role="presentation" style="width: 100%; max-width: 600px; border-collapse: collapse; background-color: #ffffff; border-radius: 12px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);">
          
          <!-- Header -->
          <tr>
            <td style="padding: 40px 40px 20px; text-align: center; background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%); border-radius: 12px 12px 0 0;">
              <table role="presentation" style="width: 100%;">
                <tr>
                  <td align="center">
                    <div style="width: 60px; height: 60px; background-color: rgba(255,255,255,0.2); border-radius: 12px; display: inline-flex; align-items: center; justify-content: center;">
                      <span style="font-size: 28px; color: #ffffff; font-weight: bold;">Ω</span>
                    </div>
                    <h1 style="margin: 16px 0 0; font-size: 24px; font-weight: 700; color: #ffffff;">${APP_NAME}</h1>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Content -->
          <tr>
            <td style="padding: 40px;">
              <h2 style="margin: 0 0 16px; font-size: 22px; font-weight: 600; color: #18181b;">
                You've Been Invited! 🎉
              </h2>
              
              <p style="margin: 0 0 24px; font-size: 16px; line-height: 1.6; color: #52525b;">
                <strong>${inviterName}</strong> has invited you to join ${destination} as a <strong style="color: #6366f1;">${role}</strong>.
              </p>

              <p style="margin: 0 0 32px; font-size: 16px; line-height: 1.6; color: #52525b;">
                ${APP_NAME} is a powerful project management platform that helps teams collaborate, track progress, and deliver projects on time.
              </p>

              <!-- CTA Button -->
              <table role="presentation" style="width: 100%;">
                <tr>
                  <td align="center">
                    <a href="${inviteLink}" style="display: inline-block; padding: 16px 48px; font-size: 16px; font-weight: 600; color: #ffffff; background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%); text-decoration: none; border-radius: 8px; box-shadow: 0 4px 14px rgba(99, 102, 241, 0.4);">
                      Accept Invitation
                    </a>
                  </td>
                </tr>
              </table>

              <!-- Expiry Notice -->
              <p style="margin: 32px 0 0; font-size: 14px; color: #a1a1aa; text-align: center;">
                This invitation expires on <strong>${expiresDate}</strong>
              </p>
            </td>
          </tr>

          <!-- Features Section -->
          <tr>
            <td style="padding: 0 40px 40px;">
              <table role="presentation" style="width: 100%; border-collapse: collapse; background-color: #f4f4f5; border-radius: 8px;">
                <tr>
                  <td style="padding: 24px;">
                    <p style="margin: 0 0 16px; font-size: 14px; font-weight: 600; color: #18181b;">What you'll get access to:</p>
                    <table role="presentation" style="width: 100%;">
                      <tr>
                        <td style="padding: 8px 0; font-size: 14px; color: #52525b;">
                          ✓ &nbsp; Collaborative project boards
                        </td>
                      </tr>
                      <tr>
                        <td style="padding: 8px 0; font-size: 14px; color: #52525b;">
                          ✓ &nbsp; Task tracking and assignments
                        </td>
                      </tr>
                      <tr>
                        <td style="padding: 8px 0; font-size: 14px; color: #52525b;">
                          ✓ &nbsp; Real-time updates and notifications
                        </td>
                      </tr>
                      <tr>
                        <td style="padding: 8px 0; font-size: 14px; color: #52525b;">
                          ✓ &nbsp; Team collaboration tools
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 24px 40px; background-color: #f4f4f5; border-radius: 0 0 12px 12px; text-align: center;">
              <p style="margin: 0 0 8px; font-size: 12px; color: #a1a1aa;">
                If you didn't expect this invitation, you can safely ignore this email.
              </p>
              <p style="margin: 0; font-size: 12px; color: #a1a1aa;">
                © ${new Date().getFullYear()} ${APP_NAME}. All rights reserved.
              </p>
            </td>
          </tr>

        </table>

        <!-- Link fallback -->
        <table role="presentation" style="width: 100%; max-width: 600px; margin-top: 16px;">
          <tr>
            <td style="text-align: center;">
              <p style="margin: 0; font-size: 12px; color: #a1a1aa;">
                Button not working? Copy and paste this link:<br>
                <a href="${inviteLink}" style="color: #6366f1; word-break: break-all;">${inviteLink}</a>
              </p>
            </td>
          </tr>
        </table>

      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

function generateInviteEmailText(params: EmailTemplateParams): string {
  const { inviterName, workspaceName, role, inviteLink, expiresDate } = params;

  const destination = workspaceName || APP_NAME;

  return `
You've Been Invited to ${APP_NAME}!

${inviterName} has invited you to join ${destination} as a ${role}.

${APP_NAME} is a powerful project management platform that helps teams collaborate, track progress, and deliver projects on time.

Accept your invitation by clicking the link below:
${inviteLink}

This invitation expires on ${expiresDate}.

What you'll get access to:
- Collaborative project boards
- Task tracking and assignments
- Real-time updates and notifications
- Team collaboration tools

If you didn't expect this invitation, you can safely ignore this email.

© ${new Date().getFullYear()} ${APP_NAME}. All rights reserved.
  `.trim();
}

export default {
  sendInviteEmail,
};
