/**
 * Azure AD Authentication Routes
 * Enables SSO login with Microsoft/Azure AD and user sync
 */

import { Router, Request, Response } from 'express';
import { ConfidentialClientApplication, CryptoProvider } from '@azure/msal-node';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { config } from '../../config/index.js';
import { prisma } from '../../config/database.js';
import { sendSuccess, sendBadRequest } from '../../utils/response.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

const router = Router();

// Microsoft Graph API base URL
const GRAPH_API_BASE = 'https://graph.microsoft.com/v1.0';

// Scopes for Microsoft Graph API
const SCOPES = ['User.Read', 'User.ReadBasic.All'];

// Create MSAL client lazily
let msalClient: ConfidentialClientApplication | null = null;

const cryptoProvider = new CryptoProvider();

// Encrypt/decrypt PKCE verifier for stateless storage in state parameter
// This works across multiple dynos and survives restarts
const ENCRYPTION_ALGORITHM = 'aes-256-gcm';

function encryptVerifier(verifier: string): string {
  const key = crypto.scryptSync(config.jwt.accessSecret, 'pkce-salt', 32);
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ENCRYPTION_ALGORITHM, key, iv);
  let encrypted = cipher.update(verifier, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag();
  // Format: iv:authTag:encrypted
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
}

