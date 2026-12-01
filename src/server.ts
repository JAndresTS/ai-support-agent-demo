import { Agent } from "./agent.ts";
import { createApp } from "./app.ts";
import { createProvider } from "./config.ts";
import { Store } from "./store.ts";

const app = createApp(new Agent(createProvider(process.env), new Store()), process.env.WEBHOOK_SECRET ?? "");
const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`Listening on port ${port}`));
