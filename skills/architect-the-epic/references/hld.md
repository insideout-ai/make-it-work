# HLD output and architecture coverage

Adapted output reference: [High Level Design (HLD) - Template](https://papayaglobal.atlassian.net/wiki/spaces/Architectu/pages/4440129657/High+Level+Design+HLD+-+Template), inspected version 5 (2026-03-22). The outline below is bundled so the skill remains usable without that private page. It is a coverage reference, not a mandatory questionnaire, technology standard, or approval policy.

1. **Document Information and References:** Epic and product-requirement links, supporting documents, document context, and available author/review/status information. Record only known metadata; do not invent people, assignments, or approvals.
2. **Executive Summary:** Feature at a glance, goals, expected outcomes, scope, assumptions, constraints, and glossary references. Reuse the shaped Epic's product decisions rather than redefining them.
3. **Architecture Overview:** Involved repositories; relevant current architecture or why none applies; target architecture; system-context and high-level architecture diagrams; key decisions and existing ADR links; use cases; delivery phases; and important interaction flows or sequence diagrams.
4. **Detailed Design at Epic Level:** Component responsibilities, conceptual data model and data ownership, storage choices and rationale, data flows and lifecycle, integrations and key contracts, security and applicable compliance constraints. Include only detail needed for cross-story architectural decisions; leave code-level design and implementation task breakdowns to later work.
5. **Non-Functional Requirements:** Relevant performance, scalability, availability, reliability, recovery, maintainability, observability, and cost constraints. Use supported or agreed targets; record unknown targets rather than copying illustrative values from the template.
6. **Testing and Quality Strategy:** Architectural validation approach, important integration and quality risks, and evidence needed to validate the system states and transitions. Do not generate per-story test cases or test implementation steps.
7. **Deployment and Operations:** Relevant environment and infrastructure assumptions, deployment approach, monitoring, release/rollback constraints, and recovery considerations at architecture level.
8. **Migration and Data Transition:** Compatibility, coexistence, data transition, and cutover considerations mapped to the affected delivery phases where relevant.
9. **Risks and Mitigations:** Material architectural risks, their impact and likelihood when known, and proposed or agreed mitigations.
10. **Alternatives Considered:** Meaningful options, tradeoffs, decision rationale, and links to relevant existing ADRs. Separate proposals from confirmed decisions.
11. **Open Questions and Pending Decisions:** Unresolved items, evidence limitations, assumptions needing verification, and their effects on delivery phases, slicing, or later story planning. Include follow-up responsibility or dates only when supplied or agreed.
12. **Appendices:** Supplemental references, glossary material, detailed contract/schema references, evidence pointers, and change history where useful.

Within Architecture Overview, make **Delivery Phases** an explicit subsection. Each phase describes a coherent, viable system state, changes from the preceding state, affected repositories and contracts, compatibility and transition constraints, dependencies, and conditions for moving forward. The template's use-case/processing phases (for example, ingestion followed by validation) are flow steps; they do not by themselves establish architectural delivery phases. Keep these concepts distinct.

Also include an explicit **Use cases and flows** subsection in `sections.overview.content`. Visualize the principal flows with fenced Mermaid diagrams: use flowcharts for steps, decisions and outcomes, and sequence diagrams when interaction order between actors or components matters. Choose by flow rather than enforcing one diagram type throughout. Group related use cases, preserve existing use-case identifiers where available, and split complex flows into small, readable diagrams. A component/context diagram alone does not show a use-case flow.

Keep short supporting text for business rules and exceptions that would clutter the diagrams. Show material branches and outcomes without expanding into code-level design. Label proposed behavior and unresolved decisions explicitly; do not invent interactions or resolve open questions to complete a diagram. If no meaningful flow applies, explain briefly in the subsection instead of manufacturing one.

The HLD sections guide coverage, not boilerplate volume. Keep relevant sections concise, explain when a section is not applicable, and identify unresolved content honestly. The reference does not mandate new approval gates, separate ADR creation, or numerical targets absent an actual requirement.


Use Markdown tables for contracts, risks and alternatives where useful. Use Mermaid context, component and sequence diagrams when they clarify the system. Scope design depth to decisions spanning stories; link existing detailed schemas rather than manufacturing code-level specifications. State known targets and evidence limits. Do not copy illustrative compliance or numerical claims from the source template.

The architecture renderer owns the Involved repositories and Delivery Phases subsections. Put their data in `repositories` and `phases`; do not repeat those headings in `sections.overview.content`. Overview prose holds the current/target architecture, diagrams, use cases, and important flows. A proposed system state is not a verified feasibility claim; preserve its blockers and progression evidence.

Diagram evidence follows the same current/proposed distinction as prose. Check
nodes, edges and annotations against the supplied source: future filters,
outputs or integrations do not become current facts because they appear under
a current-state heading. Use explicit proposed labels or a target-state view,
and retain unknowns when current implementation is unavailable. Reconcile the
saved diagrams and prose before completing the existing architecture review.
