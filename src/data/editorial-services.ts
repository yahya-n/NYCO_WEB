export type Service = {
  slug: string;
  title: string;
  headline: string;
  description: string;
  exampleTitle: string;
  example: { label: string; value: string; detail: string }[];
  offeringsTitle: string;
  offerings: { title: string; description: string; checks?: string[] }[];
  questions: { question: string; answer: string }[];
  caveat: string;
  closing: string;
};

export const editorialServices = [
  {
    slug: 'websites',
    title: 'Business websites',
    headline: 'Make it easy for customers to find you and take the next step.',
    description: 'We design clear, responsive websites for small businesses. Scope a focused landing page, a full company site, or an online store around the questions customers ask before they decide.',
    offeringsTitle: 'Choose the right size for how you sell',
    offerings: [
      { title: 'Landing page', description: 'A focused page for one service, local area, or offer.', checks: ['A clear service summary', 'One direct contact action', 'Useful local information'] },
      { title: 'Company site', description: 'A multi-page site for a business with several services or audiences.', checks: ['Dedicated service pages', 'A structure for your own examples', 'Team, hours, and location details'] },
      { title: 'Online store', description: 'A storefront scoped around how customers choose, pay, and receive what you sell.', checks: ['A useful product catalogue', 'Scoped checkout and delivery options', 'Clear order information'] },
    ],
    exampleTitle: 'Built for clear buying decisions',
    example: [
      { label: 'Discover', value: 'Find the right service', detail: 'A customer checks whether the business serves their area.' },
      { label: 'Decide', value: 'See what is included', detail: 'A service page explains the offer and answers common questions.' },
      { label: 'Act', value: 'Request an estimate', detail: 'One clear action starts a conversation with the business.' },
    ],
    questions: [
      { question: 'What should I bring to the first conversation?', answer: 'Share your current website if you have one, the customers you want to reach, and the action you want them to take. A rough outline is enough to begin.' },
      { question: 'Can my team update the website?', answer: 'We agree which content your team needs to edit and choose an editing setup that fits those responsibilities.' },
      { question: 'What goes into launch preparation?', answer: 'We agree what to check on desktop and mobile, prepare approved content and redirects, and define who manages the domain and hosting.' },
    ],
    caveat: 'Content, editing, hosting, checkout, and ongoing maintenance are agreed during discovery.',
    closing: 'Planning a new website?',
  },
  {
    slug: 'automation-ai',
    title: 'AI & business automation',
    headline: 'Stop copying the same job details between tools.',
    description: 'Connect intake, scheduling, and record keeping so routine handoffs can happen in one workflow, with a clear owner when something needs attention.',
    offeringsTitle: 'Where automation fits',
    offerings: [
      { title: 'Business process automation', description: 'Use explicit rules to move routine information between compatible tools and surface exceptions when a step cannot be completed.' },
      { title: 'AI workflows with human review', description: 'Explore summarising requests, spotting missing information, and preparing a staff-reviewed draft before any customer-facing action.' },
      { title: 'Workflow handover', description: 'Agree who owns the workflow, how staff check progress, and who receives an alert when a handoff needs intervention.' },
    ],
    exampleTitle: 'One job, connected end to end',
    example: [
      { label: 'Request', value: 'Website inquiry arrives', detail: 'The intake details are recorded for the operations team.' },
      { label: 'Review', value: 'Staff confirm the scope', detail: 'A staff member checks the estimate and missing details.' },
      { label: 'Assignment', value: 'A crew and slot are set', detail: 'The field schedule receives the approved job.' },
      { label: 'Record update', value: 'Job status is synced', detail: 'Unresolved exceptions go to the office manager.' },
    ],
    questions: [
      { question: 'Can we keep the tools our team uses today?', answer: 'We start with your existing tools and check what their APIs, permissions, and account plans allow before proposing a connection.' },
      { question: 'When should we use AI in a workflow?', answer: 'It can help with open-ended inputs such as long messages. Choose ordinary rules for predictable decisions and give a person responsibility for reviewing uncertain outputs.' },
    ],
    caveat: 'Tool access, channel consent, provider costs, and the feasibility of each integration are reviewed as part of scope.',
    closing: 'Have a repeated task in mind?',
  },
  {
    slug: 'software-products',
    title: 'Software & digital products',
    headline: 'Give a useful idea a focused first release.',
    description: 'We help scope and build internal tools, web applications, and digital products around a real workflow your team or customers need to complete.',
    offeringsTitle: 'What we build',
    offerings: [
      { title: 'Custom software and web apps', description: 'Job trackers, approval queues, and customer portals designed around the steps your team already understands.' },
      { title: 'Digital products', description: 'Turn a resource or repeatable service into a product with a clear purchase or delivery journey.' },
      { title: 'SaaS products and services', description: 'Scope account boundaries, onboarding, and billing around an initial use case with clear ongoing responsibilities.' },
      { title: 'Handover', description: 'Agree access, maintenance, and the documentation your team needs to run the product.' },
    ],
    exampleTitle: 'One record per job',
    example: [
      { label: 'Owner', value: 'Operations lead', detail: 'One team member is responsible for the next step.' },
      { label: 'Status', value: 'Ready for assignment', detail: 'The approved estimate and scope are on the same record.' },
      { label: 'Context', value: 'Access notes confirmed', detail: 'The field team can see what it needs before arriving.' },
    ],
    questions: [
      { question: 'How do we decide what goes in the first release?', answer: 'Choose one workflow and the people it must serve. Agree how you will check that it works before adding other roles or features.' },
      { question: 'Can the product use accounts or payments?', answer: 'Those can be scoped after reviewing data access, provider requirements, and operating costs. We define the associated checks before implementation.' },
    ],
    caveat: 'Authentication, billing, sensitive data, and tenant isolation each need their own scoped requirements and checks.',
    closing: 'What should your first release do?',
  },
  {
    slug: 'consulting-integrations',
    title: 'Consulting & integrations',
    headline: 'Make your next technical decision with a clearer plan.',
    description: 'Understand where your existing systems are getting in the way, what can be connected, and which changes are worth doing first.',
    offeringsTitle: 'What a review can cover',
    offerings: [
      { title: 'Workflow and systems review', description: 'Map the relevant tools, people, and manual steps to identify where information or responsibility gets lost.' },
      { title: 'Integration planning', description: 'Check what the tools support, what access is needed, and how the connection should handle gaps and errors.' },
      { title: 'Priorities and next steps', description: 'Compare feasible options and leave with a practical brief for the work you decide to take on.' },
    ],
    exampleTitle: 'From a recurring problem to a scoped next step',
    example: [
      { label: 'Map', value: 'Where information moves', detail: 'Identify each point where staff re-enter customer details.' },
      { label: 'Check', value: 'What systems allow', detail: 'Review available integrations and necessary access.' },
      { label: 'Decide', value: 'Which change comes first', detail: 'Agree a bounded improvement, its owner, and a check for completion.' },
    ],
    questions: [
      { question: 'Can we start with just a review?', answer: 'Yes. A consultation can end with options and a scoped brief your team can review before deciding whether to build.' },
      { question: 'Do we need to share credentials to begin?', answer: 'Start with a description of your tools and an example of the workflow. Agree the minimum access needed for any deeper review.' },
    ],
    caveat: 'Review depth and access are agreed up front. Recommendations depend on the systems and constraints you bring to discovery.',
    closing: 'Talk through the decision first.',
  },
] satisfies Service[];
