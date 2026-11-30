# Mermaid

Vendored `@mermaid-js/tiny` **12.4.0**, copied without modification from
`dist/mermaid.tiny.js` in the official npm package, renamed `.txt` for embedding
as a classic script in offline artifact previews. MIT license and third-party
notices included. Upstream: https://github.com/mermaid-js/mermaid

Package SHA-512 (base64):
`cII7fR5OzFkskAY3AYYOR7q0Hk3ZFEZS4Gu3h5tSxgHnOpoyhpzYScPUifyOx2voCuIGpjkQKPJ2NxjTiozXKQ==`

The tiny build is self-contained and requires no module fetches on `file://`.
It supports flowcharts, sequences and other common diagrams, but excludes
Mermaid's architecture and mindmap syntax, KaTeX and ELK. Unsupported diagrams
retain their source with an explanatory fallback. Architecture can still be
depicted using flowcharts.
