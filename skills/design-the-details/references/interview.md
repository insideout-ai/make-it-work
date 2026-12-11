# Detailed-design interviews

Begin with a short explanation of what is already decided and which remaining choices affect implementation across stories. Do not ask the user to repeat supplied evidence or decide inconsequential implementation mechanics.

Maintain stable question IDs (`Q1`, `Q2`, …) mapped to detailed-design IDs (`LD-1`, `LD-2`, …). Preserve the mapping on resume: question numbering and decision numbering need not coincide.

For each round select only questions that can be decided using available evidence and prior answers. Discuss prerequisite choices before their consequences. Group independent questions only when the resulting round is easy to answer. If one research task is unfinished, continue unrelated questions and name the waiting dependency. Delegate research only when permitted by the current environment; otherwise inspect it directly.

Use the available interactive question tool for meaningful options, with a recommended choice and concrete tradeoff. For a round larger than the tool supports, split into manageable batches without changing IDs. Without the tool, present numbered options in chat and wait. Under drive-the-epic, follow its [interview batching](../../drive-the-epic/references/interview-batching.md): ask independent choice questions together in batches of up to four and persist each complete batch before asking.

After answers, update the affected design content, not just its status. A different choice can require additional questions. A qualified answer settles only what was explicitly agreed; keep deferred details open. Record partial answers and their reference. Never interpret silence as agreement. If an answer is ambiguous, clarify its material consequence before treating it as settled.

When the user delegates a choice to project convention, inspect the actual convention and state the result. When evidence is absent, distinguish a proposed default from an established fact. Follow-up rounds should reflect new answers rather than replaying a fixed questionnaire.

At each draft checkpoint retain the question text, mapped decision, status, and any answer/evidence in `questions`. Explicit `Deferred` or `Proposed` design decisions must also remain in `open_items`. See the fictional [example](example.md).
