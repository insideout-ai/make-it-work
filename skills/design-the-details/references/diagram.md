# Component diagram

Use Mermaid when a diagram helps explain the design. Show the real actors, components, interfaces, stores and external dependencies. A frontend or library does not need a service, broker, database, or security layer added for diagram symmetry.

Label connections with meaningful interactions and phase IDs where applicable. Link consequential design choices using their existing HLD or `LD-n` references. Add a short text explanation so the design remains usable without rendering. Keep an ADR-to-component table only when it adds useful traceability.

Quote labels containing punctuation. Try an available Mermaid renderer without installing dependencies solely for this task. If rendering cannot be checked, state that limitation. Save diagram source as a `diagram` supporting document with a stable ID and link it from the LLD.
