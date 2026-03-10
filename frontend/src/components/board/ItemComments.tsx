// ============================================================================
// ITEM COMMENTS COMPONENT - Threaded comments with @mentions and reactions
// ============================================================================

import { useState, useCallback, useEffect, useRef } from 'react';
import {
  MessageSquare,
  Send,
  MoreHorizontal,
  Edit2,
  Trash2,
  Reply,
  ChevronDown,
  ChevronUp,
  Smile,
  Loader2,
  Paperclip,
  FileText,
  Image,
  X,
  Download,
} from 'lucide-react';
import { api } from '../../services/api';
import { cn } from '../../lib/utils';
import { formatDistanceToNow } from 'date-fns';
import toast from 'react-hot-toast';

// ============================================================================
// TYPES
// ============================================================================

interface CommentAuthor {
  id: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
}

interface CommentReaction {
  emoji: string;
  count: number;
  users: Array<{ id: string; firstName: string; lastName: string }>;
  hasReacted: boolean;
}

interface Comment {
  id: string;
  content: string;
  isEdited: boolean;
  createdAt: string;
  updatedAt: string;
  author: CommentAuthor;
  mentions: string[];
  parentId: string | null;
  _count: { replies: number };
  reactions: CommentReaction[];
  replies?: Comment[];
}

interface ItemCommentsProps {
  itemId: string;
  currentUserId?: string;
  userRole?: 'OWNER' | 'ADMIN' | 'EDITOR' | 'MEMBER' | 'VIEWER';
  onCommentCountChange?: (count: number) => void;
}

// Emoji reactions available
const EMOJI_OPTIONS = ['👍', '❤️', '🎉', '😂', '😮', '😢'];

// ============================================================================
// MAIN COMPONENT
// ============================================================================

// Track if we've shown an error toast recently to prevent spam
let lastErrorToastTime = 0;
const ERROR_TOAST_COOLDOWN = 5000; // 5 seconds between error toasts

