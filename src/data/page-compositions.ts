import { editorialServices } from './editorial-services.ts';
import { websiteBrief } from './insight-fixture.ts';
import { remainingPublicRecords } from './remaining-public-fixtures.ts';
import { serviceSpecialties, specialtyPath } from './service-specialties.ts';

export interface PageDesignButton {
  label: string;
  href: string;
}

export interface PageDesignItem {
  title: string;
  description: string;
  href?: string;
  label?: string;
  anchor?: string;
  details?: { label: string; value: string }[];
  references?: string[];
}

export interface PageDesignGroup {
  title: string;
  description?: string;
  anchor?: string;
  items: PageDesignItem[];
}

export interface PageDesignSection {
  id: string;
  visible: boolean;
  heading: string;
  description: string;
  buttons: PageDesignButton[];
  items: PageDesignItem[];
  groups: PageDesignGroup[];
  references: string[];
}

export interface PageComposition {
  sections: PageDesignSection[];
}

type SectionField = 'heading' | 'description' | 'buttons' | 'items' | 'groups' | 'references';
type ItemField = 'href' | 'label' | 'anchor' | 'details' | 'references';
export interface PageSectionDefinition {
  id: string;
  name: string;
  fields: SectionField[];
  itemFields: ItemField[];
  locked?: boolean;
  defaults: PageDesignSection;
}

const start = { label: 'Start a project', href: '/contact/' };
const servicePath = (slug: string) => `/services/${slug}/`;
const details = (label: string, value: string) => ({ label, value });
const item = (title: string, description: string, more: Omit<PageDesignItem, 'title' | 'description'> = {}): PageDesignItem => (
  { title, description, ...more }
);

function section(
  id: string,
  name: string,
  fields: SectionField[],
  values: Partial<Omit<PageDesignSection, 'id'>> = {},
  itemFields: ItemField[] = [],
): PageSectionDefinition {
  return {
    id, name, fields, itemFields, locked: id === 'hero',
    defaults: { id, visible: true, heading: '', description: '', buttons: [], items: [], groups: [], references: [], ...values },
  };
}

const heading = (buttons: PageDesignButton[] = []) => section('hero', 'Hero', buttons.length ? ['buttons'] : [], { buttons });
const intro = section('intro', 'Custom text sections', []);
const closing = (heading: string, description = '', buttons = [start]) =>
  section('closing', 'Closing call to action', ['heading', 'description', 'buttons'], { heading, description, buttons });
const faq = (items: PageDesignItem[]) => section('faq', 'Common questions', ['heading', 'items'], { heading: 'Common questions', items });

const homeSections: PageSectionDefinition[] = [
  heading([start, { label: 'View the example', href: '#workflow-example' }]),
  section('workflow', 'Illustrative workflow', ['heading', 'description', 'items'], {
    heading: 'Illustrative example',
    description: 'Illustrative workflow from website request to a scheduled job',
    items: [
      item('Website request', 'A customer sends a short brief from the website.', { label: 'Logged',
        details: [details('Source', 'Service inquiry form'), details('Requested scope', 'Site inspection and estimate')] }),
      item('Quote review', 'The customer signs off on the scope and quote.', { label: 'Approved',
        details: [details('Scope', 'Work and materials'), details('Decision', 'Customer sign-off')] }),
      item('Scheduled job', 'The team arranges the visit and confirms it with the customer.', { label: 'Ready to schedule',
        details: [details('Dispatch', 'Assign the field crew'), details('Next step', 'Confirm with the customer')] }),
    ],
  }, ['label', 'details']),
  section('banner', 'Automation banner', ['heading', 'description', 'buttons'], {
    heading: 'From inquiry to scheduled work',
    description: 'Make it easier for customers to reach you and for your team to follow up.',
    buttons: [{ label: 'Explore automation', href: '/services/automation-ai/' }],
  }),
  section('services', 'Service groups', ['heading', 'description', 'groups'], {
    heading: 'Services', description: 'Focused work across the web, custom software, and business automation.',
    groups: [
      { title: 'Build', items: [item('Business websites', 'Give customers a clear path from finding your business to getting in touch.', { href: '/services/websites/' })] },
      { title: 'Automate', items: [item('Automation & AI', 'Connect intake, quotes, follow-up and scheduling. Add AI where it helps and keep people in control.', { href: '/services/automation-ai/' })] },
      { title: 'Launch', items: [
        item('Software & products', 'Build internal tools, client portals, web apps and early product releases.', { href: '/services/software-products/' }),
        item('Consulting & integrations', 'Plan the next build and connect the tools your team already relies on.', { href: '/services/consulting-integrations/' }),
      ] },
    ],
  }, ['href']),
  section('process', 'How we work', ['heading', 'description', 'items'], {
    heading: 'How we work',
    description: 'From the first conversation to a system your team can use.',
    items: [
      item('Audit and scope', 'We map how the work moves through your business and agree on the problem to solve.'),
      item('Build and connect', 'We build in stages, share progress for review and test the important handoffs.'),
      item('Launch and handoff', 'We check the launch together and document how you can use and maintain what we build.'),
    ],
  }),
  intro,
  section('insights', 'Featured Insight', ['heading', 'buttons', 'references'], {
    heading: 'Insights', buttons: [{ label: 'Browse insights', href: '/insights/' }],
  }),
  section('work', 'Featured Project', ['heading', 'buttons', 'references'], {
    heading: 'Selected work', buttons: [{ label: 'Explore work', href: '/work/' }], visible: false,
  }),
  faq([
    item('Can we keep the tools we already use?', 'We start by reviewing how you work today. Where your tools can share data reliably, we can build around them.'),
    item('Who owns the website or software after handoff?', 'We agree on ownership, licensing and access during scoping, then document how everything is handed over.'),
  ]),
  closing('What would you like to build?', 'Tell us what your business needs to build or automate next.'),
];

