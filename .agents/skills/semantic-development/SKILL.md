---
name: semantic-development
description: Use symbol-aware retrieval and edits when Serena is available; otherwise make bounded source searches and verify callers.
---

# Semantic development

- Check the active session's tool list before claiming Serena is available.
- When available, use Serena symbol search and reference tools to trace a change, then make the smallest symbol-level edit.
- If unavailable, use narrow `rg` searches and inspect each caller before changing shared behavior. Do not describe text search as semantic search.
- Keep `.serena/project.yml` language settings aligned with the repository and exclude ignored, secret, generated, and private-data paths.
- Verify the changed behavior with the smallest relevant checks, then run the requested project checks.
