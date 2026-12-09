import { admin, data } from '../../../../lib/server/admin-http';
import { getInquiryRetention } from '../../../../lib/server/retention';

export const GET = admin(async ({ locals }) => data(await getInquiryRetention(locals)));
