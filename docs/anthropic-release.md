# Anthropic directory distribution retired

On December 1, 2026, the maintainer requested delisting Make It Work through
Anthropic's developer portal. The portal confirmed “Delist requested. Waiting
for the directory to pick it up.” This records the request, not completed removal
from every Claude app or the community marketplace mirror.

At the time of the request, the portal served v4.2.0 and refused newer versions
under its directory policies, including restrictions on executable helpers,
command hooks and frontmatter. The separate community catalog was still pinned
to commit `aac589f62e2eded9333767a0490c0a1b1751cd0e` (v1.0.0).

## Supported distribution

The InsideOut AI marketplace follows `main` and is the supported installation
channel. See the [installation and update instructions](../README.md#install).
Existing community installations do not switch channels automatically; users
should select one plugin copy in `/plugin` to avoid duplicate workflows.

## CI and retained tooling

The Validate plugin workflow validates the source plugin, skills and InsideOut
AI marketplace, runs deterministic tests, and checks an isolated installation
of the committed source. It no longer builds Anthropic-only runtime exports,
uploads their reports, or publishes to `anthropic-release`. CI needs only
read access to repository contents.

The historical `anthropic-release` branch and `tools/anthropic-release/` utilities
are retained for reference. They are not invoked by CI. Do not run the publisher
or resume directory publication as part of an ordinary release.

## Verify external removal

Check the existing [submission](https://claude.ai/directory/manage/plugins/2bf7f541-6b83-41fe-84c8-c348ac31c5d2)
and the [community catalog](https://github.com/anthropics/claude-plugins-community/blob/main/.claude-plugin/marketplace.json)
after Anthropic processes the request. The portal said the published version
would stay live until delisting was applied. Contact Anthropic if the stale
community entry remains after the directory delisting completes.
