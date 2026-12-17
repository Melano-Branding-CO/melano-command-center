<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Runtime configuration

- Keep backend configuration integration-managed: use the existing Lovable Vite wrapper and generated clients/auth middleware; diagnose restored-version environment bindings before adding fallbacks, because browser `VITE_*` and server `SUPABASE_*` values must refer to the same project without bundling privileged keys.
- Use the generated Lovable OAuth broker for Google and return to public authentication pages, so managed credentials work and session hydration precedes protected navigation.

## Lead analytics

- Aggregate lead charts through the pure lead-summary module and render the same filtered organization-scoped rows as the list, so analytics never require broader data access or diverge from visible records.
- Use node:test and node:assert for lightweight TypeScript logic tests, so tests stay compatible with the project's existing Node type declarations.

## Membership directory

- Resolve organization choices from the authenticated user's memberships and authorize directory reads and role changes against the selected organization before privileged access; this prevents cross-organization disclosure and role escalation.
- Keep membership permission checks in the shared membership-policy module and require confirmation for role changes; this keeps Settings and Administration aligned without changing managed authentication or RLS.

## Financial ledger

- Keep settled manual cash movements in financial_entries, restricted to organization CEO/ADMIN by RLS and authenticated mutations; financial records must not inherit broader operational permissions.
- Store integer minor units and aggregate non-voided movements monthly in a SECURITY INVOKER RPC, separating currencies; keep the pure finance-summary module responsible for margin calculations to avoid AI dependence and floating-point input errors.
- Financial records are immutable except for confirmed voiding, with transactional trigger-based activity logs; corrections preserve audit history instead of deleting records.

## Executive governance

- Require organization CEO/ADMIN for approval decisions, agent instruction configuration and automation workflow routing in both authenticated handlers and database protections; operators retain execution and pause controls without redefining the actions they execute.
