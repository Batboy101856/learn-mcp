import { defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

// The Worker is named per step so earlier steps stay live while they are graded.
// No nodejs_compat flag: Node.js compatibility is on by default for this date.
export default defineConfig({
	worker: {
		name: "learn-mcp-step-01",
		compatibilityDate: "2026-12-19",
		entrypoint,
	},
});
