-- Migration: Add device fingerprinting columns to sessions table
-- Date: 2025-09-30
-- Description: Adds deviceFingerprint, browser, and device columns for enhanced session security

BEGIN;

-- Add deviceFingerprint column
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name='sessions' AND column_name='deviceFingerprint'
    ) THEN
        ALTER TABLE sessions
        ADD COLUMN "deviceFingerprint" TEXT NULL;

        RAISE NOTICE '✅ Column "deviceFingerprint" added successfully';
    ELSE
        RAISE NOTICE '✅ Column "deviceFingerprint" already exists';
    END IF;
END $$;

-- Add browser column
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name='sessions' AND column_name='browser'
    ) THEN
        ALTER TABLE sessions
        ADD COLUMN "browser" VARCHAR(255) NULL;

        RAISE NOTICE '✅ Column "browser" added successfully';
    ELSE
        RAISE NOTICE '✅ Column "browser" already exists';
    END IF;
END $$;

-- Add device column
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name='sessions' AND column_name='device'
    ) THEN
        ALTER TABLE sessions
        ADD COLUMN "device" VARCHAR(255) NULL;

        RAISE NOTICE '✅ Column "device" added successfully';
    ELSE
        RAISE NOTICE '✅ Column "device" already exists';
    END IF;
END $$;

-- Create index on deviceFingerprint for faster session lookups
DO $$
BEGIN
    CREATE INDEX IF NOT EXISTS "idx_sessions_device_fingerprint"
    ON sessions ("deviceFingerprint");

    RAISE NOTICE '✅ Index "idx_sessions_device_fingerprint" created';
END $$;

COMMIT;

-- Verify migration
SELECT
    column_name,
    data_type,
    is_nullable
FROM information_schema.columns
WHERE table_name = 'sessions'
AND column_name IN ('deviceFingerprint', 'browser', 'device')
ORDER BY column_name;