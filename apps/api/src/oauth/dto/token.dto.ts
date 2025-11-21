import { IsString, IsOptional, IsIn } from 'class-validator';

export class TokenDto {
  @IsString()
  @IsIn(['authorization_code', 'client_credentials', 'refresh_token', 'urn:ietf:params:oauth:grant-type:device_code'])
  grant_type: string;

  @IsOptional()
  @IsString()
  code?: string;

  @IsString()
  client_id: string;

  @IsOptional()
  @IsString()
  client_secret?: string;

  @IsOptional()
  @IsString()
  redirect_uri?: string;

  @IsOptional()
  @IsString()
  code_verifier?: string;

  @IsOptional()
  @IsString()
  refresh_token?: string;

  @IsOptional()
  @IsString()
  scope?: string;

  @IsOptional()
  @IsString()
  device_code?: string;
}