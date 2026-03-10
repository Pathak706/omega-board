/**
 * Migration Controller
 * Handles file upload and parsing for Monday.com data migration
 */

import { Response } from 'express';
import { AuthenticatedRequest } from '../types/api.types';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess, sendCreated } from '../utils/response';
import { AppError } from '../utils/AppError';
import { prisma } from '../config/database';
import { Prisma } from '@prisma/client';
import { parseFile } from './parser';
import { MigrationJobSummary, ParsedBoard, TargetColumnType, DEFAULT_UPLOAD_CONFIG } from './types';
import { buildBoardImportPreview } from './preview-builder';
import { executeBoardImport, rollbackImport, ImportOptions } from './import-executor';
import * as fs from 'fs/promises';
import * as path from 'path';

// ============================================================================
// POST /api/migration/upload
// Upload and parse a Monday.com board export file
// ============================================================================

export const uploadAndParse = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.userId;
    const { workspaceId } = req.body;

    // Validate workspace ID
    if (!workspaceId) {
      throw new AppError('workspaceId is required', 400);
    }

    // Validate file
    const file = req.file;
    if (!file) {
      throw new AppError('No file uploaded', 400);
    }

    // Validate file type
    const ext = path.extname(file.originalname).toLowerCase();
    if (!DEFAULT_UPLOAD_CONFIG.allowedExtensions.includes(ext)) {
      throw new AppError(
        `Invalid file type. Allowed: ${DEFAULT_UPLOAD_CONFIG.allowedExtensions.join(', ')}`,
        400
      );
    }

    // Validate file size
    if (file.size > DEFAULT_UPLOAD_CONFIG.maxFileSizeBytes) {
      throw new AppError(
        `File too large. Maximum size: ${DEFAULT_UPLOAD_CONFIG.maxFileSizeBytes / 1024 / 1024}MB`,
        400
      );
    }

    // Verify user has access to workspace
    const membership = await prisma.workspaceMember.findUnique({
      where: { userId_workspaceId: { userId, workspaceId } },
    });
    if (!membership) {
      throw new AppError('Not authorized to access this workspace', 403);
    }

    // Determine file type
    const fileType = ext === '.csv' ? 'csv' : 'xlsx';

    // Create migration job
    const job = await prisma.migrationJob.create({
      data: {
        workspaceId,
        userId,
        fileName: file.originalname,
        fileType,
        fileSize: file.size,
        filePath: file.path,
        status: 'PARSING',
        startedAt: new Date(),
      },
    });

    try {
      // Parse the file
      const parsedBoard = await parseFile(file.path, file.originalname, fileType);

      // Update job with parsed data
      await prisma.migrationJob.update({
        where: { id: job.id },
        data: {
          status: 'PARSED',
          parsedData: parsedBoard as unknown as Prisma.InputJsonValue,
          boardName: parsedBoard.name,
          columnsCount: parsedBoard.stats.totalColumns,
          itemsCount: parsedBoard.stats.totalItems,
          subitemsCount: parsedBoard.stats.totalSubitems,
          completedAt: new Date(),
        },
      });

      // Build response summary
      const summary: MigrationJobSummary = {
        jobId: job.id,
        status: 'PARSED',
        fileName: file.originalname,
        fileType,
        fileSize: file.size,
        boardName: parsedBoard.name,
        columnsCount: parsedBoard.stats.totalColumns,
        itemsCount: parsedBoard.stats.totalItems,
        subitemsCount: parsedBoard.stats.totalSubitems,
        columns: parsedBoard.columns.map(c => ({
          name: c.originalName,
          typeGuess: c.typeGuess,
          confidence: c.confidence,
        })),
        groups: parsedBoard.groups,
        createdAt: job.createdAt,
      };

      return sendCreated(res, {
        message: 'File parsed successfully',
        job: summary,
        warnings: parsedBoard.warnings,
      });

    } catch (error) {
      // Update job with error
      const errorMessage = error instanceof Error ? error.message : 'Unknown parsing error';
      
      await prisma.migrationJob.update({
        where: { id: job.id },
        data: {
          status: 'FAILED',
          errorMessage,
          completedAt: new Date(),
        },
      });

      throw new AppError(`Parsing failed: ${errorMessage}`, 400);
    }
  }
);

