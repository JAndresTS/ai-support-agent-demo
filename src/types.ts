export interface ToolCall { id?: string; name: string; args: unknown }
export interface ToolResult { id?: string; name: string; output: Record<string, unknown> }

export type Message =
  | { role: "user"; text: string }
  // `raw` keeps the provider's own message, which some models need back unchanged.
  | { role: "assistant"; text: string; toolCalls: ToolCall[]; raw?: unknown }
  | { role: "tool"; results: ToolResult[] };

export interface ToolSpec {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface ModelReply { text: string; toolCalls: ToolCall[]; raw?: unknown }

export interface LlmProvider {
  generate(system: string, messages: Message[], tools: ToolSpec[]): Promise<ModelReply>;
}
