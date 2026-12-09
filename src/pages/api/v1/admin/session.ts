import { admin, data } from '../../../../lib/server/admin-http';

export const GET = admin(() => data({ role: 'owner', authenticated: true }));
