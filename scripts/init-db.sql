-- Initialize Center Auth Database
-- This script sets up the basic database configuration

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create schemas
CREATE SCHEMA IF NOT EXISTS auth;
CREATE SCHEMA IF NOT EXISTS oauth;
CREATE SCHEMA IF NOT EXISTS audit;

-- Set default schema search path
ALTER DATABASE center_auth SET search_path TO auth, oauth, audit, public;

-- Create basic indexes for common UUID lookups
-- Additional indexes will be created via TypeORM migrations