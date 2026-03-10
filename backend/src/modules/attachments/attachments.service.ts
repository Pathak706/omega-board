import { prisma } from '../../config/database';
import { AppError } from '../../utils/AppError';

interface CreateAttachmentInput {
  fileName: string;
  fileUrl: string;
  fileSize: number;
  mimeType: string;
}

async function verifyItemAccess(itemId: string, userId: string) {
  const item = await prisma.item.findFirst({
    where: { id: itemId, deletedAt: null },
    include: {
      board: {
        include: {
          workspace: {
            include: {
              members: { where: { userId } },
            },
          },
        },
      },
    },
  });

  if (!item) {
    throw new AppError('Item not found', 404);
  }

  if (item.board.workspace.members.length === 0) {
    throw new AppError('Not authorized to access this item', 403);
  }

  return item;
}

export async function getAttachmentsByItem(
  itemId: string,
  userId: string,
  page: number = 1,
  limit: number = 20
) {
  await verifyItemAccess(itemId, userId);

  const skip = (page - 1) * limit;

  const [attachments, total] = await Promise.all([
    prisma.attachment.findMany({
      where: { itemId },
      include: {
        uploader: {
          select: { id: true, firstName: true, lastName: true, avatarUrl: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.attachment.count({ where: { itemId } }),
  ]);

  return { attachments, total };
}

export async function createAttachment(
  itemId: string,
  userId: string,
  data: CreateAttachmentInput
) {
  await verifyItemAccess(itemId, userId);

  return prisma.attachment.create({
    data: {
      itemId,
      uploaderId: userId,
      fileName: data.fileName,
      url: data.fileUrl,
      fileSize: data.fileSize,
      mimeType: data.mimeType,
    },
    include: {
      uploader: {
        select: { id: true, firstName: true, lastName: true, avatarUrl: true },
      },
    },
  });
}

export async function deleteAttachment(attachmentId: string, userId: string) {
  const attachment = await prisma.attachment.findUnique({
    where: { id: attachmentId },
    include: {
      item: {
        include: {
          board: {
            include: {
              workspace: {
                include: {
                  members: { where: { userId } },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!attachment) {
    throw new AppError('Attachment not found', 404);
  }

  if (attachment.item.board.workspace.members.length === 0) {
    throw new AppError('Not authorized to delete this attachment', 403);
  }

  // Only uploader or workspace admins can delete
  const isUploader = attachment.uploaderId === userId;
  const isAdmin = attachment.item.board.workspace.members.some(
    (m) => m.role === 'OWNER' || m.role === 'ADMIN'
  );

  if (!isUploader && !isAdmin) {
    throw new AppError('Not authorized to delete this attachment', 403);
  }

  // Hard delete (no deletedAt field on Attachment)
  await prisma.attachment.delete({
    where: { id: attachmentId },
  });
}
