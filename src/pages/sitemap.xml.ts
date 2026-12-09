import type { APIRoute } from 'astro';
import { editorialServices } from '../data/editorial-services';
import { serviceSpecialties, specialtyPath } from '../data/service-specialties';
import { publishedProjects, selectWorkRelease } from '../data/work-fixture';
import { listPublicPages } from '../lib/server/store';

export const prerender = false;

const implementedPaths = new Set([
  '/', '/services/', '/about/', '/contact/', '/faq/',
  ...editorialServices.map(({ slug }) => `/services/${slug}/`),
  ...serviceSpecialties.map(specialtyPath),
]);

export const GET: APIRoute = async ({ locals }) => {
  const headers = { 'Cache-Control': 'no-store' };
  if (locals.localPreview || locals.stagingPreview) return new Response('Page not found', { status: 404, headers });

  try {
    const pages = await listPublicPages(locals);
    const articlePaths = pages.filter(({ type, path }) => (
      type === 'article' && /^\/insights\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/.test(path)
    )).map(({ path }) => path);
    const paths = new Set(pages.filter(({ path, body, sections }) => (
      implementedPaths.has(path) || ((path === '/privacy/' || path === '/terms/') && body
        && sections.length > 0 && sections.every(section => section.paragraphs.length > 0))
    )).map(({ path }) => path));
    const work = selectWorkRelease(pages);
    if (work) {
      paths.add(work.index.path);
      paths.add(work.example.path);
    }
    const projects = publishedProjects(pages);
    if (projects.length > 0) {
      paths.add('/work/');
      projects.forEach(project => paths.add(project.path));
    }
    if (articlePaths.length > 0) {
      paths.add('/insights/');
      articlePaths.forEach(path => paths.add(path));
    }
    if (paths.size === 0) return new Response('Page not found', { status: 404, headers });
    const locations = Array.from(paths).sort().map(path => (
      `  <url><loc>${new URL(path, locals.publicOrigin).href}</loc></url>`
    )).join('\n');

    return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${locations}\n</urlset>\n`, {
      headers: { ...headers, 'Content-Type': 'application/xml; charset=utf-8' },
    });
  } catch {
    return new Response('Sitemap unavailable', { status: 503, headers });
  }
};
