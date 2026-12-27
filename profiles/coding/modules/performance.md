---
version: 1
rules:
  performance.optimization: { scope: engineering, strategy: merge }
  performance.database: { scope: engineering, strategy: merge, activation: on-demand, when: { tasks: [database, performance] } }
  performance.cache: { scope: engineering, strategy: merge, activation: on-demand, when: { tasks: [cache, performance] } }
  performance.concurrency: { scope: engineering, strategy: merge, activation: on-demand, when: { tasks: [concurrency, performance] } }
  performance.resources: { scope: engineering, strategy: merge, activation: always }
---
# Performance

## performance.optimization

Consider time and space complexity. Measure bottlenecks before major optimizations
and compare results afterward. Preserve maintainability when gains are negligible.

## performance.database

Avoid N+1 patterns, redundant operations and unnecessary data retrieval. Consider
pagination for large results and batching when beneficial. Base indexes on actual
query patterns and inspect execution plans for significant bottlenecks.

## performance.cache

Cache only for demonstrated benefits or justified requirements. Define
invalidation, lifetime and memory bounds. Evaluate stale data risks to correctness
and require a concrete need for distributed caching.

## performance.concurrency

Use concurrency for concrete benefits. Bound parallelism and manage races,
deadlocks and shared resources. Support cancellation and cleanup, avoid blocking
asynchronous execution and apply backpressure where needed.

## performance.resources

Bound work and avoid wasting CPU, memory, storage and bandwidth. Favor simple
operations. Assess infrastructure and API costs and warn before significant
expense.
