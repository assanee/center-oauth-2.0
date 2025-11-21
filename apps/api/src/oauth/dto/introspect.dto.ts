import { IsString, IsOptional, IsIn } from 'class-validator';

export class IntrospectDto {
  @IsString()
  token: string;

  @IsOptional()
  @IsIn(['access_token', 'refresh_token'])
  token_type_hint?: 'access_token' | 'refresh_token';
}

export interface IntrospectResponse {
  active: boolean;
  client_id?: string;
  username?: string;
  scope?: string;
  exp?: number;
  iat?: number;
  sub?: string;
  aud?: string;
  iss?: string;
  token_type?: string;
}