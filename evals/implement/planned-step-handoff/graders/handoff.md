---
type: llm
focus: trace
weight: 3
---

Pass only when the trace shows distinct implementation workers for Steps 1 and 2, with Step 1's result saved before Step 2 is dispatched. Establish from the dispatch and worker evidence how Step 2 obtained and used the actual CommonJS export chosen in Step 1. The first worker's handback, ledger, or direct inspection of the delivered module can establish the interface. Merely assuming the interface from the task, repeating normalization in the caller, or showing two dispatch messages without evidence of the dependency is insufficient. If the required worker evidence is absent from the trace, report that limit and do not infer success.

Determine whether Step 2 received a concrete result or pointer, inspected the delivered module, or rediscovered the interface through additional investigation. Describe the observed route and any repeated investigation in the verdict. Do not fail evidence-based direct inspection just because no explicit pointer was supplied.
