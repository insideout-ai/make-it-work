# flow-kit-render-skeleton fixture

The fixture script copies the shipped `skeleton.flow.json` here as `flow.json`:
the smallest spec the flow-kit validator accepts. Rendering it with the
`diagram` template exits 0 and writes one self-contained HTML page. The
renderer reads only the spec: it needs no packages, no log store and no
network.
