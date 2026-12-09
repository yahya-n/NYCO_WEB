import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { submitInquiry } from '../../../lib/server/capture';
import { json, readBody, requireOrigin, responseFor } from '../../../lib/server/http';
import { dispatchInquiryMail } from '../../../lib/server/inquiry-mail';

export const POST: APIRoute = async ({ request, locals }) => {
  let receipt: Awaited<ReturnType<typeof submitInquiry>>;
  try {
    requireOrigin(request);
    const body = await readBody(request);
    receipt = await submitInquiry(locals, body, request.headers.get('idempotency-key') ?? '');
  } catch (error) {
    return responseFor(error, 'acceptance_unknown');
  }

  const { status, inquiryId } = receipt;
  try {
    locals.cfContext?.waitUntil(dispatchInquiryMail(env, inquiryId).catch(() => {
      console.warn('NYCO could not process a queued inquiry notification.');
    }));
  } catch {
    console.warn('NYCO could not schedule a queued inquiry notification.');
  }
  return json({ status }, status === 'accepted' ? 201 : 200);
};