function decryptVerifier(encryptedData: string): string | null {
  try {
    const [ivHex, authTagHex, encrypted] = encryptedData.split(':');
    if (!ivHex || !authTagHex || !encrypted) return null;
    const key = crypto.scryptSync(config.jwt.accessSecret, 'pkce-salt', 32);
    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(authTagHex, 'hex');
    const decipher = crypto.createDecipheriv(ENCRYPTION_ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch {
    return null;
  }
}

function getMsalClient(): ConfidentialClientApplication | null {
  if (!config.azureAd.enabled) return null;
  if (!msalClient) {
    msalClient = new ConfidentialClientApplication({
      auth: {
        clientId: config.azureAd.clientId || '',
        authority: `https://login.microsoftonline.com/${config.azureAd.tenantId}`,
        clientSecret: config.azureAd.clientSecret || '',
      },
    });
  }
  return msalClient;
}

/**
 * Check if Azure AD is enabled
 * GET /api/v1/auth/azure/status
 */
router.get('/status', (_req: Request, res: Response) => {
  return sendSuccess(res, {
    enabled: config.azureAd.enabled,
    configured: !!(config.azureAd.tenantId && config.azureAd.clientId),
  });
});

/**
 * Get Azure AD login URL
 * GET /api/v1/auth/azure/login
 */
router.get('/login', asyncHandler(async (req: Request, res: Response) => {
  const client = getMsalClient();
  if (!client) {
    return sendBadRequest(res, 'Azure AD is not configured');
  }

  const redirectPath = (req.query.redirect as string) || '/';
  
  // Generate PKCE codes
  const { verifier, challenge } = await cryptoProvider.generatePkceCodes();
  
  // Encrypt verifier into state (stateless - works across dynos/restarts)
  const encryptedVerifier = encryptVerifier(verifier);
  const state = `${encryptedVerifier}|${redirectPath}`;

  const authUrl = await client.getAuthCodeUrl({
    scopes: SCOPES,
    redirectUri: config.azureAd.redirectUri,
    state,
    codeChallenge: challenge,
    codeChallengeMethod: 'S256',
  });

  return sendSuccess(res, { authUrl });
}));

/**
 * Azure AD callback - exchange code for tokens and create/update user
 * GET /api/v1/auth/azure/callback
 */
router.get('/callback', asyncHandler(async (req: Request, res: Response) => {
  const client = getMsalClient();
  if (!client) {
    return sendBadRequest(res, 'Azure AD is not configured');
  }

  const { code, state, error, error_description } = req.query;

  if (error) {
    const redirectUrl = `${config.corsOrigin}/login?error=${encodeURIComponent(String(error_description || error))}`;
    return res.redirect(redirectUrl);
  }

  if (!code || !state) {
    return sendBadRequest(res, 'No authorization code or state provided');
  }

  // Parse state to get encrypted verifier and redirect path
  const stateStr = String(state);
  // State format: iv:authTag:encrypted|redirectPath
  // Split on last | to handle redirect paths that might contain |
  const lastPipeIndex = stateStr.lastIndexOf('|');
  const encryptedVerifier = lastPipeIndex > 0 ? stateStr.substring(0, lastPipeIndex) : stateStr;
  const redirectPath = lastPipeIndex > 0 ? stateStr.substring(lastPipeIndex + 1) : '/';
  
  // Decrypt PKCE verifier from state
  const codeVerifier = decryptVerifier(encryptedVerifier);
  if (!codeVerifier) {
    console.error('[Azure AD] Failed to decrypt PKCE verifier from state');
    const redirectUrl = `${config.corsOrigin}/login?error=${encodeURIComponent('Authentication state invalid. Please try again.')}`;
    return res.redirect(redirectUrl);
  }

  try {
    // Exchange code for tokens with PKCE verifier
    const tokenResponse = await client.acquireTokenByCode({
      code: String(code),
      scopes: SCOPES,
      redirectUri: config.azureAd.redirectUri,
      codeVerifier,
    });

    if (!tokenResponse) {
      throw new Error('Failed to acquire token');
    }

    // Get user info from Microsoft Graph
    const graphResponse = await fetch(`${GRAPH_API_BASE}/me`, {
      headers: { Authorization: `Bearer ${tokenResponse.accessToken}` },
    });

    if (!graphResponse.ok) {
      throw new Error('Failed to fetch user profile');
    }

    const graphUser = (await graphResponse.json()) as {
      id: string;
      mail?: string;
      userPrincipalName: string;
      givenName?: string;
      surname?: string;
    };

    const email = (graphUser.mail || graphUser.userPrincipalName || '').toLowerCase();

    // Try to fetch user photo
    let avatarUrl: string | null = null;
    try {
      const photoResponse = await fetch(`${GRAPH_API_BASE}/me/photo/$value`, {
        headers: { Authorization: `Bearer ${tokenResponse.accessToken}` },
      });
      if (photoResponse.ok) {
        const blob = await photoResponse.blob();
        const buffer = await blob.arrayBuffer();
        const base64 = Buffer.from(buffer).toString('base64');
        avatarUrl = `data:image/jpeg;base64,${base64}`;
      }
    } catch {
      // Photo not available
    }

    // Import admin check function
    const { checkIsSystemAdminAsync } = await import('../admin/admin.controller.js');
    
    // Find or create user - using raw query to avoid TypeScript issues with new field
    let user = await prisma.user.findFirst({
      where: { email, deletedAt: null },
    });

    if (user) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          firstName: graphUser.givenName || user.firstName,
          lastName: graphUser.surname || user.lastName,
          avatarUrl: avatarUrl || user.avatarUrl,
        },
      });
      // Update azureAdId separately using raw query
      await prisma.$executeRaw`UPDATE users SET azure_ad_id = ${graphUser.id} WHERE id = ${user.id}`;
    } else {
      user = await prisma.user.create({
        data: {
          email,
          firstName: graphUser.givenName || 'User',
          lastName: graphUser.surname || '',
          avatarUrl,
          passwordHash: '',
        },
      });
      await prisma.$executeRaw`UPDATE users SET azure_ad_id = ${graphUser.id} WHERE id = ${user.id}`;
    }

    // Update any pending invites to LOGGED_IN status
    await prisma.invite.updateMany({
      where: {
        email: user.email.toLowerCase(),
        status: 'PENDING',
      },
      data: {
        status: 'LOGGED_IN' as any,
      },
    });

    // Check if user is admin
    const isAdmin = await checkIsSystemAdminAsync(user.email);
    console.log('\n[Azure AD Callback] User login:');
    console.log('  Email:', user.email);
    console.log('  User ID:', user.id);
    console.log('  isAdmin:', isAdmin);
    
    // Generate JWT tokens with isAdmin flag - use config values for expiration
    const accessToken = jwt.sign(
      { userId: user.id, email: user.email, isAdmin },
      config.jwt.accessSecret,
      { expiresIn: config.jwt.accessExpiresIn as jwt.SignOptions['expiresIn'] }
    );

    const refreshToken = jwt.sign(
      { userId: user.id, email: user.email, isAdmin },
      config.jwt.refreshSecret,
      { expiresIn: config.jwt.refreshExpiresIn as jwt.SignOptions['expiresIn'] }
    );
    console.log('  JWT Tokens generated with isAdmin:', isAdmin, '\n');

    // Store refresh token
    await prisma.refreshToken.create({
      data: {
        token: refreshToken,
        userId: user.id,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    // Redirect to frontend with tokens
    const redirectUrl = `${config.corsOrigin}/auth/callback?accessToken=${accessToken}&refreshToken=${refreshToken}&redirect=${encodeURIComponent(redirectPath)}`;
    
    return res.redirect(redirectUrl);
  } catch (err) {
    console.error('Azure AD callback error:', err);
    const redirectUrl = `${config.corsOrigin}/login?error=${encodeURIComponent('Authentication failed')}`;
    return res.redirect(redirectUrl);
  }
}));

/**
 * Sync users from Azure AD (admin only)
 * POST /api/v1/auth/azure/sync-users
 * Requires User.Read.All application permission with admin consent
 */
router.post('/sync-users', asyncHandler(async (_req: Request, res: Response) => {
  if (!config.azureAd.enabled) {
    return sendBadRequest(res, 'Azure AD is not configured');
  }

  const client = getMsalClient();
  if (!client) {
    return sendBadRequest(res, 'Azure AD client not available');
  }

  try {
    // Get access token using client credentials flow
    const tokenResponse = await client.acquireTokenByClientCredential({
      scopes: ['https://graph.microsoft.com/.default'],
    });

    if (!tokenResponse?.accessToken) {
      return sendBadRequest(res, 'Failed to acquire token. Ensure User.Read.All permission is granted with admin consent.');
    }

    // Fetch all users from Azure AD with pagination
    let allAzureUsers: Array<{
      id: string;
      mail?: string;
      userPrincipalName: string;
      givenName?: string;
      surname?: string;
      displayName?: string;
    }> = [];
    
    let nextLink: string | null = `${GRAPH_API_BASE}/users?$select=id,mail,userPrincipalName,givenName,surname,displayName&$top=999`;
    
    while (nextLink) {
      const graphResponse = await fetch(nextLink, {
        headers: { Authorization: `Bearer ${tokenResponse.accessToken}` },
      });

      if (!graphResponse.ok) {
        const errorText = await graphResponse.text();
        console.error('Graph API error:', errorText);
        return sendBadRequest(res, 'Failed to fetch users from Azure AD. Check API permissions.');
      }

      const graphData = await graphResponse.json() as {
        value: Array<{
          id: string;
          mail?: string;
          userPrincipalName: string;
          givenName?: string;
          surname?: string;
          displayName?: string;
        }>;
        '@odata.nextLink'?: string;
      };
      
      allAzureUsers = allAzureUsers.concat(graphData.value);
      nextLink = graphData['@odata.nextLink'] || null;
      
      console.log(`[Azure AD Sync] Fetched ${allAzureUsers.length} users so far...`);
    }
    
    console.log(`[Azure AD Sync] Total users fetched from Azure AD: ${allAzureUsers.length}`);

    const results = { created: 0, updated: 0, skipped: 0, errors: [] as string[] };

    for (const azureUser of allAzureUsers) {
      const email = (azureUser.mail || azureUser.userPrincipalName || '').toLowerCase();
      if (!email || email.includes('#EXT#')) {
        results.skipped++;
        continue;
      }

      try {
        // Check if user exists by email or azureAdId
        let existingUser = await prisma.user.findFirst({
          where: {
            OR: [
              { email },
              { azureAdId: azureUser.id },
            ],
            deletedAt: null,
          },
        });

        if (existingUser) {
          // Update existing user
          await prisma.user.update({
            where: { id: existingUser.id },
            data: {
              firstName: azureUser.givenName || existingUser.firstName,
              lastName: azureUser.surname || existingUser.lastName,
              azureAdId: azureUser.id,
            },
          });
          results.updated++;
        } else {
          // Create new user
          await prisma.user.create({
            data: {
              email,
              firstName: azureUser.givenName || azureUser.displayName?.split(' ')[0] || 'User',
              lastName: azureUser.surname || azureUser.displayName?.split(' ').slice(1).join(' ') || '',
              azureAdId: azureUser.id,
              passwordHash: '', // No password for Azure AD users
            },
          });
          results.created++;
        }
      } catch (err) {
        results.errors.push(`Failed to sync ${email}: ${(err as Error).message}`);
      }
    }

    return sendSuccess(res, {
      message: 'User sync completed',
      ...results,
      total: allAzureUsers.length,
    });
  } catch (err) {
    console.error('Azure AD sync error:', err);
    return sendBadRequest(res, `Sync failed: ${(err as Error).message}`);
  }
}));

/**
 * Get unmapped users (local users without Azure AD link)
 * GET /api/v1/auth/azure/users/unmapped
 */
router.get('/users/unmapped', asyncHandler(async (_req: Request, res: Response) => {
  const unmappedUsers = await prisma.user.findMany({
    where: {
      azureAdId: null,
      deletedAt: null,
    },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      avatarUrl: true,
      createdAt: true,
    },
    orderBy: { firstName: 'asc' },
  });

  return sendSuccess(res, unmappedUsers);
}));

