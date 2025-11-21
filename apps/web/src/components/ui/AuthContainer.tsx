'use client';

import { ReactNode } from 'react';

interface AuthContainerProps {
  children: ReactNode;
  title: string;
  subtitle?: string;
}

const AuthContainer = ({ children, title, subtitle }: AuthContainerProps) => {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="bg-white p-8 rounded-lg shadow-md max-w-md w-full">
        <div className="text-center mb-6">
          <h1 className="text-2xl font-bold text-gray-900 mb-2">{title}</h1>
          {subtitle && (
            <p className="text-gray-600">{subtitle}</p>
          )}
        </div>
        {children}
      </div>
    </div>
  );
};

export default AuthContainer;