# Step 01 notes

**Live `/mcp` URL:** not deployed yet

## Run locally

```bash
cd step-01-hello-world
npm install
npm run dev        # local MCP endpoint at http://localhost:5173/mcp
```

## Test

```bash
npm run typecheck  # generates Worker types, then checks types with tsc
npm test           # Vitest in the Workers runtime
```

- `test/stateless.test.ts`: 20 concurrent `greet` calls, each reply checked for its own name.
- `test/isolation.test.ts`: a test-only probe tool shows that a factory-built server keeps values apart, and that one shared server fails under overlapping requests.

## Deploy

Sign in once, in your own terminal, then deploy:

```bash
npx cf auth login  # approve in the browser
npm run deploy     # deploys the Worker learn-mcp-step-01
```

## Layout

- `src/index.ts`: creates the handler once and routes `/mcp` to it.
- `src/server.ts`: the factory that builds a new `McpServer` for each request.
- `src/tools.ts`: the `greet` and `get_time` tools.