const aboutSections = [
  heading(),
  section('process', 'Project checkpoints', ['heading', 'description', 'items'], {
    heading: 'Four practical checkpoints',
    description: 'From the first conversation to handover, each checkpoint gives you something concrete to review.',
    items: [
      item('Discovery', 'Talk through what you want to change, who does the work, and where the current process gets stuck.', { details: [details('What you can review', 'A short brief that describes the problem and the people affected.')] }),
      item('Scope & agreement', 'Agree what we will deliver, what it depends on, and how we will check it together.', { details: [details('What you can review', 'A written scope and any account or access requirements.')] }),
      item('Build & review', 'Work in reviewable steps and check the parts of the website or workflow that matter to you.', { details: [details('What you can review', 'A reviewable version and a record of what needs to change.')] }),
      item('Launch & handover', 'Check the agreed release and make sure the people running it know what they own.', { details: [details('What you can review', 'Documentation and a clear plan for ongoing responsibilities.')] }),
    ],
  }, ['details']),
  section('principles', 'Working terms', ['heading', 'items'], {
    heading: 'Scope, ownership, access, and support',
    items: [
      item('Scope', 'We write down the pages, integrations, and outcomes included in the project. If priorities change, we discuss the effect on the scope before continuing.'),
      item('Ownership', 'We agree who owns the domain, content, project files, and service accounts as part of the proposal.'),
      item('Account access', 'We identify which accounts the project needs and agree how to grant and remove access.'),
      item('Support', 'We decide who handles updates, day-to-day support, and any later changes before handover.'),
    ],
  }),
  intro,
  closing('Bring an example of the work you do today.', 'A service page, a spreadsheet, or a recurring handoff is enough to start the conversation.',
    [start, { label: 'Browse services', href: '/services/' }]),
];

const directorySections = [
  heading(),
  section('choices', 'Service chooser', ['items'], {
    items: [
      item('Getting online', 'Websites, storefronts, and landing pages', { href: '#build' }),
      item('Building a tool', 'Custom software and internal web apps', { href: '#software' }),
      item('Reducing manual work', 'Process automation and AI workflows', { href: '#automate' }),
      item('Launching a product', 'Digital products and SaaS platforms', { href: '#launch' }),
    ],
  }, ['href']),
  section('services', 'Service groups', ['groups'], {
    groups: [
      { title: 'Build', anchor: 'build', description: 'Reliable foundations for your business and day-to-day work.', items: [
        item('Business websites', 'Landing pages, company sites, and online stores built around what customers need to decide.', { href: '/services/websites/' }),
        item('Custom software and web apps', 'Internal tools, client portals, and web applications designed around how your team works.', { href: '/services/software-products/', anchor: 'software' }),
      ] },
      { title: 'Automate', anchor: 'automate', description: 'Fewer manual handoffs and less repeated data entry.', items: [
        item('Business process automation', 'Connect compatible tools so routine updates and handoffs can follow clear rules.', { href: '/services/automation-ai/' }),
        item('AI workflows with human review', 'Explore triage, summaries, and draft responses that staff can review before acting.', { href: '/services/automation-ai/ai-workflows/' }),
      ] },
      { title: 'Launch', anchor: 'launch', description: 'Turn an idea or resource into something customers can use.', items: [
        item('Digital products', 'Plan a focused first release and make it clear how customers receive what they buy.', { href: '/services/software-products/digital-products/' }),
        item('SaaS products and services', 'Scope subscription software around one useful workflow, with clear account and billing needs.', { href: '/services/software-products/saas/' }),
      ] },
      { title: 'Plan & connect', anchor: 'plan', description: 'Work through technical choices and integration decisions.', items: [
        item('Consulting & integrations', 'Review your existing systems, weigh feasible options, and agree a clear next step.', { href: '/services/consulting-integrations/' }),
      ] },
    ],
  }, ['href', 'anchor']),
  intro,
  closing('Not sure where to start?', 'Tell us what is slowing your business down or what you want to build. We can help you scope the next step.',
    [start, { label: 'Help me choose', href: '/contact/?intent=consultation' }]),
];

