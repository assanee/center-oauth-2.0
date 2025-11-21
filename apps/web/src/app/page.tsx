import Navbar from '@/components/layout/navbar';

export default function Home() {
  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-4">
            Center OAuth 2.0 Server
          </h1>
          <p className="text-xl text-gray-600">
            Modern OAuth 2.0 Authentication System
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-8">
          <div className="bg-white rounded-lg shadow-md p-6">
            <h2 className="text-2xl font-semibold text-gray-900 mb-4">
              🚀 Quick Test
            </h2>
            <p className="text-gray-600 mb-6">
              Test the OAuth 2.0 authorization flow with a sample application.
            </p>

            <div className="space-y-4">
              <a
                href="/login"
                className="block w-full bg-blue-600 text-white text-center py-3 px-4 rounded-md hover:bg-blue-700 transition-colors"
              >
                Sign In
              </a>

              <a
                href="/profile"
                className="block w-full bg-indigo-600 text-white text-center py-3 px-4 rounded-md hover:bg-indigo-700 transition-colors"
              >
                User Profile
              </a>

              <a
                href="http://localhost:3001/oauth/authorize?response_type=code&client_id=0wy8cmxQdTpwFn3Dj8Dcig&redirect_uri=http://localhost:3000/callback&scope=openid&state=test123"
                className="block w-full bg-green-600 text-white text-center py-3 px-4 rounded-md hover:bg-green-700 transition-colors"
              >
                Test OAuth Flow
              </a>

              <a
                href="/test-token"
                className="block w-full bg-purple-600 text-white text-center py-3 px-4 rounded-md hover:bg-purple-700 transition-colors"
              >
                Token Exchange Test
              </a>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-md p-6">
            <h2 className="text-2xl font-semibold text-gray-900 mb-4">
              📚 API Endpoints
            </h2>
            <div className="space-y-3 text-sm">
              <div>
                <code className="bg-gray-100 px-2 py-1 rounded text-blue-600">
                  POST /auth/login
                </code>
                <p className="text-gray-600 mt-1">User authentication</p>
              </div>

              <div>
                <code className="bg-gray-100 px-2 py-1 rounded text-blue-600">
                  GET /oauth/authorize
                </code>
                <p className="text-gray-600 mt-1">OAuth authorization</p>
              </div>

              <div>
                <code className="bg-gray-100 px-2 py-1 rounded text-blue-600">
                  POST /oauth/token
                </code>
                <p className="text-gray-600 mt-1">Token exchange</p>
              </div>

              <div>
                <code className="bg-gray-100 px-2 py-1 rounded text-blue-600">
                  GET /oauth/.well-known/openid_configuration
                </code>
                <p className="text-gray-600 mt-1">OpenID discovery</p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-8 bg-white rounded-lg shadow-md p-6">
          <h2 className="text-2xl font-semibold text-gray-900 mb-4">
            🔧 Development Status
          </h2>
          <div className="grid md:grid-cols-3 gap-4">
            <div className="text-center">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-2">
                <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h3 className="font-semibold text-gray-900">API Server</h3>
              <p className="text-green-600">Running</p>
            </div>

            <div className="text-center">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-2">
                <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h3 className="font-semibold text-gray-900">Database</h3>
              <p className="text-green-600">Connected</p>
            </div>

            <div className="text-center">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-2">
                <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h3 className="font-semibold text-gray-900">Frontend</h3>
              <p className="text-green-600">Ready</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
