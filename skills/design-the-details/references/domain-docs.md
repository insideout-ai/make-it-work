# Supporting domain documents

Read existing domain docs first. Link authoritative terms and decisions rather than duplicating competing definitions. During a parent run, record proposed updates in the managed run; do not edit target-repository documents.

## Glossary and context

A glossary defines the domain concepts needed to read the design. Keep implementation mechanics in the LLD. If two terms appear to describe one concept, investigate the distinction and agree on language. If existing terminology is ambiguous, present the concrete behavior affected by that ambiguity.

A context document states purpose, owned responsibilities and data, exclusions, neighbors and applicable architecture phases. In a multi-repository design attach a repository owner to each glossary/context document; separate bounded contexts within a repository as distinct document IDs when needed. Cross-repository context prose may link the relevant owned documents.

Create supporting documents when there is useful content. Reuse already-established wording by linking project documentation where appropriate. Existing project ADRs retain their canonical identifiers and source links; do not renumber or copy their bodies into competing records.

## Decision records

Keep ordinary design choices in the LLD decision table. Add an ADR when future implementation or maintenance needs a durable explanation of a consequential choice—for example a compatibility commitment, trust boundary, or deliberate departure from existing architecture. Explain the alternatives actually considered, the evidence, the selected behavior, and consequences. Do not create an ADR for every answer.

New detailed-design decisions use `LD-n` identifiers, separate from HLD IDs. Supporting ADR document IDs are safe slugs such as `adr-export-compatibility`; cite their `LD-n` and upstream ADR references in the content. Label records based on unconfirmed choices as proposed.

A component diagram is useful when it explains responsibilities or interactions. It need not exist for an uncomplicated local change. See [diagram guidance](diagram.md).
