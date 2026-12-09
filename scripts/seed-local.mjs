import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { editorialServices } from '../src/data/editorial-services.ts';
import { websiteBrief } from '../src/data/insight-fixture.ts';
import { remainingPublicRecords } from '../src/data/remaining-public-fixtures.ts';
import { serviceSpecialties, specialtyPath } from '../src/data/service-specialties.ts';
import { workCase, workIndex } from '../src/data/work-fixture.ts';
import { brandPath, defaultBrand } from '../src/data/content-metadata.ts';
import { defaultForm } from '../src/lib/server/models.ts';

const records = [
  { id: 'home', type: 'page', path: '/', title: 'From first click to booked job.' },
  { id: 'services', type: 'page', path: '/services/', title: 'What do you need to get done?', description: 'Explore websites, custom software, and automated workflows for small businesses.' },
  ...editorialServices.map(service => ({ id: service.slug, type: 'service', path: `/services/${service.slug}/`, title: service.headline, description: service.description })),
  ...serviceSpecialties.map(item => ({ id: `service-${item.slug}`, type: 'service', path: specialtyPath(item), title: item.title, description: item.description, body: item.description, sections: item.sections })),
  { id: 'about', type: 'page', path: '/about/', title: 'About NYCO' },
  { id: 'insights', type: 'page', path: '/insights/', title: 'Insights', description: 'Practical guides for small-business owners planning websites, software, and automation.' },
  { id: 'website-brief', type: 'article', path: `/insights/${websiteBrief.slug}/`, ...websiteBrief },
  { id: 'contact', type: 'page', path: '/contact/', title: 'Start a project' },
  { id: 'privacy', type: 'legal', path: '/privacy/', title: 'Privacy policy' },
  workIndex, workCase, ...remainingPublicRecords,
  { id: 'site-brand', type: 'page', path: brandPath, title: 'Navigation & brand', brand: defaultBrand },
  { id: 'contact-form', type: 'form_settings', path: '/settings/contact/', title: 'Contact form', config: { ...defaultForm, enabled: true } },
];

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
