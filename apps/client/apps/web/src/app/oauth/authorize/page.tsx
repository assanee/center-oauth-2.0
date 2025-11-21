'use client';

import { Suspense } from 'react';
import AuthorizeForm from '@/components/oauth/authorize-form';

export default function OAuthAuthorizePage() {
  return (
    <div className="min-h-screen bg-gray-50">
      <div className="container mx-auto px-4 py-8">
        <Suspense fallback={
          <div className="flex items-center justify-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          </div>
        }>
          <AuthorizeForm />
        </Suspense>
      </div>
    </div>
  );
}
