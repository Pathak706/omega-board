import { Router } from 'express';
import { z } from 'zod';
import * as controller from './contacts.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { validateBody, validateParams } from '../../middleware/validate.js';
import { requireWorkspaceRole } from '../../middleware/checkRole.js';

const router = Router();

// All routes require authentication
router.use(authenticate);

// ============================================================================
// VALIDATION SCHEMAS
// ============================================================================

const idParamSchema = z.object({
  id: z.string().cuid(),
});

const createContactSchema = z.object({
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  email: z.string().email().optional(),
  phone: z.string().max(50).optional(),
  title: z.string().max(200).optional(),
  type: z.enum(['INVESTOR', 'FOUNDER', 'PARTNER', 'ADVISOR', 'LP_CONTACT', 'CLIENT', 'PROSPECT_CLIENT', 'OTHER']).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE', 'PROSPECT', 'CHURNED']).optional(),
  source: z.enum(['REFERRAL', 'WEBSITE', 'CONFERENCE', 'COLD_OUTREACH', 'INBOUND', 'NETWORK', 'WALK_IN', 'SOCIAL_MEDIA', 'OTHER']).optional(),
  leadScore: z.number().int().min(0).max(100).optional(),
  avatarUrl: z.string().url().optional(),
  linkedinUrl: z.string().url().optional(),
  notes: z.string().max(5000).optional(),
  tags: z.array(z.string().max(50)).optional(),
  customFields: z.record(z.unknown()).optional(),
  companyId: z.string().cuid().optional(),
  ownerId: z.string().cuid().optional(),
  referredById: z.string().cuid().optional(),
  portalAccess: z.boolean().optional(),
  customerPortalId: z.string().optional(),
});

const updateContactSchema = createContactSchema.partial();

// ============================================================================
// WORKSPACE-SCOPED ROUTES
// ============================================================================

// GET /api/v1/contacts/workspace/:workspaceId - List contacts in workspace
router.get('/workspace/:workspaceId', requireWorkspaceRole('VIEWER'), controller.listContacts);

// GET /api/v1/contacts/workspace/:workspaceId/referrals - List referral contacts
router.get('/workspace/:workspaceId/referrals', requireWorkspaceRole('VIEWER'), controller.listReferrals);

// POST /api/v1/contacts/workspace/:workspaceId - Create contact in workspace
router.post(
  '/workspace/:workspaceId',
  requireWorkspaceRole('EDITOR'),
  validateBody(createContactSchema),
  controller.createContact
);

// ============================================================================
// CONTACT OPERATIONS
// ============================================================================

// GET /api/v1/contacts/:id - Get contact by ID
router.get('/:id', validateParams(idParamSchema), controller.getContactById);

// PATCH /api/v1/contacts/:id - Update contact
router.patch(
  '/:id',
  validateParams(idParamSchema),
  validateBody(updateContactSchema),
  controller.updateContact
);

// DELETE /api/v1/contacts/:id - Soft delete contact
router.delete('/:id', validateParams(idParamSchema), controller.deleteContact);

export default router;
