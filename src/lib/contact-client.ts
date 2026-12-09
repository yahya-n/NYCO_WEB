import type { InquiryInput, PublicForm, Field } from './server/models';

type AttemptConfig = PublicForm & { attempt?: string };
type Attempt = {
  token: string;
  configRevision: string;
  inquiry: InquiryInput;
  confirmation: string;
};
type Failure = { code?: string; fieldErrors?: Partial<Record<Field, string>>; status?: string };

const form = document.querySelector<HTMLFormElement>('#inquiry-form');

if (form && form.dataset.templatePreview !== 'yes') initialize(form);

function initialize(form: HTMLFormElement) {
  const submit = document.querySelector<HTMLButtonElement>('#send-inquiry')!;
  const reset = document.querySelector<HTMLButtonElement>('#reset-attempt')!;
  const fields = document.querySelector<HTMLFieldSetElement>('#form-fields')!;
  const summary = document.querySelector<HTMLElement>('#form-issues')!;
  const links = document.querySelector<HTMLUListElement>('#form-issue-links')!;
  const status = document.querySelector<HTMLElement>('#contact-status')!;
  const success = document.querySelector<HTMLElement>('#inquiry-success')!;
  const unavailable = document.querySelector<HTMLElement>('#contact-unavailable')!;
  let busy = false;
  let unresolved: Attempt | undefined;
  let revision = form.dataset.revision!;
  let submitLabel = form.dataset.submitLabel || 'Send inquiry';

  function message(text: string, focus = true) {
    status.textContent = text;
    if (text && focus) status.focus();
  }

  function issues(errors: Failure['fieldErrors'] = {}) {
    links.replaceChildren();
    for (const field of ['name', 'email', 'company', 'intent', 'service', 'description'] as const) {
      const control = document.getElementById(`field-${field}`)!;
      const error = document.getElementById(`error-${field}`)!;
      const detail = errors[field];
      error.textContent = detail ?? '';
      if (!detail) {
        control.removeAttribute('aria-invalid');
        continue;
      }
      control.setAttribute('aria-invalid', 'true');
      const row = document.createElement('li');
      const link = document.createElement('a');
      link.href = `#${control.id}`;
      link.textContent = detail;
      link.addEventListener('click', event => {
        event.preventDefault();
        (control.querySelector<HTMLInputElement>('input:checked, input') ?? control).focus();
      });
      row.append(link);
      links.append(row);
    }
    summary.hidden = links.childElementCount === 0;
    if (!summary.hidden) summary.focus();
  }

  function apply(config: AttemptConfig) {
    revision = config.configRevision;
    submitLabel = config.submitLabel || 'Send inquiry';
    document.getElementById('contact-form-note')!.textContent = config.formNote ?? '';
    document.getElementById('contact-privacy-note')!.textContent = config.privacyNote || 'Read how we handle your details in our';
    if (!config.enabled) {
      unavailable.hidden = false;
      form.hidden = true;
      message('');
      unavailable.setAttribute('tabindex', '-1');
      unavailable.focus();
      return false;
    }

    const companyGroup = document.getElementById('company-group')!;
    const company = document.querySelector<HTMLInputElement>('#field-company')!;
    companyGroup.hidden = !config.showCompany;
    company.disabled = !config.showCompany;
    if (!config.showCompany) company.value = '';

    for (const label of form.querySelectorAll<HTMLElement>('[data-label]')) {
      const name = label.dataset.label as Field;
      label.textContent = config.labels[name];
      document.getElementById(`help-${name}`)!.textContent = config.help[name];
    }

    const currentService = new FormData(form).get('service');
    const service = config.services.some(choice => choice.code === currentService) ? currentService : 'not-sure';
    const options = config.services.map(choice => {
      const label = document.createElement('label');
      const radio = document.createElement('input');
      const text = document.createElement('span');
      radio.type = 'radio';
      radio.name = 'service';
      radio.value = choice.code;
      radio.checked = service === choice.code;
      radio.required = true;
      text.textContent = choice.label;
      label.append(radio, text);
      return label;
    });
    document.getElementById('service-options')!.replaceChildren(...options);
    return true;
  }

  async function getConfig() {
    const response = await fetch('/api/v1/inquiry-config', {
      cache: 'no-store', signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error('Config unavailable');
    const config = await response.json() as AttemptConfig | null;
    if (!config || typeof config.enabled !== 'boolean' || typeof config.configRevision !== 'string') {
      throw new Error('Invalid form configuration');
    }
    return config;
  }

  function readInput(): InquiryInput | null {
    const data = new FormData(form);
    const value = (name: Field) => String(data.get(name) ?? '').trim();
    const name = value('name');
    const email = value('email');
    const description = value('description');
    const company = value('company');
    const intent = value('intent');
    const service = value('service');
    const errors: Failure['fieldErrors'] = {};
    if (!name || [...name].length > 100) errors.name = 'Enter a name of up to 100 characters.';
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email)) {
      errors.email = 'Enter an email address such as you@example.com.';
    }
    if (company && [...company].length > 150) errors.company = 'Enter a company name of up to 150 characters.';
    if (intent !== 'project' && intent !== 'consultation') errors.intent = 'Choose project or consultation.';
    if (!service) errors.service = 'Choose a service.';
    const descriptionLength = [...description].length;
    if (descriptionLength < 20 || descriptionLength > 3000) {
      errors.description = 'Describe what you need in 20 to 3,000 characters.';
    }
    if (Object.keys(errors).length) {
      issues(errors);
      return null;
    }
    return { name, email, intent: intent as InquiryInput['intent'], service, description, ...(company ? { company } : {}) };
  }

  function markUnresolved(attempt: Attempt, canRetry = true) {
    unresolved = attempt;
    fields.disabled = true;
    reset.hidden = false;
    submit.disabled = !canRetry;
    message(canRetry
      ? 'We couldn’t confirm receipt. Retry the same inquiry, or reach out by email and mention the earlier attempt.'
      : 'We couldn’t confirm the earlier inquiry. Email us and mention the earlier attempt, or explicitly start a new one.');
  }

  async function send(attempt: Attempt, retry: boolean) {
    let result: Failure;
    let response: Response;
    try {
      response = await fetch('/api/v1/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': attempt.token },
        body: JSON.stringify({ configRevision: attempt.configRevision, inquiry: attempt.inquiry }),
        signal: AbortSignal.timeout(12000),
      });
      const body = await response.json() as Failure | null;
      if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Invalid response');
      result = body;
    } catch {
      markUnresolved(attempt);
      return;
    }

    if ((response.status === 201 && result.status === 'accepted') ||
        (response.status === 200 && result.status === 'accepted_replay')) {
      unresolved = undefined;
      fields.disabled = false;
      form.reset();
      form.hidden = true;
      message('');
      document.getElementById('inquiry-confirmation')!.textContent = attempt.confirmation;
      success.hidden = false;
      success.focus();
      return;
    }

    const { code } = result;
    if (retry) {
      markUnresolved(attempt, code !== 'attempt_expired' && code !== 'attempt_conflict');
      return;
    }
    if (code === 'config_changed' || code === 'form_closed') {
      try {
        if (apply(await getConfig())) {
          message('The form settings changed. Review the current fields and choices, then send again.');
        }
      } catch {
        message('The form settings changed and couldn’t be refreshed. Please try again or email us.');
      }
    } else if (code === 'invalid_fields') {
      message('');
      issues(result.fieldErrors);
      if (summary.hidden) message('Review the required fields and try again.');
    } else if (code === 'rate_limited') {
      message('Too many attempts. Wait a few minutes before trying again, or reach out by email.');
    } else if (code === 'challenge_required' || code === 'not_accepted' ||
        code === 'invalid_request' || code === 'too_large' || code === 'unsupported_media') {
      message('Your inquiry couldn’t be sent. Review your details and try again, or reach out by email.');
    } else {
      markUnresolved(attempt, code !== 'attempt_expired' && code !== 'attempt_conflict');
    }
  }

  submit.disabled = false;
  document.getElementById('form-js-fallback')!.hidden = true;
  reset.addEventListener('click', () => {
    if (busy || !unresolved) return;
    unresolved = undefined;
    fields.disabled = false;
    submit.disabled = false;
    reset.hidden = true;
    submit.textContent = submitLabel;
    message('The earlier inquiry may have been received. Review your details before you send a new inquiry.');
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || submit.disabled) return;
    issues();
    message('');
    const inquiry = unresolved ? null : readInput();
    if (!unresolved && !inquiry) return;
    busy = true;
    submit.setAttribute('aria-disabled', 'true');
    submit.textContent = 'Sending…';
    message('Sending your inquiry…', false);
    try {
      if (unresolved) {
        await send(unresolved, true);
        return;
      }

      const config = await getConfig();
      if (!config.enabled || config.configRevision !== revision) {
        if (apply(config)) message('The form settings changed. Review the current fields and choices, then send again.');
        return;
      }
      if (!config.attempt) throw new Error('Attempt unavailable');
      await send({ token: config.attempt, configRevision: revision, inquiry: inquiry!, confirmation: config.confirmation }, false);
    } catch {
      message('The form is temporarily unavailable. Try again or reach out by email.');
    } finally {
      busy = false;
      submit.removeAttribute('aria-disabled');
      submit.textContent = unresolved ? 'Retry the same inquiry' : submitLabel;
    }
  });
}
