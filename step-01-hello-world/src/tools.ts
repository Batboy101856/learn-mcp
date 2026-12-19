import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

// Tool names, descriptions and schemas are read by the model, so they say plainly
// what each tool does and when to use it.

const greetInput = z.object({
	name: z
		.string()
		.min(1)
		.max(100)
		.describe("The name of the person to greet, for example 'Ayesha'."),
});

const greetOutput = z.object({
	message: z.string(),
});

const getTimeInput = z.object({
	timezone: z
		.string()
		.min(1)
		.max(64)
		.optional()
		.describe(
			"An IANA timezone name such as 'Asia/Karachi' or 'Europe/London'. Leave it out to get the time in UTC.",
		),
});

const getTimeOutput = z.object({
	timezone: z.string(),
	localTime: z.string(),
	isoUtc: z.string(),
});

// Returns true when the runtime knows this IANA timezone name.
function isValidTimezone(timezone: string): boolean {
	try {
		new Intl.DateTimeFormat("en-US", { timeZone: timezone });
		return true;
	} catch {
		return false;
	}
}

export function registerTools(server: McpServer): void {
	server.registerTool(
		"greet",
		{
			title: "Greet a person",
			description:
				"Return a friendly greeting for a person by name. Use it when the user asks you to say hello to someone.",
			inputSchema: greetInput,
			outputSchema: greetOutput,
			annotations: { readOnlyHint: true },
		},
		async ({ name }) => {
			const output = { message: `Hello, ${name}! Nice to meet you.` };
			return {
				content: [{ type: "text", text: output.message }],
				structuredContent: output,
			};
		},
	);

	server.registerTool(
		"get_time",
		{
			title: "Get the current time",
			description:
				"Return the current date and time, in UTC or in a named timezone. Use it for questions such as 'what time is it in Lahore?'.",
			inputSchema: getTimeInput,
			outputSchema: getTimeOutput,
			annotations: { readOnlyHint: true },
		},
		async ({ timezone }) => {
			const zone = timezone ?? "UTC";
			if (!isValidTimezone(zone)) {
				// A clear, recoverable error the model can act on, not an exception.
				return {
					isError: true,
					content: [
						{
							type: "text",
							text: `Unknown timezone "${zone}". Use an IANA name such as "Asia/Karachi" or "UTC".`,
						},
					],
				};
			}
			const now = new Date();
			const output = {
				timezone: zone,
				localTime: new Intl.DateTimeFormat("en-GB", {
					timeZone: zone,
					dateStyle: "full",
					timeStyle: "long",
				}).format(now),
				isoUtc: now.toISOString(),
			};
			return {
				content: [
					{ type: "text", text: `${output.localTime} (${output.timezone})` },
				],
				structuredContent: output,
			};
		},
	);
}
