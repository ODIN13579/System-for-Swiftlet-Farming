\set ON_ERROR_STOP on
BEGIN;
DO $$
BEGIN
  IF current_database() !~ '^swiftletcare_remediation_browser_[0-9]+$' THEN
    RAISE EXCEPTION 'Expected an isolated remediation browser database';
  END IF;
  IF (SELECT count(*) FROM swiftletcare.users WHERE email='local@example.test' AND active AND role='OWNER') <> 1 THEN
    RAISE EXCEPTION 'Expected the active local QA owner';
  END IF;
END $$;
INSERT INTO swiftletcare.users(email,password_hash,role,active)
SELECT 'admin-remediation@qa.invalid',password_hash,'ADMIN',true
FROM swiftletcare.users WHERE email='local@example.test'
ON CONFLICT (email) DO NOTHING;
COMMIT;
