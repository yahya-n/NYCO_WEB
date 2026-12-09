import { brandPath, navigationPaths, optionalNavigation, projectKinds, type BrandFields, type ProjectFields, type SeoFields } from '../../data/content-metadata.ts';
import { database, type StoreLocals } from './database';
import { expectKeys, object, RequestError } from './http';
import { serviceCatalog, type RevisionInput } from './models';

const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const assetId = /^[a-f0-9-]{36}$/i;
const opaqueRef = /^[a-z0-9:_-]{1,96}$/i;
const oldPath = /^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*\/){1,4}$/;

function field(value: unknown, limit: number, optional = false, multiline = false) {
  const controls = multiline ? /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\p{Bidi_Control}]/u : /[\p{Cc}\p{Cs}\p{Bidi_Control}]/u;
  if (optional && value === undefined) return '';
  if (typeof value !== 'string' || [...value].length > limit || controls.test(value)) throw new RequestError(422, 'invalid_metadata');
  return value.trim();
}

function flag(value: unknown) {
  if (typeof value !== 'boolean') throw new RequestError(422, 'invalid_metadata');
  return value;
}

function values(value: unknown, limit: number, allowed: (value: string) => boolean) {
  if (!Array.isArray(value) || value.length > limit || new Set(value).size !== value.length
    || value.some(item => typeof item !== 'string' || !allowed(item))) throw new RequestError(422, 'invalid_metadata');
  return value as string[];
}

function image(value: unknown) {
  const id = field(value, 36, true);
  if (id && !assetId.test(id)) throw new RequestError(422, 'invalid_media');
  return id;
}

function reference(value: unknown) {
  const text = field(value, 96, true);
  if (text && !opaqueRef.test(text)) throw new RequestError(422, 'invalid_reference');
  return text;
}

function secureUrl(value: unknown) {
  const text = field(value, 500, true);
  if (!text) return '';
  const url = URL.canParse(text) ? new URL(text) : null;
  if (!url || url.protocol !== 'https:' || url.username || url.password) throw new RequestError(422, 'invalid_link');
  return url.href;
}

