# Coverage by project

Inspect these concerns and write either a concrete design or a brief reason for inapplicability. This is coverage guidance, not a mandatory technology stack or interview script.

- Scope: affected repositories and bounded contexts; architectural phase mapping; exclusions; compatibility obligations.
- Domain: vocabulary, observable state changes, valid/invalid actions, invariants, ownership and cross-context interactions.
- Structure: responsibilities and important extension boundaries; existing patterns to retain. Avoid prescribing package layers without a reason.
- Data: storage shape, integrity, concurrency, retention, migration and rollback where persistence changes. Use the project's actual storage model; SQL is one possibility.
- Interfaces: fields/types, ownership, required/optional values, validation, error behavior and compatibility. Cover APIs, events, library exports, CLI behavior, or files only when relevant.
- Security: caller identity, access scope, sensitive data and failure behavior at actual trust boundaries. Do not assume JWTs or an authorization service.
- Failures: partial success, retry safety, duplicate operations, cancellation, recovery and actionable errors where applicable.
- Operations: configuration, observability, deployment and resource constraints needed for the design. Do not manufacture numerical targets.
- Validation: scenarios that establish the shared contracts, invariants and compatibility; evidence still needed before depending on a guarantee.
- Delivery: viable architecture states, transition prerequisites, feature controls and migration compatibility. Leave story boundaries and implementation waves to slicing.

For UI work include interaction states, navigation, keyboard/focus behavior, accessibility, loading/empty/error states and responsive behavior where applicable. For libraries include public types, supported environments and compatibility. For CLI tools include invocation, exit behavior, streams and automation. For data processing include input/output formats, transformations, quality checks and recovery.

Broker exchanges, routing keys, outboxes, schedulers, relational migrations, aggregates and deployment files are conditional details. Include them only when supported by the architecture and repository evidence.
