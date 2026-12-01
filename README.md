# AI Support Agent Demo

A small customer support agent that uses tools to search products, check orders, book appointments and hand a conversation to a person.

It runs **without an API key**. The default `mock` provider uses keyword rules, so the demo and tests work offline. A Gemini provider is included too.

> Portfolio demo. The shop, products, orders, codes and time slots are all fictional. It contains no client code or data.

## How it works

```mermaid
flowchart LR
  A[Signed webhook] --> B[Check signature and payload]
  B --> C{Seen this message?}
  C -- yes --> D[Return the first result]
  C -- no --> E[Agent]
  E <--> F[Mock or Gemini]
  E --> G[Validated tools]
  G --> H[(In-memory store)]
```

| Risk | What the code does |
| --- | --- |
| Forged webhook | Checks an HMAC-SHA256 signature on the raw body. The server won't start without a secret. |
| Duplicate messages | Simultaneous and repeated deliveries share one result. Retried bookings are made once. |
| Bad tool arguments from the model | Validates every call with Zod and rejects unknown tools. |
| Seeing someone else's order | Code checks the order's verification code. It doesn't rely on the prompt. |
| Endless tool calls | Stops after 4 model calls, then hands over to a person. |
| Sensitive data in logs | Logs only the error name and sends the Gemini key in a header. |

## Run it

Requires Node.js 20 or later.

```bash
npm ci
npm run chat    # try it in the terminal
npm run check   # type check, tests and evaluations
```

Try these messages:

- `Do you have a lamp?`
- `Where is ORD-1001? My code is demo-4821`
- `Book SLOT-1 for Ana Demo`
- `I want to talk to a person`

### Run the webhook

```bash
export WEBHOOK_SECRET="$(openssl rand -hex 32)"
npm start
```

In another terminal, set the same `WEBHOOK_SECRET` and run:

```bash
BODY='{"messageId":"m1","conversationId":"c1","text":"Do you have a lamp?"}'
SIG="sha256=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac "$WEBHOOK_SECRET" | sed 's/^.* //')"
curl -s localhost:3000/webhook -H 'content-type: application/json' -H "x-signature-256: $SIG" -d "$BODY"
```

### Run with Docker

```bash
docker build -t ai-support-agent-demo .
docker run --rm -p 3000:3000 -e WEBHOOK_SECRET ai-support-agent-demo
```

### Use Gemini (optional)

Copy `.env.example` to `.env`, set `LLM_PROVIDER=gemini` and add your own key and model name. Then run:

```bash
npx tsx --env-file=.env src/chat.ts
npx tsx --env-file=.env evals/run.ts
```

This sends messages and tool results to Google and may cost money. Use fictional data only.

## Tests and evaluations

- **Tests** cover access to orders, argument checks, duplicates, signatures, handoff, step limits and error handling. Gemini tests use a fake `fetch`, so they don't show that the live API works.
- **Evaluations** (`evals/cases.json`) check the tools used, the handoff and the reply. With `mock`, they check the application's behavior, **not the quality of an AI model**. Model replies vary, so some checks may need adjusting for Gemini.

## Limitations

This is a demo and isn't ready for production:

- Data and message IDs are kept in memory, so they're lost on restart and aren't shared between servers. A real version needs a database with unique constraints and transactions.
- Messages in the same conversation aren't queued, so they can overlap.
- Signatures don't include a timestamp. Old requests can be replayed after a restart or once their ID is no longer stored.
- There's no rate limiting. The demo codes are short, so a real version needs stronger identity checks and limits on attempts.
- Prompt injection can still affect what the model says. Checks in the tools limit what it can access or do.

## AI assistance

This project was built with help from Claude Code.

## License

[MIT](LICENSE)