const contactSections = [
  heading(),
  section('notes', 'Contact notes', ['items'], { items: [
    item('Project or consultation', 'Describe a project or ask for a consultation.'),
    item('Follow-up', 'We’ll use your email to follow up about your inquiry.'),
  ] }),
  intro,
];

export const faqPlacementOptions = [
  { value: '/faq/', label: 'FAQ page' },
  { value: '/', label: 'Homepage' },
  ...editorialServices.map(service => ({ value: servicePath(service.slug), label: service.title })),
  ...serviceSpecialties.map(specialty => ({ value: specialtyPath(specialty), label: specialty.label })),
];

export function faqGroupsFromSections(sections: readonly { heading: string; paragraphs: string[] }[]): PageDesignGroup[] {
  return sections.map((row) => {
    const introductions: string[] = [];
    const items: PageDesignItem[] = [];
    for (const text of row.paragraphs) {
      const index = text.search(/\r?\n/);
      const question = index >= 0 ? text.slice(0, index).trim() : '';
      const answer = index >= 0 ? text.slice(index).trim() : '';
      if (question && answer) items.push(item(question, answer, { references: ['/faq/'] }));
      else introductions.push(text);
    }
    return { title: row.heading, description: introductions.join('\n\n'), items };
  });
}

const faqSections = [
  heading(),
  section('faq', 'Shared questions', ['groups'], {
    groups: faqGroupsFromSections(remainingPublicRecords.find(record => record.path === '/faq/')?.sections ?? []),
  }, ['references']),
  closing('Still have a question?', 'Tell us what you want to change. You can choose “Not sure yet” in the inquiry form if you’re still considering the options.'),
];

export function designedSections(path: string): PageSectionDefinition[] {
  if (path === '/') return homeSections;
  if (path === '/about/') return aboutSections;
  if (path === '/services/') return directorySections;
  if (path === '/contact/') return contactSections;
  if (path === '/faq/') return faqSections;
  const entry = editorialServices.find(service => servicePath(service.slug) === path);
  if (entry) {
    const button = entry.slug === 'consulting-integrations'
      ? { label: 'Request a consultation', href: `/contact/?intent=consultation&service=${entry.slug}` }
      : { ...start, href: `/contact/?service=${entry.slug}` };
    const example = section('workflow', 'Workflow example', ['heading', 'items'], {
      heading: entry.exampleTitle, items: entry.example.map(row => item(row.label, row.detail, { label: row.value })),
    }, ['label']);
    const offers = section('services', 'Service cards', ['heading', 'description', 'items'], {
      heading: entry.offeringsTitle, description: entry.caveat,
      items: entry.offerings.map(offer => item(offer.title, offer.description, { details: ('checks' in offer ? offer.checks ?? [] : []).map(check => details('', check)) })),
    }, ['details']);
    const related = section('related', 'Related services', ['heading', 'references'], {
      heading: `Explore ${entry.title.toLowerCase()}`,
      references: serviceSpecialties.filter(child => child.parent === entry.slug).map(specialtyPath),
    });
    return [heading([button]), ...(entry.slug === 'websites' ? [offers, example] : [example, offers]), intro, related,
      faq(entry.questions.map(question => item(question.question, question.answer))),
      closing(entry.closing, '', [button, { label: 'Browse services', href: '/services/' }])];
  }
  const specialty = serviceSpecialties.find(item => specialtyPath(item) === path);
  if (specialty) {
    const button = { ...start, href: `/contact/?service=${specialty.parent}` };
    const parent = editorialServices.find(service => service.slug === specialty.parent);
    return [heading([button]), section('workflow', 'Workflow example', ['heading', 'items'], {
      heading: specialty.example, items: specialty.steps.map(([name, copy]) => item(name, copy)),
    }), intro, faq((specialty.questions ?? []).map(([question, answer]) => item(question, answer))),
    closing(specialty.closing, '', [button, { label: parent?.title ?? 'All services', href: servicePath(specialty.parent) }])];
  }
  if (/^\/insights\/[a-z0-9-]+\/$/.test(path)) {
    const websiteTopic = path === `/insights/${websiteBrief.slug}/`;
    return [heading(), intro, section('related', 'Related content', ['heading', 'references'], {
      heading: 'Related content', references: websiteTopic ? ['/services/websites/'] : [],
    }), closing('Have a project in mind?', '', [
      websiteTopic ? { ...start, href: '/contact/?service=websites' } : start, { label: 'Back to Insights', href: '/insights/' },
    ])];
  }
  return [];
}

