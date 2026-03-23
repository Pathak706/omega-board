import { Router } from 'express';
import { z } from 'zod';
import * as controller from './products.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { requireWorkspaceRole } from '../../middleware/checkRole.js';
import { AppError } from '../../utils/AppError.js';
import type { Request, Response, NextFunction } from 'express';

const router = Router();

router.use(authenticate);

function validateBody(schema: z.ZodSchema) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const message = result.error.errors.map((e) => e.message).join(', ');
      throw new AppError(message, 400);
    }
    req.body = result.data;
    next();
  };
}

const ProductCategoryEnum = z.enum(['MUTUAL_FUND', 'INSURANCE', 'LOAN']);
const ProductSubCategoryEnum = z.enum(['LUMP_SUM', 'STP', 'SWP', 'TERM', 'HEALTH', 'PROJECT']);

const createProductSchema = z.object({
  name: z.string().min(1, 'Name is required').max(200),
  category: ProductCategoryEnum,
  subCategory: ProductSubCategoryEnum.optional(),
  description: z.string().max(5000).optional(),
  provider: z.string().max(200).optional(),
  isActive: z.boolean().optional(),
  commissionRate: z.number().min(0).max(100).optional(),
  commissionStructure: z.record(z.unknown()).optional(),
  tags: z.array(z.string().max(50)).optional(),
  customFields: z.record(z.unknown()).optional(),
});

const updateProductSchema = createProductSchema.partial();

// Workspace-scoped routes
router.get('/workspace/:workspaceId', requireWorkspaceRole('VIEWER'), controller.listProducts);
router.post('/workspace/:workspaceId', requireWorkspaceRole('EDITOR'), validateBody(createProductSchema), controller.createProduct);

// Product-scoped routes
router.get('/:id', controller.getProductById);
router.patch('/:id', validateBody(updateProductSchema), controller.updateProduct);
router.delete('/:id', controller.deleteProduct);

export default router;
