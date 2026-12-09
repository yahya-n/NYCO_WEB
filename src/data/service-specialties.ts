interface Specialty {
  slug: string;
  parent: 'automation-ai' | 'software-products';
  label: string;
  title: string;
  description: string;
  example: string;
  steps: [string, string][];
  sections: { heading: string; paragraphs: string[] }[];
  questions?: [string, string][];
  closing: string;
}

export const serviceSpecialties: Specialty[] = [
  {
    slug: 'ai-workflows', parent: 'automation-ai', label: 'Agentic AI and AI workflows',
    title: 'AI workflows with human approval built in.',
    description: 'Summarize incoming requests, spot missing details, and prepare a response your team can review before sending.',
    example: 'From raw inquiry to reviewed draft',
    steps: [
      ['Source', 'An inquiry arrives about a change to an existing installation.'],
      ['Draft', 'The workflow extracts the key details and drafts a question about site access.'],
      ['Reviewer', 'The operations lead reviews the summary and approves or edits the reply.'],
      ['Fallback', 'Unusual requests go straight to the staff queue.'],
    ],
    sections: [
      { heading: 'Where AI workflows fit', paragraphs: ['Summarizing long messages, sorting inbound requests, finding gaps in intake, and preparing routine drafts.'] },
      { heading: 'Review checkpoints', paragraphs: ['Agree on the steps that need approval and show reviewers the source material alongside each draft.'] },
      { heading: 'Escalation and fallback', paragraphs: ['Give unusual requests a named owner and a manual path when the workflow is unavailable.'] },
    ],
    closing: 'Where could a reviewable draft save your team time?',
  },
  {
    slug: 'digital-products', parent: 'software-products', label: 'Digital products',
    title: 'Turn a repeatable service into a digital product.',
    description: 'Package a guide, template, or repeatable service into something customers can buy and use online.',
    example: 'A first release for a resource pack',
    steps: [
      ['Selection', 'A customer chooses a resource pack.'],
      ['Checkout', 'They see what’s included, complete payment, and get a receipt.'],
      ['Delivery', 'They receive access to the resource and a clear next step.'],
    ],
    sections: [
      { heading: 'Prototyping', paragraphs: ['Agree on one core deliverable and test the path from the product page to delivery.'] },
      { heading: 'Feedback', paragraphs: ['Use early buyer questions to decide which details, instructions, or steps need refinement.'] },
      { heading: 'Handover', paragraphs: ['Document how to update the product, resolve order problems, and manage the accounts it depends on.'] },
      { heading: 'The decision to expand', paragraphs: ['Plan a second product or a customer portal once the first release has enough buyer feedback.'] },
    ],
    closing: 'Ready to package what you already do?',
  },
  {
    slug: 'saas', parent: 'software-products', label: 'SaaS products and services',
    title: 'Subscription software built to run reliably.',
    description: 'Plan and build a first release with defined account access, subscription billing, and a clear support path.',
    example: 'Account, team access, and plan status',
    steps: [
      ['Account', 'A customer sets up a workspace for their operations team.'],
      ['Team access', 'Staff receive access to the tasks and records they need for their roles.'],
      ['Plan status', 'The workspace displays its current subscription and billing state.'],
    ],
    sections: [
      { heading: 'What to validate before launch', paragraphs: ['Test the core workflow, account boundaries, and permissions with realistic sample data.'] },
      { heading: 'How onboarding and billing connect', paragraphs: ['Define what users can do during signup, payment failures, upgrades, and cancellation.'] },
      { heading: 'What to plan for after rollout', paragraphs: ['Agree on monitoring, support, backups, and how new releases will reach existing accounts.'] },
    ],
    questions: [
      ['How are customer accounts separated?', 'The scope should define workspace boundaries and permissions, with tests for access across accounts.'],
      ['Who owns the code and infrastructure?', 'Ownership, account access, and handover are covered in the project scope.'],
      ['Can you connect our billing provider?', 'We review your provider’s subscription and payment events before proposing an integration.'],
    ],
    closing: 'Planning a subscription product?',
  },
];

export const specialtyPath = ({ parent, slug }: Specialty) => `/services/${parent}/${slug}/`;
