---
version: 1
rules:
  docs.language: { scope: artifacts, strategy: override }
  cli.dependencies: { scope: engineering, strategy: override }
  checks.suite: { scope: verification, strategy: merge }
---
# Example project

## docs.language

Write repository documentation in English.

## cli.dependencies

Use Node.js built-in modules for command-line utilities.

## checks.suite

Run the test suite with `node --test` before delivery.
