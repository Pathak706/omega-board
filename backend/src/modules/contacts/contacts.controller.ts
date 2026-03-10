import { Response } from 'express';
import { AuthenticatedRequest } from '../../types/api.types.js';
import * as contactService from './contacts.service.js';
import { sendSuccess, sendCreated, sendNoContent, sendPaginated } from '../../utils/response.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

// List contacts for a workspace (paginated, with filters)
export const listContacts = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;

    const result = await contactService.listContacts(workspaceId!, {
      search: req.query.search as string | undefined,
      type: req.query.type as string | undefined,
      status: req.query.status as string | undefined,
      companyId: req.query.companyId as string | undefined,
      ownerId: req.query.ownerId as string | undefined,
      tags: req.query.tags ? (req.query.tags as string).split(',') : undefined,
      page: req.query.page as string | undefined,
      limit: req.query.limit as string | undefined,
    });

    return sendPaginated(res, result.contacts, result.pagination);
  }
);

// List referral contacts for a workspace
export const listReferrals = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;

    const referrals = await contactService.listReferrals(workspaceId!);
    return sendSuccess(res, referrals);
  }
);

// Get a single contact by ID
export const getContactById = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;

    const contact = await contactService.getContactById(id!);

    return sendSuccess(res, { contact });
  }
);

// Create a new contact
export const createContact = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const userId = req.user!.userId;

    const contact = await contactService.createContact(workspaceId!, userId, req.body);

    return sendCreated(res, { contact });
  }
);

// Update a contact
export const updateContact = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;

    const contact = await contactService.updateContact(id!, req.body);

    return sendSuccess(res, { contact });
  }
);

// Soft delete a contact
export const deleteContact = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;

    await contactService.deleteContact(id!);

    return sendNoContent(res);
  }
);
