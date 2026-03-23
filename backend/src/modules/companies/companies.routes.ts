import { Router } from 'express';
import * as controller from './companies.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { requireWorkspaceRole } from '../../middleware/checkRole.js';
import { z } from 'zod';

const router = Router();

router.use(authenticate);

const companyTypeEnum = z.enum([
  'PORTFOLIO_COMPANY',
  'LP',
  'CO_INVESTOR',
  'FUND_ENTITY',
  'SERVICE_PROVIDER',
  'OTHER',
]);

const companyStageEnum = z.enum([
  'PRE_SEED',
  'SEED',
  'SERIES_A',
  'SERIES_B',
  'SERIES_C',
  'GROWTH',
  'PRE_IPO',
  'PUBLIC',
  'ACQUIRED',
  'DEFUNCT',
]);

const idParamSchema = z.object({
  id: z.string().cuid(),
});

const listQuerySchema = z.object({
  page: z.string().optional(),
  limit: z.string().optional(),
  search: z.string().optional(),
  type: companyTypeEnum.optional(),
  stage: companyStageEnum.optional(),
});

const createCompanySchema = z.object({
  name: z.string().min(1).max(255),
  type: companyTypeEnum.optional(),
  stage: companyStageEnum.optional(),
  industry: z.string().max(255).optional(),
  website: z.string().url().optional(),
  description: z.string().max(5000).optional(),
  logoUrl: z.string().url().optional(),
  foundedYear: z.number().int().min(1800).max(2100).optional(),
  headquarters: z.string().max(255).optional(),
  employeeCount: z.number().int().min(0).optional(),
  totalFunding: z.number().min(0).optional(),
  lastRoundSize: z.number().min(0).optional(),
  lastRoundDate: z.string().datetime().optional(),
  valuation: z.number().min(0).optional(),
  ownershipPct: z.number().min(0).max(100).optional(),
  commitmentAmount: z.number().min(0).optional(),
  calledAmount: z.number().min(0).optional(),
  tags: z.array(z.string()).optional(),
  customFields: z.record(z.unknown()).optional(),
  ownerId: z.string().cuid().optional(),
});

const updateCompanySchema = createCompanySchema.partial().extend({
  ownerId: z.string().cuid().nullable().optional(),
});

// GET /api/v1/companies/workspace/:workspaceId - List companies
router.get(
  '/workspace/:workspaceId',
  requireWorkspaceRole('VIEWER'),
  validateQuery(listQuerySchema),
  controller.listCompanies
);

// POST /api/v1/companies/workspace/:workspaceId - Create company
router.post(
  '/workspace/:workspaceId',
  requireWorkspaceRole('EDITOR'),
  validateBody(createCompanySchema),
  controller.createCompany
);

// GET /api/v1/companies/:id - Get company by id
router.get(
  '/:id',
  validateParams(idParamSchema),
  controller.getCompanyById
);

// PATCH /api/v1/companies/:id - Update company
router.patch(
  '/:id',
  validateParams(idParamSchema),
  validateBody(updateCompanySchema),
  controller.updateCompany
);

// DELETE /api/v1/companies/:id - Soft delete company
router.delete(
  '/:id',
  validateParams(idParamSchema),
  controller.deleteCompany
);

export default router;