/**
 * Manually map a local user to Azure AD
 * POST /api/v1/auth/azure/users/map
 * Body: { userId: string, azureAdId: string }
 */
router.post('/users/map', asyncHandler(async (req: Request, res: Response) => {
  const { userId, azureAdId } = req.body;

  if (!userId || !azureAdId) {
    return sendBadRequest(res, 'userId and azureAdId are required');
  }

  // Check if Azure AD ID is already mapped
  const existingMapping = await prisma.user.findFirst({
    where: { azureAdId, deletedAt: null },
  });

  if (existingMapping && existingMapping.id !== userId) {
    return sendBadRequest(res, `Azure AD ID is already mapped to user: ${existingMapping.email}`);
  }

  // Update user with Azure AD ID
  const updatedUser = await prisma.user.update({
    where: { id: userId },
    data: { azureAdId },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      azureAdId: true,
    },
  });

  return sendSuccess(res, updatedUser);
}));

/**
 * Search Azure AD users (for mapping UI)
 * GET /api/v1/auth/azure/users/azure-search?q=query
 */
router.get('/users/azure-search', asyncHandler(async (req: Request, res: Response) => {
  if (!config.azureAd.enabled) {
    return sendBadRequest(res, 'Azure AD is not configured');
  }

  const query = String(req.query.q || '');
  if (query.length < 2) {
    return sendSuccess(res, []);
  }

  const client = getMsalClient();
  if (!client) {
    return sendBadRequest(res, 'Azure AD client not available');
  }

  try {
    const tokenResponse = await client.acquireTokenByClientCredential({
      scopes: ['https://graph.microsoft.com/.default'],
    });

    if (!tokenResponse?.accessToken) {
      return sendBadRequest(res, 'Failed to acquire token');
    }

    // Search users in Azure AD
    const searchUrl = `${GRAPH_API_BASE}/users?$filter=startswith(displayName,'${encodeURIComponent(query)}') or startswith(mail,'${encodeURIComponent(query)}') or startswith(userPrincipalName,'${encodeURIComponent(query)}')&$select=id,mail,userPrincipalName,givenName,surname,displayName&$top=20`;
    
    const graphResponse = await fetch(searchUrl, {
      headers: { Authorization: `Bearer ${tokenResponse.accessToken}` },
    });

    if (!graphResponse.ok) {
      return sendBadRequest(res, 'Failed to search Azure AD users');
    }

    const graphData = await graphResponse.json() as {
      value: Array<{
        id: string;
        mail?: string;
        userPrincipalName: string;
        givenName?: string;
        surname?: string;
        displayName?: string;
      }>;
    };

    // Filter out external users and format response
    const users = graphData.value
      .filter(u => !u.userPrincipalName.includes('#EXT#'))
      .map(u => ({
        azureAdId: u.id,
        email: u.mail || u.userPrincipalName,
        firstName: u.givenName || u.displayName?.split(' ')[0] || '',
        lastName: u.surname || '',
        displayName: u.displayName || '',
      }));

    return sendSuccess(res, users);
  } catch (err) {
    console.error('Azure AD search error:', err);
    return sendBadRequest(res, 'Search failed');
  }
}));

/**
 * Search users (for people picker)
 * GET /api/v1/auth/azure/users/search?q=query
 */
router.get('/users/search', asyncHandler(async (req: Request, res: Response) => {
  const query = String(req.query.q || '');
  const limit = Math.min(parseInt(String(req.query.limit)) || 10, 50);

  const users = await prisma.user.findMany({
    where: {
      deletedAt: null,
      OR: [
        { firstName: { contains: query, mode: 'insensitive' } },
        { lastName: { contains: query, mode: 'insensitive' } },
        { email: { contains: query, mode: 'insensitive' } },
      ],
    },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      avatarUrl: true,
    },
    take: limit,
    orderBy: { firstName: 'asc' },
  });

  return sendSuccess(res, users);
}));

export default router;
