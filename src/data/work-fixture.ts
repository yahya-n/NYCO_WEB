import type { PublicPage } from '../lib/server/models';

export const workIndex = {
  id: 'work',
  type: 'page' as const,
  path: '/work/',
  title: 'Work',
  description: 'See how a small business can connect its quote requests, approvals, and dispatch calendar.',
  body: 'Illustrative examples of how websites, software, and automation can support day-to-day work in a small business.',
  sections: [],
};

export const workCase = {
  id: 'work-quote-to-job',
  type: 'page' as const,
  path: '/work/from-quote-request-to-scheduled-job/',
  title: 'From quote request to scheduled job',
  description: 'An illustrative quote-to-job workflow with a clear staff review point before any work is scheduled.',
  body: 'See how an incoming quote request can move through a draft, staff review, customer approval, and crew scheduling without re-entering the same details.',
  sections: [
    {
      heading: 'Original problem',
      paragraphs: ['In this example, requests arrive through a website form. Estimates live in a spreadsheet, and dispatch uses a separate calendar. Staff have to copy the same contact and job details into each tool, then follow up when a request leaves out something the field team needs.'],
    },
    {
      heading: 'Proposed workflow',
      paragraphs: ['The form creates one editable request record. The workflow checks for required information, flags missing details, and gives the reviewer a place to correct the draft. After the customer approves the reviewed estimate, the confirmed information can be used to schedule the job.'],
    },
    {
      heading: 'Review point',
      paragraphs: ['A named staff member resolves the missing site access hours and approves the draft before the estimate is sent. The schedule is updated only after the customer accepts the estimate and the crew has a suitable slot.'],
    },
    {
      heading: 'Measures to track after launch',
      paragraphs: [
        'Time between receiving a complete request and sending a quote.',
        'Requests returned to staff because required information was missing.',
        'Manual re-entry steps between intake and scheduling.',
        'Jobs rescheduled because of incomplete intake notes.',
      ],
    },
  ],
};

export function selectWorkRelease(pages: readonly PublicPage[]) {
  const index = pages.find(page => page.type === 'page' && page.path === workIndex.path);
  const example = pages.find(page => page.type === 'page' && page.path === workCase.path);
  return index && example && index.releaseGeneration === example.releaseGeneration ? { index, example } : null;
}

export function publishedProjects(pages: readonly PublicPage[]) {
  return pages.filter(page => page.project).sort((first, second) =>
    Number(Boolean(second.project?.featured)) - Number(Boolean(first.project?.featured))
    || (first.project?.sortOrder ?? 0) - (second.project?.sortOrder ?? 0)
    || first.title.localeCompare(second.title));
}
