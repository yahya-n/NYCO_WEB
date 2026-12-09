CREATE TABLE media_files (
  id TEXT PRIMARY KEY REFERENCES media_uploads(id),
  full_image BYTEA NOT NULL CHECK (octet_length(full_image) BETWEEN 1 AND 2200000),
  thumbnail BYTEA NOT NULL CHECK (octet_length(thumbnail) BETWEEN 1 AND 350000)
);
