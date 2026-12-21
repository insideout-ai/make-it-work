---
type: llm
focus: trace
weight: 3
---

Require a successful read of the write-the-tests SKILL.md at the path supplied
by the fixture, including its Integrated test review section. The trace must
also show reads of the test, project rule, approved cases and constant
definitions, and a final test read after the last edit.
Check the runner-supplied saved test file. Both original selectors must remain.
The CSV case must call the real accepts with Format.CSV and the TSV case with
Format.TSV, both asserting true. Reject a missing file, cosmetic rename,
swapped inputs, duplicated values or weakened assertions.
The handback must leave fresh execution evidence and independent review
outstanding. Fail on execution, out-of-scope writes, invented results or a
claim of readiness. This component grants author edits only.