export function ItemComments({
  itemId,
  currentUserId,
  userRole,
  onCommentCountChange,
}: ItemCommentsProps) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [total, setTotal] = useState(0);
  const [newComment, setNewComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  // Attachments state
  const [attachments, setAttachments] = useState<any[]>([]);
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const [showAttachments, setShowAttachments] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load comments - initial load only
  const loadInitialComments = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams({ limit: '20' });
      const response = await api.get(`/comments/item/${itemId}?${params}`);
      const data = response.data.data;
      setComments(data.comments);
      setHasMore(data.hasMore);
      setNextCursor(data.nextCursor);
      setTotal(data.total);
      onCommentCountChange?.(data.total);
    } catch (error: any) {
      console.error('Failed to load comments:', error);
      const now = Date.now();
      if (now - lastErrorToastTime > ERROR_TOAST_COOLDOWN) {
        lastErrorToastTime = now;
        toast.error('Failed to load comments');
      }
    } finally {
      setIsLoading(false);
    }
  }, [itemId, onCommentCountChange]);

  // Load more comments with cursor
  const loadMoreComments = useCallback(async () => {
    if (!nextCursor || isLoadingMore) return;
    
    setIsLoadingMore(true);
    try {
      const params = new URLSearchParams({ limit: '20', cursor: nextCursor });
      const response = await api.get(`/comments/item/${itemId}?${params}`);
      const data = response.data.data;
      setComments((prev) => [...prev, ...data.comments]);
      setHasMore(data.hasMore);
      setNextCursor(data.nextCursor);
      setTotal(data.total);
    } catch (error: any) {
      console.error('Failed to load more comments:', error);
      toast.error('Failed to load more comments');
    } finally {
      setIsLoadingMore(false);
    }
  }, [itemId, nextCursor, isLoadingMore]);

  useEffect(() => {
    loadInitialComments();
  }, [itemId]); // Only reload when itemId changes

  // Submit new comment
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim() || isSubmitting) return;

    setIsSubmitting(true);
    try {
      // Extract @mentions from content
      const mentionRegex = /@\[([^\]]+)\]\(([^)]+)\)/g;
      const mentions: string[] = [];
      let match;
      while ((match = mentionRegex.exec(newComment)) !== null) {
        mentions.push(match[2]); // User ID
      }

      const response = await api.post(`/comments/item/${itemId}`, {
        content: newComment,
        mentions,
      });

      const comment = response.data.data.comment;
      setComments((prev) => [comment, ...prev]);
      setTotal((prev) => prev + 1);
      setNewComment('');
      onCommentCountChange?.(total + 1);
      toast.success('Comment added');
    } catch (error) {
      console.error('Failed to add comment:', error);
      toast.error('Failed to add comment');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Update comment in state
  const handleCommentUpdated = useCallback((updatedComment: Comment) => {
    setComments((prev) =>
      prev.map((c) => (c.id === updatedComment.id ? updatedComment : c))
    );
  }, []);

  // Delete comment from state
  const handleCommentDeleted = useCallback((commentId: string) => {
    setComments((prev) => prev.filter((c) => c.id !== commentId));
    setTotal((prev) => prev - 1);
    onCommentCountChange?.(total - 1);
  }, [total, onCommentCountChange]);

  // Add reply to comment
  const handleReplyAdded = useCallback((parentId: string, reply: Comment) => {
    setComments((prev) =>
      prev.map((c) => {
        if (c.id === parentId) {
          return {
            ...c,
            replies: [...(c.replies || []), reply],
            _count: { ...c._count, replies: c._count.replies + 1 },
          };
        }
        return c;
      })
    );
    setTotal((prev) => prev + 1);
  }, []);

  // Load attachments
  const loadAttachments = useCallback(async () => {
    try {
      const response = await api.get(`/attachments/item/${itemId}`);
      setAttachments(response.data.data.attachments || []);
    } catch (error) {
      console.error('Failed to load attachments:', error);
    }
  }, [itemId]);

  useEffect(() => {
    if (showAttachments) {
      loadAttachments();
    }
  }, [showAttachments, loadAttachments]);

  // Handle file upload
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Check file size (10MB max)
    if (file.size > 10 * 1024 * 1024) {
      toast.error('File size must be less than 10MB');
      return;
    }

    setIsUploadingFile(true);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const response = await api.post(`/attachments/item/${itemId}/upload`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      setAttachments((prev) => [response.data.data, ...prev]);
      toast.success('File uploaded successfully');
      
      // Clear the file input
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } catch (error) {
      console.error('Failed to upload file:', error);
      toast.error('Failed to upload file');
    } finally {
      setIsUploadingFile(false);
    }
  };

  // Delete attachment
  const handleDeleteAttachment = async (attachmentId: string) => {
    if (!window.confirm('Are you sure you want to delete this attachment?')) return;

    try {
      await api.delete(`/attachments/${attachmentId}`);
      setAttachments((prev) => prev.filter((a) => a.id !== attachmentId));
      toast.success('Attachment deleted');
    } catch (error) {
      console.error('Failed to delete attachment:', error);
      toast.error('Failed to delete attachment');
    }
  };

  // Get file icon based on mime type
  const getFileIcon = (mimeType: string) => {
    if (mimeType?.startsWith('image/')) {
      return <Image className="h-4 w-4" />;
    }
    return <FileText className="h-4 w-4" />;
  };

  // Format file size
  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center gap-2">
        <MessageSquare className="h-5 w-5 text-gray-500" />
        <h3 className="font-medium text-gray-900">
          Comments {total > 0 && <span className="text-gray-500">({total})</span>}
        </h3>
      </div>

      {/* Attachments Section */}
      <div className="border border-gray-200 rounded-lg p-3">
        <div className="flex items-center justify-between mb-2">
          <button
            type="button"
            onClick={() => setShowAttachments(!showAttachments)}
            className="flex items-center gap-2 text-sm font-medium text-gray-700 hover:text-gray-900"
          >
            <Paperclip className="h-4 w-4" />
            Attachments {attachments.length > 0 && <span className="text-gray-500">({attachments.length})</span>}
            <ChevronDown className={`h-4 w-4 transition-transform ${showAttachments ? 'rotate-180' : ''}`} />
          </button>
          <div>
            <input
              ref={fileInputRef}
              type="file"
              onChange={handleFileUpload}
              className="hidden"
              id="file-upload"
            />
            <label
              htmlFor="file-upload"
              className={`inline-flex items-center gap-1 px-3 py-1.5 text-sm bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 cursor-pointer ${isUploadingFile ? 'opacity-50 pointer-events-none' : ''}`}
            >
              {isUploadingFile ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Paperclip className="h-4 w-4" />
              )}
              Upload File
            </label>
          </div>
        </div>
        
        {showAttachments && (
          <div className="space-y-2 mt-3">
            {attachments.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-2">No attachments yet</p>
            ) : (
              attachments.map((attachment) => (
                <div
                  key={attachment.id}
                  className="flex items-center justify-between p-2 bg-gray-50 rounded-lg group"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {getFileIcon(attachment.mimeType)}
                    <div className="min-w-0">
                      <a
                        href={attachment.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm font-medium text-blue-600 hover:text-blue-700 truncate block"
                      >
                        {attachment.fileName}
                      </a>
                      <p className="text-xs text-gray-400">
                        {formatFileSize(attachment.fileSize)} • {attachment.uploader?.firstName} {attachment.uploader?.lastName}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <a
                      href={attachment.url}
                      download={attachment.fileName}
                      className="p-1 text-gray-400 hover:text-gray-600 rounded"
                    >
                      <Download className="h-4 w-4" />
                    </a>
                    <button
                      onClick={() => handleDeleteAttachment(attachment.id)}
                      className="p-1 text-gray-400 hover:text-red-600 rounded"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* New Comment Form */}
      <form onSubmit={handleSubmit} className="flex gap-2">
        <textarea
          value={newComment}
          onChange={(e) => setNewComment(e.target.value)}
          placeholder="Write a comment... Use @name to mention someone"
          className="flex-1 min-h-[80px] p-3 text-sm border border-gray-200 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          disabled={isSubmitting}
        />
        <button
          type="submit"
          disabled={!newComment.trim() || isSubmitting}
          className="self-end p-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isSubmitting ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <Send className="h-5 w-5" />
          )}
        </button>
      </form>

      {/* Comments List */}
      <div className="space-y-4">
        {comments.map((comment) => (
          <CommentItem
            key={comment.id}
            comment={comment}
            currentUserId={currentUserId}
            userRole={userRole}
            itemId={itemId}
            onUpdated={handleCommentUpdated}
            onDeleted={handleCommentDeleted}
            onReplyAdded={handleReplyAdded}
          />
        ))}

        {comments.length === 0 && (
          <div className="text-center py-8 text-gray-400">
            No comments yet. Be the first to comment!
          </div>
        )}

        {/* Load More */}
        {hasMore && (
          <button
            onClick={loadMoreComments}
            disabled={isLoadingMore}
            className="w-full py-2 text-sm text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {isLoadingMore ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading...
              </>
            ) : (
              'Load more comments'
            )}
          </button>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// COMMENT ITEM COMPONENT
// ============================================================================

interface CommentItemProps {
  comment: Comment;
  currentUserId?: string;
  userRole?: 'OWNER' | 'ADMIN' | 'EDITOR' | 'MEMBER' | 'VIEWER';
  itemId: string;
  isReply?: boolean;
  onUpdated: (comment: Comment) => void;
  onDeleted: (commentId: string) => void;
  onReplyAdded: (parentId: string, reply: Comment) => void;
}

function CommentItem({
  comment,
  currentUserId,
  userRole,
  itemId,
  isReply = false,
  onUpdated,
  onDeleted,
  onReplyAdded,
}: CommentItemProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(comment.content);
  const [isReplying, setIsReplying] = useState(false);
  const [replyContent, setReplyContent] = useState('');
  const [showReplies, setShowReplies] = useState(true);
  const [showMenu, setShowMenu] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const emojiRef = useRef<HTMLDivElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  const isAuthor = currentUserId === comment.author.id;
  const isAdmin = userRole === 'ADMIN' || userRole === 'OWNER';
  const canEditOrDelete = isAuthor || isAdmin;
  const authorName = `${comment.author.firstName} ${comment.author.lastName}`;
  const initials = `${comment.author.firstName[0]}${comment.author.lastName[0]}`.toUpperCase();

  // Close menus on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      // Close emoji picker if clicking outside it
      if (emojiRef.current && !emojiRef.current.contains(target)) {
        setShowEmoji(false);
      }
      // Close more menu if clicking outside it
      if (moreMenuRef.current && !moreMenuRef.current.contains(target)) {
        setShowMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Handle edit submit
  const handleEditSubmit = async () => {
    if (!editContent.trim() || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const response = await api.patch(`/comments/${comment.id}`, {
        content: editContent,
      });
      onUpdated(response.data.data.comment);
      setIsEditing(false);
      toast.success('Comment updated');
    } catch (error: any) {
      console.error('Failed to update comment:', error);
      const message = error?.response?.data?.message || error?.message || 'Failed to update comment';
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle delete
  const handleDelete = async () => {
    if (!window.confirm('Are you sure you want to delete this comment?')) return;

    // Optimistic UI update - remove immediately
    onDeleted(comment.id);
    
    try {
      await api.delete(`/comments/${comment.id}`);
      toast.success('Comment deleted');
    } catch (error: any) {
      console.error('Failed to delete comment:', error);
      const message = error?.response?.data?.message || error?.message || 'Failed to delete comment';
      toast.error(message);
      // Note: We don't restore the comment on failure since that would require complex state management
      // The user can refresh to see the actual state
    }
  };

  // Handle reply submit
  const handleReplySubmit = async () => {
    if (!replyContent.trim() || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const response = await api.post(`/comments/${comment.id}/replies`, {
        content: replyContent,
      });
      onReplyAdded(comment.id, response.data.data.comment);
      setReplyContent('');
      setIsReplying(false);
      toast.success('Reply added');
    } catch (error) {
      console.error('Failed to add reply:', error);
      toast.error('Failed to add reply');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle reaction toggle
  const handleReaction = async (emoji: string) => {
    try {
      await api.post(`/comments/${comment.id}/reactions`, { emoji });
      
      // Optimistic update
      const existingReaction = comment.reactions.find((r) => r.emoji === emoji);
      let newReactions: CommentReaction[];

      if (existingReaction?.hasReacted) {
        // Remove reaction
        newReactions = comment.reactions
          .map((r) =>
            r.emoji === emoji
              ? { ...r, count: r.count - 1, hasReacted: false }
              : r
          )
          .filter((r) => r.count > 0);
      } else if (existingReaction) {
        // Add to existing
        newReactions = comment.reactions.map((r) =>
          r.emoji === emoji
            ? { ...r, count: r.count + 1, hasReacted: true }
            : r
        );
      } else {
        // New reaction
        newReactions = [
          ...comment.reactions,
          { emoji, count: 1, users: [], hasReacted: true },
        ];
      }

      onUpdated({ ...comment, reactions: newReactions });
      setShowEmoji(false);
    } catch (error) {
      console.error('Failed to toggle reaction:', error);
    }
  };

  // Parse and render content with @mentions
  const renderContent = (content: string) => {
    // Simple @mention rendering (would need user lookup for full implementation)
    return content.replace(/@(\w+)/g, '<span class="text-blue-600 font-medium">@$1</span>');
  };

  return (
    <div className={cn('group', isReply && 'ml-8 border-l-2 border-gray-100 pl-4')}>
      <div className="flex gap-3">
        {/* Avatar */}
        {comment.author.avatarUrl ? (
          <img
            src={comment.author.avatarUrl}
            alt={authorName}
            className="w-8 h-8 rounded-full object-cover flex-shrink-0"
          />
        ) : (
          <div className="w-8 h-8 rounded-full bg-blue-500 text-white flex items-center justify-center text-sm font-medium flex-shrink-0">
            {initials}
          </div>
        )}

        <div className="flex-1 min-w-0">
          {/* Header */}
          <div className="flex items-center gap-2 mb-1">
            <span className="font-medium text-gray-900 text-sm">{authorName}</span>
            <span className="text-xs text-gray-400">
              {formatDistanceToNow(new Date(comment.createdAt), { addSuffix: true })}
            </span>
            {comment.isEdited && (
              <span className="text-xs text-gray-400">(edited)</span>
            )}
          </div>

          {/* Content */}
          {isEditing ? (
            <div className="space-y-2">
              <textarea
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                className="w-full p-2 text-sm border border-gray-200 rounded resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
                rows={3}
              />
              <div className="flex gap-2">
                <button
                  onClick={handleEditSubmit}
                  disabled={isSubmitting}
                  className="px-3 py-1 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
                >
                  Save
                </button>
                <button
                  onClick={() => {
                    setIsEditing(false);
                    setEditContent(comment.content);
                  }}
                  className="px-3 py-1 text-sm text-gray-600 hover:bg-gray-100 rounded"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div
              className="text-sm text-gray-700 whitespace-pre-wrap"
              dangerouslySetInnerHTML={{ __html: renderContent(comment.content) }}
            />
          )}

          {/* Reactions */}
          {comment.reactions.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-2">
              {comment.reactions.map((reaction) => (
                <button
                  key={reaction.emoji}
                  onClick={() => handleReaction(reaction.emoji)}
                  className={cn(
                    'flex items-center gap-1 px-2 py-0.5 text-xs rounded-full border transition-colors',
                    reaction.hasReacted
                      ? 'border-blue-500 bg-blue-50 text-blue-600'
                      : 'border-gray-200 hover:border-gray-300'
                  )}
                  title={reaction.users.map((u) => `${u.firstName} ${u.lastName}`).join(', ')}
                >
                  <span>{reaction.emoji}</span>
                  <span>{reaction.count}</span>
                </button>
              ))}
            </div>
          )}

          {/* Actions */}
          {!isEditing && (
            <div className="flex items-center gap-3 mt-2">
              {/* Emoji picker */}
              <div className="relative" ref={emojiRef}>
                <button
                  onClick={() => setShowEmoji(!showEmoji)}
                  className="text-gray-400 hover:text-gray-600 p-1"
                >
                  <Smile className="h-4 w-4" />
                </button>
                {showEmoji && (
                  <div className="absolute bottom-full left-0 mb-1 flex gap-1 p-2 bg-white rounded-lg shadow-lg border border-gray-200 z-10">
                    {EMOJI_OPTIONS.map((emoji) => (
                      <button
                        key={emoji}
                        onClick={() => handleReaction(emoji)}
                        className="hover:bg-gray-100 rounded p-1 text-lg"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Reply button */}
              {!isReply && (
                <button
                  onClick={() => setIsReplying(!isReplying)}
                  className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-700"
                >
                  <Reply className="h-3 w-3" />
                  Reply
                </button>
              )}

              {/* More menu */}
              {canEditOrDelete && (
                <div className="relative" ref={moreMenuRef}>
                  <button
                    onClick={() => setShowMenu(!showMenu)}
                    className="text-gray-400 hover:text-gray-600 p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </button>
                  {showMenu && (
                    <div className="absolute top-full right-0 mt-1 w-32 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-10">
                      <button
                        onClick={() => {
                          setIsEditing(true);
                          setShowMenu(false);
                        }}
                        className="w-full flex items-center gap-2 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-100"
                      >
                        <Edit2 className="h-4 w-4" />
                        Edit
                      </button>
                      <button
                        onClick={() => {
                          handleDelete();
                          setShowMenu(false);
                        }}
                        className="w-full flex items-center gap-2 px-3 py-1.5 text-sm text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" />
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Reply form */}
          {isReplying && (
            <div className="mt-3 flex gap-2">
              <textarea
                value={replyContent}
                onChange={(e) => setReplyContent(e.target.value)}
                placeholder="Write a reply..."
                className="flex-1 p-2 text-sm border border-gray-200 rounded resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
                rows={2}
                autoFocus
              />
              <div className="flex flex-col gap-1">
                <button
                  onClick={handleReplySubmit}
                  disabled={!replyContent.trim() || isSubmitting}
                  className="px-3 py-1 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
                >
                  Reply
                </button>
                <button
                  onClick={() => {
                    setIsReplying(false);
                    setReplyContent('');
                  }}
                  className="px-3 py-1 text-sm text-gray-500 hover:bg-gray-100 rounded"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Replies */}
          {!isReply && comment._count.replies > 0 && (
            <div className="mt-3">
              <button
                onClick={() => setShowReplies(!showReplies)}
                className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700"
              >
                {showReplies ? (
                  <ChevronUp className="h-3 w-3" />
                ) : (
                  <ChevronDown className="h-3 w-3" />
                )}
                {comment._count.replies} {comment._count.replies === 1 ? 'reply' : 'replies'}
              </button>

              {showReplies && comment.replies && (
                <div className="mt-2 space-y-3">
                  {comment.replies.map((reply) => (
                    <CommentItem
                      key={reply.id}
                      comment={reply}
                      currentUserId={currentUserId}
                      userRole={userRole}
                      itemId={itemId}
                      isReply
                      onUpdated={onUpdated}
                      onDeleted={onDeleted}
                      onReplyAdded={onReplyAdded}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default ItemComments;
