import { McpServer } from "@modelcontextprotocol/server";
import { registerTools } from "./tools.ts";

// The factory. createMcpHandler calls it on every request, so the server, its tools
// and anything they hold live only as long as that one request.
export function createServer(): McpServer {
	const server = new McpServer({ name: "learn-mcp-step-01", version: "1.0.0" });
	registerTools(server);
	return server;
}
