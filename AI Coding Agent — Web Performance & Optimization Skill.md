# AI Coding Agent Skill: Web Performance & Optimization

## Objective

Actively optimize the application for **performance, scalability, responsiveness, and efficient resource usage**.

Before implementing or modifying code, inspect the existing architecture and apply the relevant optimizations below. Do not introduce unnecessary complexity or premature optimization.

## Performance Rules

### ✅ Caching

- Cache API responses when data is safe to cache.
- Add **server-side caching** for expensive or frequently requested operations.
- Cache expensive database queries and computations.
- Use appropriate cache invalidation and TTL strategies.
- Avoid caching personalized, sensitive, or highly dynamic data incorrectly.

### ✅ Database Performance

- Ensure important database queries are properly **indexed**.
- Use **database connection pooling**.
- Detect and eliminate **N+1 database queries**.
- Avoid unnecessary database round trips.
- Paginate large result sets instead of loading everything at once.
- Select only the fields actually required by the application.
- Analyze expensive queries and optimize them when necessary.

### ✅ API & Network

- Use a **load balancer** when the architecture requires horizontal scaling.
- Compress API responses/payloads where appropriate.
- Avoid sending unnecessary fields or oversized responses.
- Use pagination for large API responses.
- Prefer efficient serialization and request/response formats.
- Support streaming for large or latency-sensitive responses when appropriate.

### ✅ Frontend Rendering

- Identify and eliminate **unnecessary re-renders**.
- Use memoization only where it provides measurable benefit.
- Debounce high-frequency input handlers such as search, resize, and autocomplete.
- Add **loading skeletons** for async content where appropriate.
- Implement **lazy loading** for non-critical UI components and resources.
- Split JavaScript bundles into logical **code chunks**.
- Load heavy components only when required.

### ✅ JavaScript & CSS

- Minify JavaScript and CSS in production.
- Remove **unused dependencies** and avoid adding libraries when native functionality is sufficient.
- Remove unused JavaScript/CSS where practical.
- Defer or asynchronously load **non-critical scripts**.
- Avoid blocking the critical rendering path.
- Keep bundles as small as reasonably possible.

### ✅ Images & Static Assets

- Compress images without unnecessary quality loss.
- Prefer modern image formats such as WebP/AVIF when supported.
- Resize images to appropriate display dimensions.
- Lazy-load below-the-fold images.
- Serve static assets through a **CDN** when beneficial.
- Use caching headers for immutable/static assets.

### ✅ Performance Validation

- Run **Lighthouse** or an equivalent performance audit when applicable.
- Check:
  - First Contentful Paint (FCP)
  - Largest Contentful Paint (LCP)
  - Interaction to Next Paint (INP)
  - Cumulative Layout Shift (CLS)
  - Total Blocking Time (TBT)
  - Bundle size
  - Network requests
  - API latency

## ❌ Anti-Patterns — Detect and Fix

The agent must actively look for and avoid:

- ❌ N+1 database queries
- ❌ Unnecessary React/UI re-renders
- ❌ Unused dependencies
- ❌ Loading entire large datasets at once
- ❌ Loading all application code on initial page load
- ❌ Blocking non-critical scripts
- ❌ Uncompressed large images
- ❌ Repeated expensive queries without caching
- ❌ Missing database indexes for frequently queried fields
- ❌ Creating a new database connection for every request
- ❌ Excessive API payload sizes
- ❌ Unnecessary network requests

## Decision Rule

For every feature or code change:

1. **Inspect first** — understand existing architecture and performance bottlenecks.
2. **Reuse existing infrastructure** before introducing new libraries or services.
3. **Optimize the real bottleneck**, not hypothetical problems.
4. **Avoid premature optimization** that reduces readability or maintainability.
5. **Measure when possible** before and after significant optimizations.
6. **Never sacrifice correctness, security, or data integrity for performance.**
7. Preserve existing functionality and tests unless a change explicitly requires otherwise.

## Definition of Done

A change is performance-ready when:

- No obvious N+1 queries exist.
- Expensive operations are appropriately cached or optimized.
- Database connections use pooling.
- Large datasets are paginated.
- Images and API payloads are reasonably optimized.
- Heavy frontend code is lazy-loaded or code-split when appropriate.
- Unnecessary renders and event executions are minimized.
- Non-critical resources do not block initial rendering.
- Unused dependencies are not introduced.
- Performance has been validated with profiling, Lighthouse, benchmarks, or equivalent evidence when relevant.