export function pageComposition(path: string, saved?: PageComposition): PageComposition {
  const defaults = designedSections(path).map(definition => definition.defaults);
  if (!saved) return { sections: defaults };
  const byId = new Map(defaults.map(section => [section.id, section]));
  const sections: PageDesignSection[] = [];
  for (const section of saved.sections) {
    const fallback = byId.get(section.id);
    if (!fallback) continue;
    sections.push({ ...fallback, ...section });
    byId.delete(section.id);
  }
  for (const fallback of byId.values()) {
    if (fallback.id === 'hero') sections.unshift(fallback);
    else sections.push(fallback);
  }
  return { sections };
}

export function sharedFaqsFor(composition: PageComposition | undefined, path: string) {
  const section = composition?.sections.find(candidate => candidate.id === 'faq' && candidate.visible);
  return section?.groups.flatMap(group => group.items.filter(item => item.references?.includes(path))) ?? [];
}

const anchor = /^[a-z][a-z0-9-]{0,63}$/;
const pathname = /^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*\/)*$/;

export function isSiteLink(value: string) {
  if (value.startsWith('#')) return anchor.test(value.slice(1));
  if (!value.startsWith('/') || value.startsWith('//') || /[\p{Cc}\p{Cf}\\\s]/u.test(value)) return false;
  const parsed = new URL(value, 'https://nyco.company');
  if (!pathname.test(parsed.pathname) || parsed.origin !== 'https://nyco.company'
    || parsed.pathname !== value.split(/[?#]/, 1)[0]
    || /^\/(api|owner|preview|media)(?:\/|$)/.test(parsed.pathname)
    || (parsed.hash && !anchor.test(parsed.hash.slice(1)))) return false;
  if (!parsed.search) return true;
  if (parsed.pathname !== '/contact/') return false;
  const keys = [...parsed.searchParams.keys()];
  return new Set(keys).size === keys.length && keys.every(key =>
    key === 'intent' ? ['project', 'consultation'].includes(parsed.searchParams.get(key)!)
      : key === 'service' && ['websites', 'automation-ai', 'software-products', 'consulting-integrations', 'not-sure'].includes(parsed.searchParams.get(key)!));
}

function invalid(field: string): never {
  throw new Error(field);
}

function row(input: unknown, allowed: readonly string[], field: string) {
  if (!input || typeof input !== 'object' || Array.isArray(input)
    || Object.keys(input).some(key => !allowed.includes(key))) invalid(field);
  return input as Record<string, unknown>;
}

function text(input: unknown, maximum: number, field: string, required = false) {
  if (typeof input !== 'string' || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\p{Cs}\p{Bidi_Control}]/u.test(input)
    || input.length > maximum || (required && !input.trim())) invalid(field);
  return input.trim();
}

function list(input: unknown, maximum: number, field: string): unknown[] {
  if (!Array.isArray(input) || input.length > maximum) invalid(field);
  return input;
}

function link(input: unknown, field: string) {
  const href = text(input, 200, field, true);
  if (!isSiteLink(href)) invalid(field);
  return href;
}

function fragment(input: unknown, field: string) {
  const value = text(input, 64, field);
  if (value && !anchor.test(value)) invalid(field);
  return value;
}

function siteReferences(input: unknown, maximum: number, field: string, accept: (path: string) => boolean) {
  const paths = list(input, maximum, field).map(entry => text(entry, 150, field, true));
  if (new Set(paths).size !== paths.length || paths.some(path => !pathname.test(path) || !accept(path))) invalid(field);
  return paths;
}

function parseItem(input: unknown, definition: PageSectionDefinition, field: string): PageDesignItem {
  const source = row(input, ['title', 'description', ...definition.itemFields], field);
  const value: PageDesignItem = {
    title: text(source.title, 150, `${field} title`, true),
    description: text(source.description, 3000, `${field} description`),
  };
  if ('href' in source && source.href !== '') value.href = link(source.href, `${field} link`);
  if ('label' in source) value.label = text(source.label, 160, `${field} label`);
  if ('anchor' in source) value.anchor = fragment(source.anchor, `${field} anchor`);
  if ('details' in source) value.details = list(source.details, 8, `${field} details`).map(entry => {
    const detail = row(entry, ['label', 'value'], field);
    return { label: text(detail.label, 100, field), value: text(detail.value, 600, field, true) };
  });
  if ('references' in source) value.references = siteReferences(source.references, faqPlacementOptions.length,
    `${field} placement`, path => faqPlacementOptions.some(option => option.value === path));
  return value;
}

export function parsePageComposition(path: string, input: unknown): PageComposition {
  const definitions = designedSections(path);
  const source = row(input, ['sections'], 'Page sections');
  const sections = list(source.sections, definitions.length, 'Page sections');
  if (sections.length !== definitions.length) invalid('Page sections');
  const seen = new Set<string>();
  const parsed = sections.map((entry, index) => {
    const known = row(entry, ['id', 'visible', 'heading', 'description', 'buttons', 'items', 'groups', 'references'], 'Page section');
    const definition = definitions.find(definition => definition.id === known.id);
    if (!definition || seen.has(definition.id) || typeof known.visible !== 'boolean'
      || (definition.locked && (!known.visible || index !== 0))) invalid('Page section order');
    seen.add(definition.id);
    const field = definition.name;
    const has = (name: SectionField) => definition.fields.includes(name);
    const parsed: PageDesignSection = {
      ...definition.defaults, visible: known.visible,
      heading: has('heading') ? text(known.heading, 150, `${field} heading`) : '',
      description: has('description') ? text(known.description, 1000, `${field} description`) : '',
      buttons: has('buttons') ? list(known.buttons, 2, `${field} buttons`).map(entry => {
        const button = row(entry, ['label', 'href'], `${field} button`);
        return { label: text(button.label, 80, `${field} button label`, true), href: link(button.href, `${field} button destination`) };
      }) : [],
      items: has('items') ? list(known.items, 12, `${field} items`).map((entry, index) => parseItem(entry, definition, `${field} item ${index + 1}`)) : [],
      groups: has('groups') ? list(known.groups, 8, `${field} groups`).map(entry => {
        const group = row(entry, ['title', 'description', 'anchor', 'items'], `${field} group`);
        return {
          title: text(group.title, 150, `${field} group title`, true),
          ...(group.description !== undefined ? { description: text(group.description, 600, `${field} group description`) } : {}),
          ...(group.anchor !== undefined ? { anchor: fragment(group.anchor, `${field} group anchor`) } : {}),
          items: list(group.items, definition.id === 'faq' ? 15 : 10, `${field} group items`)
            .map((entry, index) => parseItem(entry, definition, `${field} group item ${index + 1}`)),
        };
      }) : [],
      references: has('references') ? siteReferences(known.references, ['insights', 'work'].includes(definition.id) ? 1 : 6,
        `${field} selected content`, path => definition.id === 'insights' ? /^\/insights\/[^/]+\/$/.test(path)
          : definition.id === 'work' ? /^\/work\/[^/]+\/$/.test(path)
            : !/^\/(api|owner|preview|media)\//.test(path)) : [],
    };
    return parsed;
  });
  const anchors = parsed.filter(section => section.visible).flatMap(section => [
    ...(section.id === 'workflow' && path === '/' ? ['workflow-example'] : []),
    ...section.items.map(item => item.anchor),
    ...section.groups.flatMap(group => [group.anchor, ...group.items.map(item => item.anchor)]),
  ]).filter(Boolean);
  if (new Set(anchors).size !== anchors.length) invalid('Duplicate section anchor');
  return { sections: parsed };
}

export function getPageLinks(path: string, composition: PageComposition | undefined) {
  if (!composition) return [];
  return [...new Set(composition.sections
    .filter(section => section.visible)
    .flatMap(section => [
      ...section.buttons.map(button => button.href),
      ...section.references,
      ...section.items.flatMap(item => item.href ? [item.href] : []),
      ...section.groups.flatMap(group => group.items.flatMap(item => item.href ? [item.href] : [])),
    ])
    .filter(href => href.startsWith('/'))
    .map(href => href.split(/[?#]/, 1)[0])
    .filter(href => path !== href))];
}
