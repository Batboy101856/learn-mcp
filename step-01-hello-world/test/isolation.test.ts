import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { createExecutionContext, env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createServer } from "../src/server.ts";

// A test-only tool that holds a value across an await. Any state shared between
// requests shows up as the wrong value in a reply. It is registered only in these
// tests, never in the deployed server.
const probeInput = z.object({ value: z.string() });
const probeOutput = z.object({ value: z.string() });

// Replies may be JSON or a one-event stream; read the JSON-RPC message from either.
async function readMessage(response: Response): Promise<unknown> {
	const text = await response.text();
	if (response.headers.get("content-type")?.includes("text/event-stream")) {
		const dataLine = text.split("\n").find((line) => line.startsWith("data:"));
		return JSON.parse(dataLine?.slice("data:".length) ?? "null");
	}
	return JSON.parse(text);
}

function probeCall(
	handler: (request: Request, env: Env, ctx: ExecutionContext) => Promise<Response> | Response,
	id: number,
	value: string,
): Promise<unknown> {
	const request = new Request("https://example.com/mcp", {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Accept: "application/json, text/event-stream",
			"MCP-Protocol-Version": "2026-07-28",
			"Mcp-Method": "tools/call",
			"Mcp-Name": "probe_echo",
		},
		body: JSON.stringify({
			jsonrpc: "2.0",
			id,
			method: "tools/call",
			params: {
				name: "probe_echo",
				arguments: { value },
				_meta: {
					"io.modelcontextprotocol/protocolVersion": "2026-07-28",
					"io.modelcontextprotocol/clientCapabilities": {},
				},
			},
		}),
	});
	return Promise.resolve(handler(request, env as Env, createExecutionContext())).then(readMessage);
}

function replyValue(message: unknown): string {
	return (message as { result: { structuredContent: { value: string } } }).result
		.structuredContent.value;
}

describe("per-request isolation", () => {
	it("factory pattern: 20 concurrent calls each keep their own value", async () => {
		// The production factory, plus a probe tool registered on each new server.
		const handler = createMcpHandler(() => {
			const server = createServer();
			server.registerTool(
				"probe_echo",
				{ inputSchema: probeInput, outputSchema: probeOutput, annotations: { readOnlyHint: true } },
				async ({ value }) => {
					// Hold the value across an await so that overlapping requests would interfere.
					await new Promise((resolve) => setTimeout(resolve, Math.random() * 20));
					const output = { value };
					return {
						content: [{ type: "text", text: value }],
						structuredContent: output,
					};
				},
			);
			return server;
		});

		const values = Array.from({ length: 20 }, (_, i) => `value-${i}`);
		const messages = await Promise.all(values.map((v, i) => probeCall(handler, i + 1, v)));

		messages.forEach((message, i) => {
			expect(replyValue(message)).toBe(values[i]);
		});
	}, 30_000); // cold starts can exceed Vitest's 5-second default

	it("shared module-level server: replies leak values between requests", async () => {
		// Deliberately wrong: one server and one variable shared by every request.
		let lastValue = "";
		const sharedServer = new McpServer({ name: "shared-probe", version: "1.0.0" });
		sharedServer.registerTool(
			"probe_echo",
			{ inputSchema: probeInput, outputSchema: probeOutput, annotations: { readOnlyHint: true } },
			async ({ value }) => {
				lastValue = value;
				await new Promise((resolve) => setTimeout(resolve, Math.random() * 20));
				const output = { value: lastValue };
				return {
					content: [{ type: "text", text: lastValue }],
					structuredContent: output,
				};
			},
		);
		const handler = createMcpHandler(() => sharedServer);

		const values = Array.from({ length: 20 }, (_, i) => `value-${i}`);
		const messages = await Promise.all(values.map((v, i) => probeCall(handler, i + 1, v)));

		// A reply is bad if the server refused the request or returned another request's value.
		const bad = messages.filter((message, i) => !("result" in (message as object)) || replyValue(message) !== values[i]).length;
		expect(bad).toBeGreaterThan(0);
	}, 30_000);
});
