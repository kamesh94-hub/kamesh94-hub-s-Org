import React from 'react';
import { EventStatus } from '../../types';

interface BadgeProps {
  status: EventStatus | 'available' | 'reserved' | 'maintenance' | string;
  size?: 'sm' | 'md' | 'lg';
}

export const Badge: React.FC<BadgeProps> = ({ status, size = 'md' }) => {
  const normalized = status.toLowerCase().replace(/\s+/g, '_');

  const sizeClasses = {
    sm: 'px-2 py-0.5 text-xs',
    md: 'px-2.5 py-1 text-xs font-medium',
    lg: 'px-3 py-1.5 text-sm font-semibold'
  }[size];

  switch (normalized) {
    case 'approved':
    case 'available':
      return (
        <span className={`inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 ${sizeClasses}`}>
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400"></span>
          {status.charAt(0).toUpperCase() + status.slice(1).replace('_', ' ')}
        </span>
      );
    case 'pending':
    case 'reserved':
      return (
        <span className={`inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 ${sizeClasses}`}>
          <span className="h-1.5 w-1.5 rounded-full bg-amber-400"></span>
          {status.charAt(0).toUpperCase() + status.slice(1).replace('_', ' ')}
        </span>
      );
    case 'in_review':
      return (
        <span className={`inline-flex items-center gap-1.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 ${sizeClasses}`}>
          <span className="h-1.5 w-1.5 rounded-full bg-cyan-400"></span>
          In Review
        </span>
      );
    case 'rejected':
    case 'cancelled':
      return (
        <span className={`inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30 ${sizeClasses}`}>
          <span className="h-1.5 w-1.5 rounded-full bg-rose-400"></span>
          {status.charAt(0).toUpperCase() + status.slice(1).replace('_', ' ')}
        </span>
      );
    case 'completed':
      return (
        <span className={`inline-flex items-center gap-1.5 rounded-full bg-blue-500/15 text-blue-300 border border-blue-500/30 ${sizeClasses}`}>
          <span className="h-1.5 w-1.5 rounded-full bg-blue-400"></span>
          Completed
        </span>
      );
    case 'maintenance':
      return (
        <span className={`inline-flex items-center gap-1.5 rounded-full bg-slate-500/20 text-slate-300 border border-slate-500/30 ${sizeClasses}`}>
          <span className="h-1.5 w-1.5 rounded-full bg-slate-400"></span>
          Maintenance
        </span>
      );
    default:
      return (
        <span className={`inline-flex items-center gap-1.5 rounded-full bg-slate-700/40 text-slate-300 border border-slate-600/30 ${sizeClasses}`}>
          {status}
        </span>
      );
  }
};
