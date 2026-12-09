import { editorialServices } from '../src/data/editorial-services.ts';
import { websiteBrief } from '../src/data/insight-fixture.ts';
import { remainingPublicRecords } from '../src/data/remaining-public-fixtures.ts';
import { serviceSpecialties, specialtyPath } from '../src/data/service-specialties.ts';
import { workCase, workIndex } from '../src/data/work-fixture.ts';
import { brandPath, defaultBrand } from '../src/data/content-metadata.ts';
import { defaultForm } from '../src/lib/server/models.ts';

export const records = [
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
