'use client';

import { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface AlertProps {
  children: ReactNode;
  variant?: 'error' | 'warning' | 'success' | 'info';
  className?: string;
}

const Alert = ({ children, variant = 'error', className }: AlertProps) => {
  const variants = {
    error: {
      container: "bg-red-50 border-red-200 text-red-800",
      icon: "text-red-400"
    },
    warning: {
      container: "bg-yellow-50 border-yellow-200 text-yellow-800",
      icon: "text-yellow-400"
    },
    success: {
      container: "bg-green-50 border-green-200 text-green-800",
      icon: "text-green-400"
    },
    info: {
      container: "bg-blue-50 border-blue-200 text-blue-800",
      icon: "text-blue-400"
    }
  };

  const getIcon = () => {
    switch (variant) {
      case 'error':
        return (
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        );
      case 'warning':
        return (
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
        );
      case 'success':
        return (
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
        );
      case 'info':
        return (
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        );
    }
  };

  return (
    <div className={cn("border rounded-md p-4", variants[variant].container, className)}>
      <div className="flex">
        <svg
          className={cn("w-5 h-5 flex-shrink-0", variants[variant].icon)}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          {getIcon()}
        </svg>
        <div className="ml-3 text-sm">
          {children}
        </div>
      </div>
    </div>
  );
};

export default Alert;
export { Alert };