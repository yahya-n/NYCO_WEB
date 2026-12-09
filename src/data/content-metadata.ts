export interface SeoFields {
  title: string;
  socialTitle: string;
  socialDescription: string;
  socialImageId: string;
  redirects: string[];
}

export const projectKinds = ['client', 'internal', 'demo'] as const;
export type ProjectKind = typeof projectKinds[number];

export interface ProjectFields {
  slug: string;
  kind: ProjectKind;
  service: string;
  clientName: string;
  challenge: string;
  solution: string;
  role: string;
  results: string;
  evidenceRef: string;
  permissionRef: string;
  showClient: boolean;
  showMedia: boolean;
  showResults: boolean;
  coverId: string;
  galleryIds: string[];
  liveUrl: string;
  relatedServices: string[];
  featured: boolean;
  sortOrder: number;
}

export const brandPath = '/_settings/site/';
export const navigationPaths = ['/services/', '/work/', '/about/', '/insights/', '/faq/'] as const;
export const optionalNavigation = ['/work/', '/insights/', '/faq/'];

export interface BrandFields {
  displayName: string;
  tagline: string;
  logoId: string;
  faviconId: string;
  ctaLabel: string;
  links: { path: string; label: string; visible: boolean }[];
  contactLinks: { label: string; href: string }[];
}

export const defaultBrand: BrandFields = {
  displayName: 'NYCO',
  tagline: 'Websites, software, and automation for small businesses.',
  logoId: '',
  faviconId: '',
  ctaLabel: 'Start a project',
  links: [
    { path: '/services/', label: 'Services', visible: true },
    { path: '/work/', label: 'Work', visible: true },
    { path: '/about/', label: 'About', visible: true },
    { path: '/insights/', label: 'Insights', visible: true },
    { path: '/faq/', label: 'FAQ', visible: false },
  ],
  contactLinks: [],
};
