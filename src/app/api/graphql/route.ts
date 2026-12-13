import { createYoga } from 'graphql-yoga';
import { isBrowserNavigation, renderAltairPage } from '@/graphql/altair';
import { protections } from '@/graphql/armor';
import { refuseCrossSite } from '@/graphql/csrf';
import { createContext } from '@/graphql/context';
import { maskedErrors } from '@/graphql/errors';
import { REQUEST_BODY_MAX_BYTES } from '@/graphql/limits';
import { schema } from '@/graphql/schema';
import { RateLimited } from '@/lib/errors';
import { clientAddress } from '@/lib/client-address';
import { assertUnderClientLimit } from '@/modules/support';

// Every deploy, staging included, runs at NODE_ENV=production; local
// development is the one place that does not.
const production = process.env.NODE_ENV === 'production';

const yoga = createYoga({
  schema,
  graphqlEndpoint: '/api/graphql',
  context: ({ request, params }) => createContext({ request, params }),
  fetchAPI: { Response },
  plugins: protections({ production }),
  // Each service error leaves with its code; anything else leaves masked.
  maskedErrors,
  // The IDE is Altair, served by `handle` before Yoga sees the request.
  graphiql: false,
  // Yoga's default reflects any Origin and allows credentials. The client is
  // same-origin, so no other origin gets a grant, a sibling preview included.
  cors: false,
  maxRequestBodySize: REQUEST_BODY_MAX_BYTES,
});

// The route has no params, so Yoga is handed no server context of Next's.
async function handle(request: Request): Promise<Response> {
  if (!production && isBrowserNavigation(request)) {
    return new Response(await renderAltairPage(request), {
      headers: { 'content-type': 'text/html; charset=utf-8' },
    });
  }
  const refusal = refuseCrossSite(request);
  if (refusal) return refusal;
  // The route is outside the proxy's matcher, so it limits itself; before Yoga reads the body.
  try {
    await assertUnderClientLimit('graphql', clientAddress(request.headers));
  } catch (error) {
    if (!(error instanceof RateLimited)) throw error;
    return Response.json(
      { errors: [{ message: error.message, extensions: { code: 'RATE_LIMITED' } }] },
      { status: 429, headers: { 'Retry-After': String(error.retryAfterSeconds) } },
    );
  }
  return yoga.handleRequest(request, {});
}

export { handle as GET, handle as POST };
