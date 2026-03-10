// ============================================================================
// PRESENCE INDICATOR - Shows users currently viewing the board
// ============================================================================

import { useState } from 'react';
import { cn } from '../../lib/utils';

interface UserPresence {
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl?: string;
  joinedAt: Date;
}

interface PresenceIndicatorProps {
  users: UserPresence[];
  currentUserId?: string;
  maxVisible?: number;
}

export function PresenceIndicator({
  users,
  currentUserId,
  maxVisible = 5,
}: PresenceIndicatorProps) {
  const [showAll, setShowAll] = useState(false);

  // Filter out current user and get unique users
  const otherUsers = users.filter((u) => u.userId !== currentUserId);
  const visibleUsers = otherUsers.slice(0, maxVisible);
  const hiddenCount = Math.max(0, otherUsers.length - maxVisible);

  if (otherUsers.length === 0) {
    return null;
  }

  return (
    <div className="relative flex items-center">
      {/* User Avatars */}
      <div className="flex items-center -space-x-2">
        {visibleUsers.map((user) => (
          <UserAvatar key={user.userId} user={user} />
        ))}
        
        {/* Overflow indicator */}
        {hiddenCount > 0 && (
          <button
            onClick={() => setShowAll(!showAll)}
            className="relative z-10 flex items-center justify-center w-8 h-8 text-xs font-medium text-gray-600 bg-gray-200 rounded-full border-2 border-white hover:bg-gray-300"
          >
            +{hiddenCount}
          </button>
        )}
      </div>

      {/* Online indicator */}
      <div className="ml-2 flex items-center gap-1 text-xs text-gray-500">
        <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
        <span>{otherUsers.length} online</span>
      </div>

      {/* Expanded user list */}
      {showAll && hiddenCount > 0 && (
        <div className="absolute top-full right-0 mt-2 w-64 bg-white rounded-lg shadow-lg border border-gray-200 z-50 py-2">
          <div className="px-3 py-1 text-xs font-medium text-gray-500 uppercase border-b border-gray-100 mb-1">
            Users viewing this board
          </div>
          <div className="max-h-64 overflow-y-auto">
            {otherUsers.map((user) => (
              <div
                key={user.userId}
                className="flex items-center gap-2 px-3 py-2 hover:bg-gray-50"
              >
                <UserAvatar user={user} size="sm" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-gray-900 truncate">
                    {user.firstName} {user.lastName}
                  </div>
                  <div className="text-xs text-gray-500 truncate">
                    {user.email}
                  </div>
                </div>
                <div className="w-2 h-2 bg-green-500 rounded-full" />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// User Avatar Component
interface UserAvatarProps {
  user: UserPresence;
  size?: 'sm' | 'md';
}

function UserAvatar({ user, size = 'md' }: UserAvatarProps) {
  const initials = `${user.firstName[0] || ''}${user.lastName[0] || ''}`.toUpperCase();
  const sizeClasses = size === 'sm' ? 'w-6 h-6 text-xs' : 'w-8 h-8 text-sm';

  // Generate consistent color from user ID
  const colors = [
    'bg-blue-500',
    'bg-green-500',
    'bg-purple-500',
    'bg-pink-500',
    'bg-indigo-500',
    'bg-teal-500',
    'bg-orange-500',
    'bg-cyan-500',
  ];
  const colorIndex = user.userId.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0) % colors.length;
  const bgColor = colors[colorIndex];

  if (user.avatarUrl) {
    return (
      <img
        src={user.avatarUrl}
        alt={`${user.firstName} ${user.lastName}`}
        className={cn(
          'rounded-full border-2 border-white object-cover',
          sizeClasses
        )}
        title={`${user.firstName} ${user.lastName}`}
      />
    );
  }

  return (
    <div
      className={cn(
        'flex items-center justify-center rounded-full border-2 border-white text-white font-medium',
        sizeClasses,
        bgColor
      )}
      title={`${user.firstName} ${user.lastName}`}
    >
      {initials}
    </div>
  );
}

export default PresenceIndicator;
