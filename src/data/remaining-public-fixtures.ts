import type { RevisionInput } from '../lib/server/models';

const faq = {
  id: 'faq',
  type: 'page',
  path: '/faq/',
  title: 'Frequently asked questions',
  description: 'Answers about choosing a NYCO service, preparing a project brief, and planning review and handover.',
  body: 'How we scope, build, and support websites, software, and automation for small businesses.',
  sections: [
    {
      heading: 'Choosing a service',
      paragraphs: [
        'Find the right starting point for what your business needs.',
        'How do I know which service fits my business?\nStart with the problem you want to fix. A website helps customers understand what you offer and contact you. Automation can reduce repeat work between tools. Custom software can help when your team needs a workflow your existing tools cannot support.',
        'Can I combine multiple services into one project?\nYes. A website, a form, and the workflow that handles incoming requests can be scoped together if they support the same business goal. We start by agreeing which parts need to ship together.',
        'What if I am not sure what I need yet?\nChoose “Not sure yet” on the inquiry form and describe the result you want. A short example of how the work happens today is enough to start a conversation.',
      ],
    },
    {
      heading: 'Preparing a project brief',
      paragraphs: [
        'Help us understand your goals from the first conversation.',
        'What should I include when I first get in touch?\nShare what your business does, what is slowing you down, and what a useful outcome would look like. Include links to public pages or name the tools you use when relevant. Keep passwords and sensitive customer information out of the form.',
        'Do I need to have all my text and images ready?\nRough notes, an existing brochure, or a list of your main services are enough for scoping. Before launch, agree who will prepare each piece of content and confirm permission to use it.',
      ],
    },
    {
      heading: 'Approval and handover',
      paragraphs: [
        'Agree scope, schedule, cost, and ownership.',
        'How are project schedule and cost determined?\nThe proposal reflects the work you want delivered, the systems it depends on, and the points where someone needs to review it. Agree on those details before the build begins.',
        'Who owns the finished work and accounts?\nYour project agreement sets out who owns the deliverables and who controls the domain, service accounts, and project files. Clarify those responsibilities before work starts.',
        'How do we review and approve work before launch?\nYou review the agreed pages or workflows against the scope. Feedback and launch approval should come from the person accountable for the project on your side.',
      ],
    },
    {
      heading: 'Support',
      paragraphs: [
        'Keep your website or workflow dependable after launch.',
        'What happens after my project launches?\nThe handover should show the people responsible for everyday changes how to use the site or workflow. Agree on upkeep, support, and access responsibilities as part of the project.',
        'Can we request updates or new features later?\nYes. Share what has changed and what the new feature needs to do. The existing scope and systems help determine what can be updated and what needs a new proposal.',
      ],
    },
  ],
} satisfies RevisionInput & { id: string; type: 'page'; path: string };

const terms = {
  id: 'terms',
  type: 'legal',
  path: '/terms/',
  title: 'Terms of use',
  description: 'Terms for using the NYCO website.',
  body: 'These draft terms cover using the NYCO website and sending a project inquiry.',
  sections: [
    { heading: 'Using the website', paragraphs: ['The website describes NYCO’s services and provides guidance for planning a project. Use the Contact page to confirm details such as project scope, availability, and pricing.'] },
    { heading: 'Sending an inquiry', paragraphs: ['Provide accurate contact information and a description of the work you want to discuss. Keep passwords and sensitive customer information out of your submission. A project begins after the parties agree on its scope and terms.'] },
    { heading: 'Using website material', paragraphs: ['Contact NYCO before reusing its branding or publishing its original website material. Separate permissions may apply to material credited to another rights holder.'] },
    { heading: 'External links and questions', paragraphs: ['External resources may have their own terms and privacy policies. For a question about this website, use the Contact page. The Privacy policy describes how inquiry information is handled.'] },
  ],
} satisfies RevisionInput & { id: string; type: 'legal'; path: string };

export const remainingPublicRecords = [faq, terms];
