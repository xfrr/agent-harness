---
version: 1
rules:
  markdown.language: { scope: artifacts, strategy: override }
  reply.language: { scope: conversation, strategy: override }
  reply.format: { scope: conversation, strategy: merge }
---
# Communication

## markdown.language

Write project Markdown files in English.

## reply.language

Use the requested language or the active user’s preferred language.

## reply.format

Respect the requested format and the active user’s preferences for progress updates.
