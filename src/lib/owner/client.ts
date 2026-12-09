export type OwnerResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; unknown?: boolean; fieldErrors?: Record<string, string> };

export function setStatus(output: HTMLElement, text: string, error = false) {
  output.dataset.kind = error ? 'error' : 'status';
  output.textContent = text;
}

const messages: Record<string, string> = {
  invalid_request: 'Check the fields and try again.',
  invalid_fields: 'Check the fields and try again.',
  invalid_content: 'Check the content and try again.',
  invalid_config: 'Check the form settings and try again.',
  version_conflict: 'This item changed in another session. Keep this tab open to compare your edits, then reload the current version in a new tab.',
  conflict: 'The workspace changed. Reload the latest version and review your changes.',
  precondition_failed: 'This item changed in another session. Keep this tab open to compare your edits, then reload the current version in a new tab.',
  not_found: 'This item is no longer available.',
  unauthorized: 'Your owner session has expired. Sign in again and reopen the workspace.',
  owner_required: 'Your owner session has expired. Sign in again in a new tab to preserve these edits.',
  forbidden: 'Your session does not allow this change. Sign in again and review your access.',
  csrf_required: 'Your session could not be verified. Reopen the workspace to continue.',
  csrf_denied: 'Your session could not be verified. Reopen the workspace in a new tab to preserve these edits.',
  origin_denied: 'This change must come from the owner workspace. Open it directly and try again.',
  release_changed: 'The candidate or active release changed. Run a new review before publishing.',
  release_blocked: 'Review the remaining publication requirements before applying changes.',
  revision_missing: 'The saved revision is no longer available.',
  revision_already_approved: 'Approval is already recorded for this revision. Reload to see its reference.',
  approval_ineligible: 'This revision cannot be approved. Reload to see its current status.',
  approval_blocked: 'Resolve the revision approval requirements before retrying.',
  invalid_revision_approval: 'Confirm the saved revision and enter an approval reference.',
  invalid_composition: 'Review the controlled page sections and their links.',
  invalid_legal_date: 'Enter a valid effective date.',
  invalid_legal_contact: 'Enter a public email address for policy questions.',
  invalid_legal_reference: 'Use the configured retention policy reference.',
  invalid_legal_retention: 'Enter a retention period from 1 to 3,650 days.',
  invalid_legal_processor: 'Review the processor names and purposes.',
  invalid_fallback_email: 'Enter a valid public fallback email address.',
  retention_unapproved: 'Deletion requires an approved retention policy.',
  slug_in_use: 'This article address is already in use. Choose a different address.',
  invalid_article_slug: 'Enter an address using lowercase letters, numbers and hyphens.',
  invalid_project_slug: 'Use lowercase letters, numbers and hyphens in the project slug.',
  invalid_project: 'Check the project type, primary service, and display order.',
  media_storage_full: 'The private media quota is full. Connect Cloudinary to make more room for new uploads.',
  invalid_title: 'Enter a heading between 1 and 150 characters.',
  invalid_description: 'Keep the summary under 320 characters.',
  invalid_body: 'Keep the introduction under 8,000 characters.',
  invalid_sections: 'A draft can contain up to 25 sections.',
  invalid_section: 'Each section may contain up to 12 paragraphs.',
  invalid_heading: 'Enter a heading up to 150 characters for each section.',
  invalid_paragraph: 'Keep individual paragraphs under 3,000 characters.',
  invalid_label: 'Enter a label up to 80 characters for each Contact field.',
  invalid_help: 'Keep the help text for each Contact field under 240 characters.',
  invalid_confirmation: 'Enter a confirmation message up to 500 characters.',
  invalid_service_choices: 'Choose from the available service options and try again.',
  invalid_release: 'Select up to 20 distinct revisions to review.',
  release_conflict: 'The active release changed. Reload this page and run a new review.',
  confirm_fallback: 'Confirm the fallback email is ready before changing form availability.',
  retention_policy_required: 'Deletion requires an approved retention policy.',
  notification_active: 'A notification is still being processed. Reload the inquiry to review its state before retrying deletion.',
  extension_unavailable: 'This inquiry is outside the extension window. Reload the retention review.',
  retention_extension_conflict: 'The retention schedule changed. Reload before requesting an extension.',
  invalid_retention_extension: 'Check the extension length, reason and approval reference.',
  deletion_conflict: 'This inquiry could not be deleted in its current state. Reload the inquiry and review its notification status.',
  operation_conflict: 'The previous attempt did not match this change. Check the current saved state before continuing.',
};

export function ownerError(code: string, unknown = false) {
  return unknown
    ? 'We couldn’t confirm the change. Retry with the same values to reconcile this attempt, or check the latest saved state in a new tab.'
    : messages[code] || 'The workspace could not apply this change. Review the fields and try again.';
}

type Pending = { signature: string; id: string };

export function ownerMutation<T>(csrf: string, existingOperationId?: string) {
  let pending: Pending | undefined;
  return async (path: string, method: 'PATCH' | 'POST' | 'DELETE', payload: unknown, version?: string): Promise<OwnerResult<T>> => {
    const body = JSON.stringify(payload);
    const signature = JSON.stringify([path, method, body, version]);
    if (pending && pending.signature !== signature) {
      return { ok: false, code: 'unresolved_attempt', unknown: true };
    }
    pending ??= { signature, id: existingOperationId ?? crypto.randomUUID() };
    const headers = new Headers({
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrf,
      'Idempotency-Key': pending.id,
    });
    if (version) headers.set('If-Match', version);
    try {
      const response = await fetch(path, { method, body, headers, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20000) });
      const received: unknown = await response.json().catch(() => undefined);
      const result = received && typeof received === 'object'
        ? received as { data?: T; code?: string; fieldErrors?: Record<string, string> }
        : undefined;
      if (response.ok && result?.data !== undefined) {
        pending = undefined;
        return { ok: true, data: result.data };
      }
      if (response.status >= 500 || response.ok) {
        return { ok: false, code: result?.code ?? 'write_unknown', unknown: true };
      }
      const code = result?.code ?? ({
        401: 'unauthorized',
        403: 'forbidden',
        404: 'not_found',
        412: 'precondition_failed',
      } as Record<number, string>)[response.status] ?? 'request_failed';
      pending = undefined;
      return { ok: false, code, fieldErrors: result?.fieldErrors };
    } catch {
      return { ok: false, code: 'network', unknown: true };
    }
  };
}

export function trackDraft(form: HTMLFormElement, status: HTMLElement) {
  let dirty = false;
  const markDirty = () => {
    if (!dirty) setStatus(status, 'Unsaved changes');
    dirty = true;
  };
  form.addEventListener('input', markDirty);
  form.addEventListener('change', markDirty);
  window.addEventListener('beforeunload', event => {
    if (!dirty) return;
    event.preventDefault();
  });
  return { markDirty, clean: () => { dirty = false; } };
}
