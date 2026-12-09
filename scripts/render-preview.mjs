import { records } from './starter-content.mjs';

const quote = value => `'${value.replaceAll("'", "''")}'`;
const timestamp = quote(new Date(0).toISOString());
const previewType = type => ['page', 'service', 'article'].includes(type);
const draft = records.flatMap(({ id, type, path, title, description = '', body = '', sections = [], config, brand }) => {
  const item = quote(id);
  const route = quote(path);
  const revision = quote(`starter-${id}-v1`);
  const preview = quote(`preview-${id}-v1`);
  const previewed = previewType(type);
  const version = previewed ? 2 : 1;
  const data = quote(JSON.stringify({ title, description, body, sections, ...(config ? { config: { ...config, enabled: false } } : {}), ...(brand ? { brand } : {}) }));
  return [
    `INSERT INTO content_items (id,type,path) SELECT ${item},${quote(type)},${route} WHERE EXISTS (SELECT 1 FROM live_release WHERE generation=0) ON CONFLICT DO NOTHING;`,
    ...(previewed ? [
      `INSERT INTO content_revisions SELECT ${preview},id,1,${data},'synthetic',${timestamp} FROM content_items WHERE id=${item} AND path=${route} AND version=0 ON CONFLICT DO NOTHING;`,
      `INSERT INTO release_routes SELECT 1,${item},${preview} WHERE EXISTS (SELECT 1 FROM content_revisions WHERE id=${preview}) AND EXISTS (SELECT 1 FROM live_release WHERE generation=0) ON CONFLICT DO NOTHING;`,
    ] : []),
    `INSERT INTO content_revisions SELECT ${revision},id,${version},${data},'unreviewed',${timestamp} FROM content_items WHERE id=${item} AND path=${route} AND version=0 ON CONFLICT DO NOTHING;`,
    `UPDATE content_items SET version=${version},draft_revision_id=${revision} WHERE id=${item} AND version=0 AND EXISTS (SELECT 1 FROM content_revisions WHERE id=${revision});`,
  ];
});

process.stdout.write(`BEGIN;
SET LOCAL search_path TO nyco_web, pg_catalog;
INSERT INTO release_sets (generation, checksum, created_at) VALUES (1,'render-preview',${timestamp}) ON CONFLICT DO NOTHING;
${draft.join('\n')}
UPDATE live_release SET generation=1 WHERE singleton=1 AND generation=0;
COMMIT;
`);
