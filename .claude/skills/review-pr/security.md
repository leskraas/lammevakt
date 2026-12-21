# Security review

The security reviewer for `review-pr` and the factory's `review`. It reads the
diff given by the diff command (`git diff origin/<base>...HEAD`, or the range
the review names), never only the latest commit, so it works on any range. It
replaces the built-in `security-review`, which cannot take a range or a PR's
base.

Read the diff, then the code each changed line reaches: the handler that
calls it, the query it builds, the place its output is rendered. For each
item below that the diff touches, decide whether the change opens a hole a
caller could use. Skip an item the diff does not touch.

1. **Authorization and ownership.** Every new or changed read and write checks
   who calls it, and that the record belongs to them or their organisation
   (no IDOR: an id from the request is never trusted on its own). A check moved
   or removed counts even when tests pass.
2. **Unauthenticated surface.** A new route, action, webhook or tool is behind
   the app's auth, or the diff says why it is public and limits what it does.
3. **Injection.** SQL built from strings, shell commands with request data,
   HTML from user data without escaping (`dangerouslySetInnerHTML`, `innerHTML`,
   `v-html`), and paths built from input.
4. **Secrets.** No key, token, password or connection string in code, tests,
   fixtures, logs or error messages. A secret read from the environment stays
   out of anything returned or logged.
5. **Data exposure.** A response, log line, error or analytics event carries
   no more personal or internal data than the caller may see.
6. **CSRF and CORS.** A state-changing request from the browser needs the
   app's CSRF protection; a CORS change does not widen origins or allow
   credentials beyond what the diff needs.
7. **SSRF and outbound calls.** A URL that reaches the server from a request
   is checked against an allowlist before the server fetches it.
8. **Dependencies and supply chain.** A new dependency is pinned to an exact
   version and needed; a script that downloads and runs code pins what it runs.
9. **Guards.** A change to a file the repo docs name as a guard (CI, lint
   config, security tests, roles, infra) does not loosen it.

Report each finding with `file:line`, severity (critical, high, medium, low),
the scenario that shows it (who sends what, and what they get), and the fix.
Verify each against the code first: a finding you cannot show with a scenario
is left out. When nothing holds, say which items you checked and that none
held.
