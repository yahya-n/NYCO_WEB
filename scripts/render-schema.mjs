import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const migrations = folder => readdirSync(new URL(`${folder}/`, root)).filter(name => name.endsWith('.sql')).sort()
  .map(name => read(`${folder}/${name}`)).join('\n');

const app = migrations('migrations')
  .replace('draft_revision_id TEXT REFERENCES content_revisions(id)', 'draft_revision_id TEXT')
  .replace('CREATE TABLE release_sets', `ALTER TABLE content_items ADD CONSTRAINT content_items_draft_revision_fkey
  FOREIGN KEY (draft_revision_id) REFERENCES content_revisions(id);

CREATE TABLE release_sets`)
  .replace(/CREATE TRIGGER queue_notification AFTER INSERT ON inquiries BEGIN([\s\S]*?)END;/, (_trigger, body) => `
CREATE FUNCTION enqueue_inquiry() RETURNS trigger LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN${body}  RETURN NEW;
END;
$$;
CREATE TRIGGER queue_notification AFTER INSERT ON inquiries FOR EACH ROW EXECUTE FUNCTION enqueue_inquiry();`)
  .replace(/\bwindow\b/g, '"window"');

const journal = migrations('journal-migrations')
  .replace('INTEGER PRIMARY KEY AUTOINCREMENT', 'INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY');

process.stdout.write(`BEGIN;
CREATE SCHEMA nyco_web;
REVOKE ALL ON SCHEMA nyco_web FROM PUBLIC;
SET LOCAL search_path TO nyco_web, pg_catalog;
${read('scripts/postgres-functions.sql')}
${app}
CREATE SCHEMA nyco_dispositions;
REVOKE ALL ON SCHEMA nyco_dispositions FROM PUBLIC;
SET LOCAL search_path TO nyco_dispositions, pg_catalog;
${journal}
COMMIT;
`);
