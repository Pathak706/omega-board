import { Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { authenticate } from '../../middleware/authenticate.js';
import * as usersController from './users.controller.js';

const router = Router();

router.use(authenticate);

router.get('/search', asyncHandler(usersController.searchUsers));
router.get('/', asyncHandler(usersController.getUsers));
router.get('/:id', asyncHandler(usersController.getUserById));
router.patch('/me', asyncHandler(usersController.updateCurrentUser));

export { router as usersRouter };
