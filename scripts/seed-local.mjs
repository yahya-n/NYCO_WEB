import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { records } from './starter-content.mjs';

const quote = value => `'${value.replaceAll("'", "''")}'`;
const timestamp = quote('2026-12-06T00:00:00.000Z');
const sql = records.flatMap(({ id, type, path, title, description = '', body = '', sections = [], config, brand }) => {
  const item = quote(id);
  const route = quote(path);
  const revision = quote(`fixture-${id}-v1`);
  const data = quote(JSON.stringify({ title, description, body, sections, ...(config ? { config } : {}), ...(brand ? { brand } : {}) }));
  return [
    `INSERT OR IGNORE INTO content_items (id,type,path) VALUES (${item},${quote(type)},${route});`,
    `INSERT OR IGNORE INTO content_revisions SELECT ${revision},id,1,${data},'synthetic',${timestamp} FROM content_items WHERE id=${item} AND path=${route} AND version=0;`,
    `UPDATE content_items SET version=1,draft_revision_id=${revision} WHERE id=${item} AND version=0 AND EXISTS (SELECT 1 FROM content_revisions WHERE id=${revision});`,
    `INSERT OR IGNORE INTO release_routes SELECT 1,${item},${revision} WHERE EXISTS (SELECT 1 FROM live_release WHERE singleton=1 AND generation=0) AND EXISTS (SELECT 1 FROM content_revisions WHERE id=${revision});`,
  ];
});

const folder = mkdtempSync(join(tmpdir(), 'nyco-seed-'));
try {
  const seedFile = join(folder, 'seed.sql');
  writeFileSync(seedFile, [
    `INSERT OR IGNORE INTO release_sets (generation, checksum, created_at) VALUES (1,'synthetic-fixture',${timestamp});`,
    ...sql,
    'UPDATE capture_control SET emergency_closed=0 WHERE singleton=1 AND (SELECT generation FROM live_release WHERE singleton=1)=0;',
    'UPDATE live_release SET generation=1 WHERE singleton=1 AND generation=0;',
  ].join('\n'));
  const result = spawnSync('npm', ['exec', '--', 'wrangler', 'd1', 'execute', 'DB', '--local', '--file', seedFile], { stdio: 'inherit' });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  rmSync(folder, { recursive: true, force: true });
}