function seoFrom(raw: unknown): SeoFields {
  const input = object(raw);
  expectKeys(input, ['title', 'socialTitle', 'socialDescription', 'socialImageId', 'redirects']);
  return {
    title: field(input.title, 90, true), socialTitle: field(input.socialTitle, 100, true),
    socialDescription: field(input.socialDescription, 300, true), socialImageId: image(input.socialImageId),
    redirects: values(input.redirects ?? [], 8, path => oldPath.test(path)
      && !/^\/(?:api|owner|preview|media|preferences|settings|privacy|terms|contact)\//.test(path)),
  };
}

function projectFrom(raw: unknown): ProjectFields {
  const input = object(raw);
  expectKeys(input, ['slug', 'kind', 'service', 'clientName', 'challenge', 'solution', 'role', 'results', 'evidenceRef',
    'permissionRef', 'showClient', 'showMedia', 'showResults', 'coverId', 'galleryIds', 'liveUrl', 'relatedServices', 'featured', 'sortOrder']);
  const projectSlug = field(input.slug, 64);
  const kind = projectKinds.find(value => value === input.kind);
  const services = serviceCatalog.filter(service => service.code !== 'not-sure').map(service => service.code);
  const service = services.find(code => code === input.service);
  const order = input.sortOrder;
  if (!slug.test(projectSlug) || !kind || !service || typeof order !== 'number' || !Number.isInteger(order) || order < 0 || order > 999) {
    throw new RequestError(422, 'invalid_project');
  }
  return {
    slug: projectSlug, kind, service, clientName: kind === 'client' ? field(input.clientName, 120, true) : '',
    challenge: field(input.challenge, 3000, true, true),
    solution: field(input.solution, 3000, true, true), role: field(input.role, 1500, true, true), results: field(input.results, 2500, true, true),
    evidenceRef: reference(input.evidenceRef), permissionRef: reference(input.permissionRef), showClient: flag(input.showClient) && kind === 'client',
    showMedia: flag(input.showMedia), showResults: flag(input.showResults), coverId: image(input.coverId),
    galleryIds: values(input.galleryIds, 8, id => assetId.test(id)), liveUrl: secureUrl(input.liveUrl),
    relatedServices: values(input.relatedServices, 4, code => services.includes(code)), featured: flag(input.featured), sortOrder: order,
  };
}

function brandFrom(raw: unknown): BrandFields {
  const input = object(raw);
  expectKeys(input, ['displayName', 'tagline', 'logoId', 'faviconId', 'ctaLabel', 'links', 'contactLinks']);
  if (!Array.isArray(input.links) || input.links.length !== navigationPaths.length || !Array.isArray(input.contactLinks)
    || input.contactLinks.length > 4) throw new RequestError(422, 'invalid_navigation');
  const links = input.links.map(value => {
    const { path, label, visible } = object(value);
    const allowed = navigationPaths.find(destination => destination === path);
    if (!allowed || !field(label, 50)) throw new RequestError(422, 'invalid_navigation');
    const exposure = flag(visible);
    if (!optionalNavigation.includes(allowed) && !exposure) throw new RequestError(422, 'invalid_navigation');
    return { path: allowed, label: field(label, 50), visible: exposure };
  });
  if (new Set(links.map(item => item.path)).size !== links.length) throw new RequestError(422, 'invalid_navigation');
  const contactLinks = input.contactLinks.map(value => {
    const { label, href } = object(value);
    const safeLabel = field(label, 55);
    const safeHref = secureUrl(href);
    if (!safeLabel || !safeHref) throw new RequestError(422, 'invalid_link');
    return { label: safeLabel, href: safeHref };
  });
  const displayName = field(input.displayName, 80);
  const ctaLabel = field(input.ctaLabel, 60);
  if (!displayName || !ctaLabel) throw new RequestError(422, 'invalid_metadata');
  return { displayName, ctaLabel, tagline: field(input.tagline, 180), logoId: image(input.logoId), faviconId: image(input.faviconId), links, contactLinks };
}

export function validatedMetadata(input: Record<string, unknown>, path: string) {
  if ((input.brand !== undefined && path !== brandPath) || (input.project !== undefined && !/^\/work\/[^/]+\/$/.test(path))) {
    throw new RequestError(422, 'invalid_metadata');
  }
  return {
    ...(input.seo !== undefined ? { seo: seoFrom(input.seo) } : {}),
    ...(input.project !== undefined ? { project: projectFrom(input.project) } : {}),
    ...(input.brand !== undefined ? { brand: brandFrom(input.brand) } : {}),
  };
}

export function mediaReferences(draft: Pick<RevisionInput, 'project' | 'brand' | 'seo'>) {
  return [...new Set([draft.seo?.socialImageId, draft.brand?.logoId, draft.brand?.faviconId,
    draft.project?.showMedia ? draft.project.coverId : '', ...(draft.project?.showMedia ? draft.project.galleryIds : [])]
    .filter((value): value is string => Boolean(value)))];
}

export async function metadataBlockers(locals: StoreLocals, path: string, draft: RevisionInput) {
  const errors: string[] = [];
  const { project, seo } = draft;
  if (project) {
    if (!draft.description || !project.challenge || !project.solution || !project.role) errors.push(`${draft.title} needs a summary, challenge, solution, and NYCO’s role.`);
    if (project.kind === 'client' && project.showClient && !project.clientName) errors.push(`${draft.title} needs a client display name to show the client on its public page.`);
    if (project.showResults && (!project.results || !project.evidenceRef || project.kind === 'demo')) errors.push(`${draft.title} needs verified results and an evidence reference.`);
    if (project.kind === 'client' && (project.showClient || project.showMedia || project.showResults || project.liveUrl) && !project.permissionRef) {
      errors.push(`${draft.title} needs permission to show client details, images, results, or its live website.`);
    }
  }
  if (seo?.redirects.includes(project ? `/work/${project.slug}/` : path)) errors.push(`${draft.title} contains a redirect to itself.`);
  const assets = mediaReferences(draft);
  if (assets.length) {
    const approved = await database(locals).prepare(`SELECT count(*) AS count FROM media_assets
      WHERE archived_at IS NULL AND id IN (SELECT value FROM json_each(?))`).bind(JSON.stringify(assets)).first<{ count: number }>();
    if (approved?.count !== assets.length) errors.push(`${draft.title} references an image that is unavailable. Select an approved image.`);
  }
  return errors;
}
