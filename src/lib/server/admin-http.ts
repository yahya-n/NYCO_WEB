import type { APIRoute } from 'astro';
import { json, requireOwner, responseFor } from './http';

export function admin(handler: APIRoute, writing = false): APIRoute {
  return async context => {
    try {
      requireOwner(context, writing);
      return await handler(context);
    } catch (error) {
      return responseFor(error, writing ? 'operation_unknown' : 'unavailable');
    }
  };
}

export const data = (payload: unknown, status = 200) => json({ data: payload }, status);