// ============================================================================
// GET /api/migration/jobs
// List migration jobs for a workspace
// ============================================================================

export const listJobs = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.userId;
    const { workspaceId } = req.query;

    if (!workspaceId || typeof workspaceId !== 'string') {
      throw new AppError('workspaceId query parameter is required', 400);
    }

    // Verify access
    const membership = await prisma.workspaceMember.findUnique({
      where: { userId_workspaceId: { userId, workspaceId } },
    });
    if (!membership) {
      throw new AppError('Not authorized to access this workspace', 403);
    }

    const jobs = await prisma.migrationJob.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        status: true,
        fileName: true,
        fileType: true,
        fileSize: true,
        boardName: true,
        columnsCount: true,
        itemsCount: true,
        subitemsCount: true,
        errorMessage: true,
        createdAt: true,
        completedAt: true,
      },
    });

    return sendSuccess(res, { jobs });
  }
);

// ============================================================================
// GET /api/migration/jobs/:jobId
// Get details of a specific migration job
// ============================================================================

export const getJob = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.userId;
    const { jobId } = req.params;

    if (!jobId) {
      throw new AppError('jobId is required', 400);
    }

    const job = await prisma.migrationJob.findUnique({
      where: { id: jobId },
      include: {
        workspace: { select: { id: true, name: true } },
      },
    });

    if (!job) {
      throw new AppError('Job not found', 404);
    }

    // Verify access
    const membership = await prisma.workspaceMember.findUnique({
      where: { userId_workspaceId: { userId, workspaceId: job.workspaceId } },
    });
    if (!membership) {
      throw new AppError('Not authorized to access this job', 403);
    }

    return sendSuccess(res, { job });
  }
);

// ============================================================================
// GET /api/migration/jobs/:jobId/preview
// Get import preview with validation for Import Wizard UI
// ============================================================================

export const getImportPreview = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.userId;
    const { jobId } = req.params;
    const { workspaceId } = req.query;

    if (!jobId) {
      throw new AppError('jobId is required', 400);
    }

    // Use provided workspaceId or fall back to job's workspaceId
    const targetWorkspaceId = typeof workspaceId === 'string' ? workspaceId : undefined;

    const job = await prisma.migrationJob.findUnique({
      where: { id: jobId },
    });

    if (!job) {
      throw new AppError('Job not found', 404);
    }

    if (job.status !== 'PARSED') {
      throw new AppError(
        `Job is not ready for preview. Status: ${job.status}. ` +
        (job.status === 'FAILED' ? `Error: ${job.errorMessage}` : 'Please wait for parsing to complete.'),
        400
      );
    }

    // Use target workspace or job's original workspace
    const effectiveWorkspaceId = targetWorkspaceId || job.workspaceId;

    // Verify access to the workspace
    const membership = await prisma.workspaceMember.findUnique({
      where: { userId_workspaceId: { userId, workspaceId: effectiveWorkspaceId } },
    });
    if (!membership) {
      throw new AppError('Not authorized to access this workspace', 403);
    }

    // Get parsed data
    const parsedData = job.parsedData as ParsedBoard | null;
    if (!parsedData) {
      throw new AppError('No parsed data found for this job', 400);
    }

    // Build preview with validation
    const preview = await buildBoardImportPreview(
      parsedData,
      effectiveWorkspaceId,
      jobId
    );

    return sendSuccess(res, { preview });
  }
);

// ============================================================================
// DELETE /api/migration/jobs/:jobId
// Delete a migration job and its temporary file
// ============================================================================

export const deleteJob = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.userId;
    const { jobId } = req.params;

    if (!jobId) {
      throw new AppError('jobId is required', 400);
    }

    const job = await prisma.migrationJob.findUnique({
      where: { id: jobId },
    });

    if (!job) {
      throw new AppError('Job not found', 404);
    }

    // Verify access (only job creator or workspace admin)
    const membership = await prisma.workspaceMember.findUnique({
      where: { userId_workspaceId: { userId, workspaceId: job.workspaceId } },
    });
    if (!membership) {
      throw new AppError('Not authorized to delete this job', 403);
    }

    const isOwner = job.userId === userId;
    const isAdmin = membership.role === 'OWNER' || membership.role === 'ADMIN';
    if (!isOwner && !isAdmin) {
      throw new AppError('Not authorized to delete this job', 403);
    }

    // Delete temporary file if it exists
    if (job.filePath) {
      try {
        await fs.unlink(job.filePath);
      } catch {
        // File may already be deleted, ignore
      }
    }

    // Delete job
    await prisma.migrationJob.delete({
      where: { id: jobId },
    });

    return sendSuccess(res, { message: 'Job deleted successfully' });
  }
);

