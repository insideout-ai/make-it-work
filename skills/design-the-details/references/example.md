# Fictional example: downloadable garden map

This example is invented. A community garden website already has an accepted HLD: render a printable bed map entirely in the browser. Phase AP-1 exports the current map; AP-2 adds optional labels. No backend changes are planned.

The repositories show the existing map component and browser print stylesheet. That settles where rendering lives without a user question. Storage, broker delivery and server authorization are not applicable.

Question Q1 maps to LD-1: should the exported map preserve the user's current zoom or fit the entire garden? Recommend fit-to-page so every bed is visible. The user chooses current zoom instead. Record that answer and ask Q2 / LD-2 about clipped beds before promising complete coverage.

If the user defers clipping behavior, record LD-2 as open for AP-1 and AP-2, section interfaces. The interface section says: “The proposed print preview highlights clipped beds (⚠️ LD-2).” The proposal stays outside firm slice acceptance criteria until resolved. LD-1 remains confirmed with the actual answer reference.

The glossary defines Bed and Garden Map. A diagram is unnecessary because the behavior stays within the existing browser component. The complete design records that reason. A later slice covering print preview references interfaces and validation, inheriting the relevant blocker; an unrelated label-color story need not inherit a clipping decision unless its behavior actually depends on it.
