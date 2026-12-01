import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline";
import { Agent } from "./agent.ts";
import { createProvider } from "./config.ts";
import { Store } from "./store.ts";

const agent = new Agent(createProvider(process.env), new Store());
const rl = createInterface({ input: process.stdin, output: process.stdout, prompt: "> " });
console.log("Try: Do you have a lamp?  (Ctrl+C to exit)");
rl.prompt();
for await (const line of rl) {
  if (line.trim()) console.log(await agent.handle("local-chat", randomUUID(), line));
  rl.prompt();
}
