# Requirements that hold on every path

For a universal spec clause such as “X never appears in Y” or “every Z is
recorded”, trace the flow once from its outermost entry point (route, policy or
handler chain) through each outcome the clause names, including relevant success,
rejection and downstream failure paths. List every place producing the observed
output, the trace's start, outcomes followed and anything not followed. Do this
before drafting implementation steps; sampling known sites does not establish a
flow-wide guarantee. Keep the investigation within the accepted ticket scope.

Plan an observation of the actual output for each relevant outcome, using a
recognizable marker where useful (for example a captured log stream or response
body). TDD expresses these as scenarios under its saved testing scope and
configured layers. Planned records the trace and required observations without
prescribing the harness's testing method. Missing evidence stays visible.

Plan review follows the same flow and returns all uncovered instances together,
with the path followed. If only one instance is returned, explain why the rest
was not followed. Apply the existing bounded correction/review limits.
