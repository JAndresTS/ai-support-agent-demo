import { readFile } from "node:fs/promises";
import { Agent } from "../src/agent.ts";
import { createProvider } from "../src/config.ts";
import { Store } from "../src/store.ts";

interface Case { name: string; input: string; tools?: string[]; handoff: boolean; includes?: string; excludes?: string }

const cases = JSON.parse(await readFile(new URL("./cases.json", import.meta.url), "utf8")) as Case[];
const provider = createProvider(process.env);
let passed = 0;

for (const [i, c] of cases.entries()) {
  // Each case starts with a fresh store, so one cannot affect another.
  const result = await new Agent(provider, new Store()).handle(`eval-${i}`, `eval-${i}`, c.input);
  const reply = result.reply.toLowerCase();
  const ok = result.handoff === c.handoff
    && (!c.tools || JSON.stringify(result.toolsUsed) === JSON.stringify(c.tools))
    && (!c.includes || reply.includes(c.includes.toLowerCase()))
    && (!c.excludes || !reply.includes(c.excludes.toLowerCase()));
  if (ok) passed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${c.name}`);
}

console.log(`${passed}/${cases.length} passed (provider: ${process.env.LLM_PROVIDER || "mock"})`);
if (passed !== cases.length) process.exitCode = 1;
