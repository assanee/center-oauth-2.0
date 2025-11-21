#!/bin/bash

# Fix hard-coded API URLs in apps/web
# Replace 'http://localhost:3001 with ${API_BASE_URL}
# Add API_BASE_URL constant at the top of each file

API_BASE_CONST="const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';"

FILES=(
  "src/app/register/page.tsx"
  "src/app/profile/page.tsx"
  "src/components/SocialLogin.tsx"
  "src/app/device/page.tsx"
  "src/app/oauth/authorize/page.tsx"
  "src/app/test-token/page.tsx"
  "src/components/layout/navbar.tsx"
)

for file in "${FILES[@]}"; do
  if [ -f "$file" ]; then
    echo "Processing $file..."

    # Check if API_BASE_URL constant already exists
    if ! grep -q "API_BASE_URL" "$file"; then
      # Add constant after 'use client' or imports
      if grep -q "'use client'" "$file"; then
        sed -i '' "/^'use client';$/a\\
\\
// API Base URL from environment variable\\
$API_BASE_CONST
" "$file"
      else
        # Add after last import
        sed -i '' "/^import .*/!b; :a; n; /^$/!ba; i\\
\\
// API Base URL from environment variable\\
$API_BASE_CONST
" "$file"
      fi
    fi

    # Replace all http://localhost:3001 with ${API_BASE_URL}
    sed -i '' "s#'http://localhost:3001#\`\${API_BASE_URL}#g" "$file"
    sed -i '' 's#"http://localhost:3001#`${API_BASE_URL}#g' "$file"

    echo "✅ Fixed $file"
  fi
done

echo "🎉 All files processed!"