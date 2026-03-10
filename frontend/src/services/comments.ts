import { api } from './api';

export interface Comment {
  id: string;
  content: string;
  authorId: string;
  author: {
    id: string;
    firstName: string;
    lastName: string;
    avatarUrl: string | null;
  };
  originalAuthorName?: string | null;
  originalAuthorEmail?: string | null;
  createdAt: string;
  updatedAt: string;
  parentId: string | null;
  replies?: Comment[];
  _count?: {
    replies: number;
  };
}

export interface CommentsResponse {
  comments: Comment[];
  nextCursor: string | null;
  hasMore: boolean;
}

export const commentsApi = {
  // Get comments for an item
  getByItem: async (itemId: string, cursor?: string) => {
    const params = cursor ? `?cursor=${cursor}` : '';
    const response = await api.get<{ data: CommentsResponse }>(`/comments/item/${itemId}${params}`);
    return response.data;
  },

  // Create a comment on an item
  create: async (itemId: string, content: string, parentId?: string) => {
    const response = await api.post<{ data: { comment: Comment } }>(`/comments/item/${itemId}`, {
      content,
      parentId,
    });
    return response.data;
  },

  // Update a comment
  update: async (commentId: string, content: string) => {
    const response = await api.patch<{ data: { comment: Comment } }>(`/comments/${commentId}`, {
      content,
    });
    return response.data;
  },

  // Delete a comment
  delete: async (commentId: string) => {
    const response = await api.delete(`/comments/${commentId}`);
    return response.data;
  },

  // Get replies for a comment
  getReplies: async (commentId: string) => {
    const response = await api.get<{ data: { replies: Comment[] } }>(`/comments/${commentId}/replies`);
    return response.data;
  },

  // Create a reply to a comment
  createReply: async (commentId: string, content: string) => {
    const response = await api.post<{ data: { comment: Comment } }>(`/comments/${commentId}/replies`, {
      content,
    });
    return response.data;
  },
};
