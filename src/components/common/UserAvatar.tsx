import React from 'react';

interface UserAvatarProps {
  name: string;
  className?: string;
  role?: string;
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  name,
  className = 'w-9 h-9 text-xs',
  role
}) => {
  const getInitials = (str: string) => {
    const parts = (str || 'User').trim().split(' ').filter(Boolean);
    if (parts.length >= 2) {
      // Skip prefix titles like Dr., Prof.
      const first = parts[0].toLowerCase().startsWith('dr') || parts[0].toLowerCase().startsWith('prof') ? parts[1] : parts[0];
      const second = parts[parts.length - 1];
      return `${first?.[0] || ''}${second?.[0] || ''}`.toUpperCase();
    }
    return (parts[0]?.[0] || 'U').toUpperCase();
  };

  const initials = getInitials(name);

  const getGradient = (r?: string) => {
    if (r === 'admin') return 'from-cyan-600 to-blue-700 text-white';
    if (r === 'faculty') return 'from-blue-600 to-indigo-700 text-white';
    return 'from-emerald-600 to-teal-700 text-white';
  };

  return (
    <div
      className={`rounded-xl font-bold flex items-center justify-center bg-gradient-to-br shadow-md tracking-wider shrink-0 select-none ${getGradient(role)} ${className}`}
      title={name}
    >
      {initials}
    </div>
  );
};
