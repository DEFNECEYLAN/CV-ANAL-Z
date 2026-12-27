# Navigation performance and cache boundaries

API responses retain `Cache-Control: no-store`; HTTP/CDN/shared server caching is unchanged. No authorization decision is made from cached data.

The frontend keeps at most 32 allowlisted responses in the current browser tab's memory. Nothing is written to persistent storage except an opaque invalidation signal. Public `/jobs` results live for 30 seconds. Selected candidate/recruiter list and summary results live for 15 seconds, only after `/auth/me` verifies the account and role. Private reuse stops after 60 seconds without identity verification. Navigation rechecks an identity older than 45 seconds. Authentication itself, notifications, exam content/answers, messages and record details always use the server.

Previously loaded primary lists may paint an in-memory snapshot up to 60 seconds old while the effect retrieves current data when the normal TTL has expired. Explicit refresh buttons bypass cached results. Profile and job editing forms explicitly request fresh data. Browser reload removes all response caches.

Mutations invalidate reads before and after the network request, including failures. A generation check prevents earlier in-flight responses from repopulating a later cache. Reads during a write cannot populate the cache. Responses are cloned so UI edits cannot mutate a cached copy. Identity changes and 401/403 responses discard private cache ownership. Logout/password/login changes notify other tabs; affected workspaces hide the previous account and verify the current session. Ordinary cross-tab data changes invalidate memory without discarding unsaved forms. Focus/back-forward restoration invalidates cached data and rechecks identity in the background without unmounting unchanged-account forms.

PostgreSQL startup validation still checks all mapped tables and the same required columns. One read-only `information_schema` query replaces repeated reflection queries. No schema writes, connection-limit increases, plan changes or security-check removals are involved. SQLite keeps its existing inspection path.

Regression coverage includes TTL and explicit refresh, account isolation, missing authorization, concurrent writes/reads, late responses, cross-tab logout, unsaved forms on focus, and schema rejection for missing tables/columns. Full application flows are tested separately. First-request latency can still include serverless activation, TLS/network costs and database activation; browser-cache gains do not imply that these costs disappear.
