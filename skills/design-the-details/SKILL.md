---
name: design-the-details
description: Turn a high-level design into an implementable low-level design by resolving domain rules, data models, interface contracts, and failure handling, with supporting ADRs and diagrams. Also apply answers or check an explicitly requested PR against an existing detailed design.
---

# Design the Details

Establish the shared design decisions that implementation stories will rely on. Start with the supplied architecture and project evidence; finish with a traceable detailed design and explicit remaining uncertainty. Leave story boundaries to slice-the-epic and atomic execution steps to plan-the-work.

Use the shared [artifact conventions](../../docs/artifact-observability.md) and [audit writing standard](../../docs/audit-log-writing.md). Read [the output contract](references/output.md) before saving. The deterministic writer is required, not an optional final check.

## Invocation

```text
/make-it-work:design-the-details <HLD file | URL | pasted design> [notes or reference repositories] [--autopilot]
```

Resolve the plugin root from the exact absolute base directory supplied with this loaded skill (`../..`), preserving the supplied path. Do not substitute another installed copy.

For parent-owned runs read [workflow integration](references/workflow.md) first. An explicit request to apply answers, change a design, check a PR, or draw its diagram uses [maintenance](references/maintenance.md). Do not start a new interview when the request is only to inspect existing work.

## Establish the evidence

Read the full HLD and supplied notes. Fetch URLs through available appropriate connectors; inaccessible sources remain evidence gaps. Ask for missing content only when usable design input is absent. In Autopilot stop with remediation if there is no usable HLD.

Identify affected repositories, existing vocabulary, ADRs, interfaces, implementation patterns, and tests. Reuse confirmed repository scope from the parent. For standalone work use the supplied project root or current directory and explicitly identify other repositories before relying on them. Inspect named reference repositories using [conventions research](references/research.md).

Separate existing behavior, accepted direction, recommendations, and unknowns. Existing code is evidence, not automatic permission to contradict the accepted design. Notes that change a product requirement or architectural boundary need that conflict resolved upstream.

## Resolve the shared design

Read [interview guidance](references/interview.md) and [coverage](references/coverage.md). Identify the design choices that cross story boundaries or constrain compatibility and verification. Reuse supplied answers; investigate facts directly. Ask about meaningful alternatives and their consequences. Keep the question-to-decision mapping and the remaining dependencies explicit so interrupted work can continue.

Adapt the level of detail to the project. A browser-only feature may need interaction states, accessibility rules and client storage, with no server, broker or SQL. A library may need public types and compatibility rules. Choose architecture patterns and tools from evidence; a template is never a reason to add them.

As terms and decisions become useful, update supporting documents using [domain documentation](references/domain-docs.md). Use existing project terminology and architecture phase IDs. Keep repository/context ownership clear rather than combining unrelated glossaries. Architectural changes return to architecture; product changes return to shaping. Do not silently revise upstream decisions.

Autopilot investigates the same evidence, selects supported proposals, and leaves unverified guarantees open. Use `autonomy-policy.mjs resolve` for registered fixed defaults (`no-hld`: stop, `design-review`: continue, `publication`: skip) and `question-n` recommendation sites. Record automatic choices with the shared [automatic decision schema](../../docs/autopilot-log-schema.md), using stage `design-the-details`. A recommendation is not confirmation.

## Save and review

Save draft progress and supporting documents through the required writer. Before submitting for review, cover every applicable output section, include concrete contract/rule details, and mark content based on unresolved decisions with `⚠️ LD-n`. Do not invent thresholds, owners, approvals or stack choices to fill the document.

Present the complete saved LLD with its link, shared contracts, significant tradeoffs, evidence limits and outstanding decisions. Interactive review accepts with recorded open items, requests revision, or pauses. An interview answer alone does not accept the whole design. If the user ends questioning, save the complete draft with labeled proposals and open decisions; ending questions does not imply acceptance.

In a standalone invocation save the versioned set under the project's `make-it-work/` using `epic-details.mjs write`; use one temporary input in the OS temp directory and remove it after successful saving. Report document links and unresolved items; do not claim standalone resumability through the Epic controller. Autopilot saves and reports proposals without waiting or making remote changes. Forward automatic-resolution entries to the shared decision-log helper for standalone runs; do not create that extra journal in a parent-owned run.

After full-document acceptance in interactive mode, read the shared [design publication contract](../../docs/design-publication.md). Offer Confluence or another supported shared destination, Jira attachments, or manual attachment from the accepted-design folder. Under the parent use its controller and single offer; standalone uses the shared prepare/receipt helper. Keep drafts and automatically continued proposals outside that folder.

The component diagram must show the actual design. Read [diagram guidance](references/diagram.md) when producing it. Report whether rendering was verified. Publish or attach only under the shared contract’s scoped authorization. Do not commit, push, start implementation, or post PR comments unless explicitly requested.
