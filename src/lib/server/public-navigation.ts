import { publishedProjects, selectWorkRelease } from '../../data/work-fixture';
import { brandPath, defaultBrand } from '../../data/content-metadata';
import type { StoreLocals } from './database';
import { listPublicPages } from './store';

export async function getPublicNavigation(locals: StoreLocals, hasInsights?: boolean) {
  const pages = locals.db ? await listPublicPages(locals).catch(() => []) : [];
  const insights = hasInsights ?? pages.some(page => page.type === 'article');
  const work = Boolean(selectWorkRelease(pages)) || publishedProjects(pages).length > 0;
  const faq = pages.some(page => page.path === '/faq/');
  const terms = pages.some(page => page.path === '/terms/' && page.type === 'legal' && (locals.localPreview
    || Boolean(page.body && page.sections.length > 0 && page.sections.every(section => section.paragraphs.length > 0))));
  const custom = pages.find(page => page.path === brandPath)?.brand;
  const brand = custom ?? defaultBrand;
  const available = new Set(['/services/', '/about/', ...work ? ['/work/'] : [], ...insights ? ['/insights/'] : [], ...faq ? ['/faq/'] : []]);
  const primary = brand.links.filter(link => link.visible && available.has(link.path)).map(({ path, label }) => ({ href: path, label }));
  const serviceLinks = [
    { href: '/services/websites/', label: 'Business websites' },
    { href: '/services/automation-ai/', label: 'Automation & AI' },
    { href: '/services/software-products/', label: 'Software & products' },
    { href: '/services/consulting-integrations/', label: 'Consulting & integrations' },
  ];
  const explore = [
    ...primary.filter(link => link.href !== '/services/'),
    ...(faq && !custom ? [{ href: '/faq/', label: 'FAQ' }] : []),
    { href: '/contact/', label: 'Contact' },
    { href: '/privacy/', label: 'Privacy' },
    ...(terms ? [{ href: '/terms/', label: 'Terms' }] : []),
    { href: '/preferences/cookies/', label: 'Cookie preferences' },
  ];
  return { primary, serviceLinks, explore, brand, pages };
}
