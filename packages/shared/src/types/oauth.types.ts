export interface OAuthClient {
  id: string;
  clientId: string;
  name: string;
  description?: string;
  logoUrl?: string;
  clientType: 'public' | 'confidential';
  grantTypes: string[];
  redirectUris: string[];
  allowedScopes: string[];
  defaultScopes: string[];
  accessTokenLifetime: number;
  refreshTokenLifetime: number;
  requirePkce: boolean;
  isActive: boolean;
  isTrusted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface OAuthAuthorizationRequest {
  response_type: string;
  client_id: string;
  redirect_uri: string;
  scope?: string;
  state?: string;
  code_challenge?: string;
  code_challenge_method?: string;
}

export interface OAuthAuthorizationResponse {
  code: string;
  state?: string;
}

export interface OAuthTokenRequest {
  grant_type: string;
  code?: string;
  client_id: string;
  client_secret?: string;
  redirect_uri?: string;
  code_verifier?: string;
  refresh_token?: string;
}

export interface OAuthTokenResponse {
  access_token: string;
  token_type: 'Bearer';
  expires_in: number;
  refresh_token?: string;
  scope?: string;
  id_token?: string;
}

export interface OAuthErrorResponse {
  error: string;
  error_description?: string;
  error_uri?: string;
  state?: string;
}

export type OAuthGrantType = 
  | 'authorization_code' 
  | 'client_credentials' 
  | 'refresh_token' 
  | 'urn:ietf:params:oauth:grant-type:device_code';

export type OAuthScope = 
  | 'openid' 
  | 'profile' 
  | 'email' 
  | 'read' 
  | 'write' 
  | 'admin';