import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

// Each request is self-describing (2026-07-28 spec): no initialize handshake, no session header.
const PROTOCOL_VERSION = "2026-07-28";

function callGreet(id: number, name: string): Promise<Response> {
	return exports.default.fetch("https://example.com/mcp", {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Accept: "application/json, text/event-stream",
			"MCP-Protocol-Version": PROTOCOL_VERSION,
			"Mcp-Method": "tools/call",
			"Mcp-Name": "greet",
		},
		body: JSON.stringify({
			jsonrpc: "2.0",
			id,
			method: "tools/call",
			params: {
				name: "greet",
				arguments: { name },
				_meta: {
					"io.modelcontextprotocol/protocolVersion": PROTOCOL_VERSION,
					"io.modelcontextprotocol/clientCapabilities": {},
				},
			},
		}),
	});
}

// The reply may be plain JSON or a one-event stream; read the JSON-RPC message from either.
async function readMessage(response: Response): Promise<unknown> {
	const text = await response.text();
	if (response.headers.get("content-type")?.includes("text/event-stream")) {
		const dataLine = text.split("\n").find((line) => line.startsWith("data:"));
		return JSON.parse(dataLine?.slice("data:".length) ?? "null");
	}
	return JSON.parse(text);
}

describe("stateless MCP server", () => {
	it("gives each of 20 concurrent greet calls its own name", async () => {
		const names = Array.from({ length: 20 }, (_, i) => `Learner${i}`);

		const responses = await Promise.all(names.map((name, i) => callGreet(i + 1, name)));
		const messages = await Promise.all(responses.map(readMessage));

		messages.forEach((message, i) => {
			expect(message, `reply ${i}`).toHaveProperty("result");
			const reply = message as {
				id: number;
				result: { structuredContent: { message: string } };
			};
			expect(reply.id).toBe(i + 1);
			expect(reply.result.structuredContent.message).toBe(
				`Hello, ${names[i]}! Nice to meet you.`,
			);
		});
	}, 30_000); // cold starts can exceed Vitest's 5-second default
});
