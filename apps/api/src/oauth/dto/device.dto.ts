import { IsString, IsOptional, IsArray } from 'class-validator';

export class DeviceAuthorizationDto {
  @IsString()
  client_id: string;

  @IsOptional()
  @IsString()
  scope?: string;
}

export class DeviceTokenDto {
  @IsString()
  grant_type: string; // urn:ietf:params:oauth:grant-type:device_code

  @IsString()
  device_code: string;

  @IsString()
  client_id: string;

  @IsOptional()
  @IsString()
  client_secret?: string;
}

export class DeviceVerificationDto {
  @IsString()
  user_code: string;

  @IsOptional()
  @IsString()
  user_id?: string;
}

export interface DeviceAuthorizationResponse {
  device_code: string;
  user_code: string;
  verification_uri: string;
  verification_uri_complete: string;
  expires_in: number;
  interval: number;
}