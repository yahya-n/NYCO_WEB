import type { BrandFields, ProjectFields, SeoFields } from '../../data/content-metadata';
import type { PageComposition } from '../../data/page-compositions';

export const fieldNames = ['name', 'email', 'intent', 'service', 'description', 'company'] as const;
export type Field = typeof fieldNames[number];
export type InquiryStatus = 'new' | 'in_progress' | 'closed';
export type NotificationStatus = 'queued' | 'leased' | 'provider_accepted' | 'retry_wait' | 'failed' | 'unknown';
export type ContentType = 'page' | 'service' | 'article' | 'legal' | 'form_settings';
export type Section = { heading: string; paragraphs: string[] };
export type Choice = { code: string; label: string };

export const serviceCatalog: Choice[] = [
  { code: 'websites', label: 'Business websites' },
  { code: 'automation-ai', label: 'Automation & AI workflows' },
  { code: 'software-products', label: 'Custom software & products' },
  { code: 'consulting-integrations', label: 'Consulting & integrations' },
  { code: 'not-sure', label: 'Not sure yet' },
];

export interface FormConfigInput {
  enabled: boolean;
  showCompany: boolean;
  labels: Record<Field, string>;
  help: Record<Field, string>;
  confirmation: string;
  serviceCodes: string[];
  fallbackEmail?: string;
  submitLabel?: string;
  formNote?: string;
  privacyNote?: string;
}

export interface PublicForm extends Omit<FormConfigInput, 'serviceCodes'> {
  configRevision: string;
  releaseGeneration: number | null;
  services: Choice[];
}

export const defaultForm: FormConfigInput = {
  enabled: false,
  showCompany: true,
  labels: {
    name: 'Name', email: 'Email', intent: 'What brings you here?', service: 'Service',
    description: 'Project description', company: 'Company',
  },
  help: {
    name: '', email: '', intent: '', service: '', company: '',
    description: 'Tell us what you want to achieve. Please leave out passwords and other sensitive details.',
  },
  confirmation: 'Thanks for getting in touch. Your inquiry is in our inbox.',
  serviceCodes: serviceCatalog.map(service => service.code),
};

export interface RevisionInput {
  title: string;
  description: string;
  body: string;
  sections: Section[];
  config?: FormConfigInput;
  legal?: LegalMetadata;
  composition?: PageComposition;
  seo?: SeoFields;
  project?: ProjectFields;
  brand?: BrandFields;
}

export interface LegalMetadata {
  effectiveDate: string;
  contactEmail: string;
  retentionDays?: number;
  retentionPolicyRef?: string;
  processors?: { name: string; purpose: string }[];
}

export interface RevisionApproval {
  reference: string;
  approvedAt: string;
  previewOnly?: true;
}

export type ApprovalStatus = 'unreviewed' | 'approved' | 'synthetic' | 'withdrawn';

export interface Revision extends RevisionInput {
  id: string;
  savedAt: string;
  type: ContentType;
  path: string;
  version: number;
  approval: RevisionApproval | null;
  approvalStatus: ApprovalStatus;
}

export interface ContentRecord {
  id: string;
  type: ContentType;
  path: string;
  version: number;
  draft: Revision;
  draftRevoked: boolean;
  published: Revision | null;
  publishedRevoked: boolean;
}

export interface PublicPage extends Omit<RevisionInput, 'config' | 'legal'> {
  releaseGeneration: number;
  type: ContentType;
  path: string;
  sourcePath?: string;
  publishedAt: string;
  legal?: Omit<LegalMetadata, 'retentionPolicyRef'>;
}

export interface InquiryInput {
  name: string;
  email: string;
  intent: 'project' | 'consultation';
  service: string;
  description: string;
  company?: string;
}

export interface InquiryRecord extends InquiryInput {
  id: string;
  serviceLabel: string;
  createdAt: string;
  status: InquiryStatus;
  version: number;
  notificationStatus: NotificationStatus;
  deleteDueAt: string | null;
  retentionPolicyRef: string | null;
  retentionExtensionDays: number | null;
}
