ALTER TABLE inquiries ADD COLUMN retention_policy_ref TEXT;
ALTER TABLE inquiries ADD COLUMN retention_extension_days INTEGER CHECK (retention_extension_days BETWEEN 1 AND 30);
