CREATE FUNCTION json_extract(document TEXT, path TEXT) RETURNS TEXT LANGUAGE SQL IMMUTABLE STRICT
SET search_path = pg_catalog AS $$
  SELECT CASE value
    WHEN 'true'::jsonb THEN '1'
    WHEN 'false'::jsonb THEN '0'
    ELSE value #>> '{}'
  END
  FROM (SELECT document::jsonb #> string_to_array(substr(path, 3), '.') AS value) AS extracted;
$$;

CREATE FUNCTION json_type(document TEXT, path TEXT) RETURNS TEXT LANGUAGE SQL IMMUTABLE STRICT
SET search_path = pg_catalog AS $$
  SELECT CASE jsonb_typeof(value)
    WHEN 'string' THEN 'text'
    WHEN 'boolean' THEN value::text
    WHEN 'number' THEN CASE WHEN value::text ~ '^-?[0-9]+$' THEN 'integer' ELSE 'real' END
    ELSE jsonb_typeof(value)
  END
  FROM (SELECT document::jsonb #> string_to_array(substr(path, 3), '.') AS value) AS extracted;
$$;

CREATE FUNCTION json_array_length(document TEXT, path TEXT) RETURNS INTEGER LANGUAGE SQL IMMUTABLE STRICT
SET search_path = pg_catalog AS $$
  SELECT CASE WHEN jsonb_typeof(value) = 'array' THEN pg_catalog.jsonb_array_length(value)
    WHEN value IS NOT NULL THEN 0 END
  FROM (SELECT document::jsonb #> string_to_array(substr(path, 3), '.') AS value) AS extracted;
$$;

CREATE FUNCTION json_valid(document TEXT) RETURNS BOOLEAN LANGUAGE SQL IMMUTABLE STRICT
SET search_path = pg_catalog AS $$ SELECT document IS JSON; $$;

CREATE FUNCTION json_each(document TEXT) RETURNS TABLE(value TEXT) LANGUAGE SQL IMMUTABLE STRICT
SET search_path = pg_catalog AS $$
  SELECT entry #>> '{}' FROM jsonb_array_elements(document::jsonb) AS entries(entry);
$$;

CREATE FUNCTION json_tree(document TEXT) RETURNS TABLE(atom TEXT) LANGUAGE SQL IMMUTABLE STRICT
SET search_path = pg_catalog AS $$
  SELECT entry #>> '{}' FROM jsonb_path_query(document::jsonb, 'strict $.**') AS entries(entry)
  WHERE jsonb_typeof(entry) NOT IN ('object', 'array');
$$;

CREATE OR REPLACE FUNCTION enqueue_inquiry() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  EXECUTE format('INSERT INTO %I.notification_outbox (inquiry_id, next_run_at) VALUES ($1, $2)', TG_TABLE_SCHEMA)
  USING NEW.id, NEW.created_at;
  RETURN NEW;
END;
$$;
