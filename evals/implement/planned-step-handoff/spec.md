# Display labels with surrounding whitespace

## Acceptance criteria

- AC1. The shared normalization utility trims text and returns null for whitespace-only text or missing input.
- AC2. The display label uses the shared utility, falls back to `Untitled` when normalization returns null, and displays trimmed nonempty text.
