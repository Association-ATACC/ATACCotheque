-- Passkeys and 2FA become independent: an account can have both.
-- An account has a passkey when it has a credential, and 2FA when it has a
-- TOTP secret, so the flags that described a single method are not needed.
ALTER TABLE "User"
    ADD COLUMN "totpPendingSecret" TEXT,
    ADD COLUMN "totpEnabledAt" TIMESTAMP(3);

UPDATE "User"
SET "totpEnabledAt" = "mfaSetupDate"
WHERE "mfaEnabled" AND "mfaMethod" = 'totp';

-- Setups that were started but never confirmed must not become active.
UPDATE "User"
SET "totpSecret" = NULL, "totpBackupCodes" = '{}'
WHERE NOT "mfaEnabled" OR "mfaMethod" IS DISTINCT FROM 'totp';

ALTER TABLE "User"
    DROP COLUMN "mfaSetupRequired",
    DROP COLUMN "mfaMethod",
    DROP COLUMN "mfaEnabled",
    DROP COLUMN "mfaSetupDate";

ALTER TABLE "WebAuthnCredential" ALTER COLUMN "name" SET DEFAULT 'Passkey';