// ============================================================================
// POST /api/migration/jobs/:jobId/execute
// Execute import with the new batch executor
// ============================================================================

export const executeImport = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.userId;
    const { jobId } = req.params;
    const { 
      workspaceId: targetWorkspaceId,
      columnTypeOverrides,
      batchSize,
      createPlaceholderUsers,
    } = req.body;

    if (!jobId) {
      throw new AppError('jobId is required', 400);
    }

    const job = await prisma.migrationJob.findUnique({
      where: { id: jobId },
    });

    if (!job) {
      throw new AppError('Job not found', 404);
    }

    if (job.status !== 'PARSED') {
      throw new AppError(
        `Job is not ready for import. Status: ${job.status}. ` +
        (job.status === 'IMPORTING' ? 'Import already in progress.' : ''),
        400
      );
    }

    // Use target workspace or job's original workspace
    const effectiveWorkspaceId = targetWorkspaceId || job.workspaceId;

    // Verify access to workspace
    const membership = await prisma.workspaceMember.findUnique({
      where: { userId_workspaceId: { userId, workspaceId: effectiveWorkspaceId } },
    });
    if (!membership) {
      throw new AppError('Not authorized to import to this workspace', 403);
    }

    // Get parsed data
    const parsedData = job.parsedData as ParsedBoard | null;
    if (!parsedData) {
      throw new AppError('No parsed data found for this job', 400);
    }

    // Build import options
    const importOptions: ImportOptions = {
      batchSize: batchSize || 500,
      createPlaceholderUsers: createPlaceholderUsers || false,
      columnTypeOverrides: columnTypeOverrides as Record<string, TargetColumnType> || {},
    };

    // Execute import (runs synchronously for now, can be moved to background worker later)
    const result = await executeBoardImport(
      jobId,
      effectiveWorkspaceId,
      userId,
      parsedData,
      importOptions
    );

    // Return result
    const statusCode = result.success ? 200 : 207;  // 207 = Multi-Status for partial success
    return res.status(statusCode).json({
      success: result.success,
      data: {
        message: result.success 
          ? 'Import completed successfully' 
          : `Import completed with ${result.errors.length} error(s)`,
        boardId: result.boardId,
        boardName: result.boardName,
        stats: result.stats,
        errors: result.errors.slice(0, 50),  // First 50 errors
        warnings: result.warnings.slice(0, 50),  // First 50 warnings
        duration: `${result.duration}ms`,
      },
    });
  }
);

// ============================================================================
// POST /api/migration/jobs/:jobId/rollback
// Rollback a completed import by deleting the created board
// ============================================================================

export const rollbackJob = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.userId;
    const { jobId } = req.params;

    if (!jobId) {
      throw new AppError('jobId is required', 400);
    }

    const job = await prisma.migrationJob.findUnique({
      where: { id: jobId },
    });

    if (!job) {
      throw new AppError('Job not found', 404);
    }

    // Verify access (only job creator or workspace admin)
    const membership = await prisma.workspaceMember.findUnique({
      where: { userId_workspaceId: { userId, workspaceId: job.workspaceId } },
    });
    if (!membership) {
      throw new AppError('Not authorized to rollback this job', 403);
    }

    const isOwner = job.userId === userId;
    const isAdmin = membership.role === 'OWNER' || membership.role === 'ADMIN';
    if (!isOwner && !isAdmin) {
      throw new AppError('Not authorized to rollback this job', 403);
    }

    const result = await rollbackImport(jobId);

    if (!result.success) {
      throw new AppError(result.message, 400);
    }

    return sendSuccess(res, { message: result.message });
  }
);

// ============================================================================
// Legacy: POST /api/migration/jobs/:jobId/import (deprecated, use /execute)
// ============================================================================

// Re-export executeImport as importJob for backwards compatibility
export const importJob = executeImport;
