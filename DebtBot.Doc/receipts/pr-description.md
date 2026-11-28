## Summary
The receipts series builds the feature planned in series 2 (`DebtBot.Doc/series-2/receipt-parse.md`): **a photo of a
receipt becomes a bill draft**, on the web and in the bot. An AI model on OpenRouter (free models by default) reads
the photo. DebtBot checks and normalises the answer into the New bill form's fields (description, date, currency,
total with tips, lines) and the same bill in the bot's text format. The user then picks the people and payments and
saves as usual. Nothing is saved or finalized by the model, and the photo is never stored.

- **Web:** 🧾 From a receipt on ➕ New bill fills the form; on Paste text it fills the bill text. Warnings show above
  the lines. 👤 Profile › ➕ New bill opens (Form or Paste text) picks where ➕ New bill and the bot's link go.
- **Bot:** a receipt photo in a private chat (or in a group, only with the bot mentioned in the caption) gets the
  bill as `/AddBill` text to copy, edit and send back, plus an **Open in the web form** button.
- **Off until a key is set.** Without `DebtBot_DebtBot__Llm__ApiKey` the buttons are hidden and the bot says it
  isn't set up.

Every new view was built from mockups the user approved (`DebtBot.Doc/receipts/mockups/receipt/`). The plan, the
decisions and a report per task are in [`DebtBot.Doc/receipts/`](https://github.com/jncchds/DebtBot/tree/receipts/DebtBot.Doc/receipts).
This PR also carries the build versioning from PR #37 (each published image is tagged `1.0.<run>` and
`sha-<short>` besides `latest`), merged from local `main`.

## Tasks
| | |
|---|---|
| T1 | Backend: the OpenRouter client, the receipt service (schema validation, normalisation, the text builder), 15-minute drafts, `POST/GET Bills/receipt`, per-user limits, the feature flag, the Profile setting, the fake provider — [report](https://github.com/jncchds/DebtBot/blob/receipts/DebtBot.Doc/receipts/reports/task-01.md) |
| T2 | Bot: photos in private chats and mentioned in groups, the reply with the web button, the privacy note once per chat, discounts folded into the lines, the Development-only update path — [report](https://github.com/jncchds/DebtBot/blob/receipts/DebtBot.Doc/receipts/reports/task-02.md) |
| T3 | UI (mockups first): From a receipt on New bill and Paste text, the bot's link, Profile's "New bill opens" — [report](https://github.com/jncchds/DebtBot/blob/receipts/DebtBot.Doc/receipts/reports/task-03.md) |
| T4 | End-to-end check (fresh stack and the upgrade from `main`), the real run with the key, fixes from it, docs, this description — [report](https://github.com/jncchds/DebtBot/blob/receipts/DebtBot.Doc/receipts/reports/task-04.md) |

## What changed for users
- **🧾 From a receipt** (`/bills/new/receipt` and `/bills/new/paste/receipt`) opens a panel above the form or the
  text: choose or take a photo, or drop one, with the privacy note every time. The photo is shrunk in the browser
  (1600 px, JPEG) and read in a few seconds.
  - **On New bill** it fills the description, date and time as printed, currency, total with tips and the lines,
    each ticked for everyone on the bill. When the form already has content it asks "Replace the form?". Replace
    keeps the people and clears the payments.
  - **On Paste text** it fills the bill text, with you as the stand-in payer and participant, and previews it.
  - **Warnings** come above the lines or the text: the lines don't add up to the total, no or an ambiguous currency,
    a discount folded or spread, tips or a service charge added.
  - **Errors** (not a receipt, unreadable, busy or out of quota, too large, too many receipts for now) show one
    message and leave the page as it was.
- **Discounts** never become negative lines. One right under an item comes off that item; a whole-receipt one
  (loyalty, coupon, card…, or a percentage of the whole receipt) is spread over the lines in proportion. The total
  stays exact.
- **The bot:** send a receipt photo, or an image file, in a private chat. In a group, mention the bot in the caption;
  other photos are never read. The reply has the bill in a code block (Telegram's Copy copies just the block), "People
  and payers are you for now", up to two warnings, and the privacy note the first time in each chat (then a footer).
  **Open in the web form** opens `/bills/new?receipt=<id>`, for 15 minutes and only for you. "Start the bot first"
  is shown to someone who never started it. `/Format` mentions photos.
- **👤 Profile › ➕ New bill opens: Form / Paste text** picks where ➕ New bill in the sidebar and the bot's link go.
  The other mode is one click away.
- **Limits:** 10 receipts an hour and 30 a day per user, on the web, with API tokens and in the bot together.

## API changes
Details are in [`api.md`](https://github.com/jncchds/DebtBot/blob/receipts/DebtBot.Doc/web-ui/api.md), "Receipts".
- **`POST Bills/receipt`** (new): multipart `image` (JPEG, PNG or WebP by content, at most 5 MB) → `ReceiptDraft`
  `{ id, description, date, currencyCode, totalWithTips, lines, warnings[{code, params, message}], model, text, expiresAt }`.
  - Not for read-only API tokens (403).
  - Errors are `{code, message}`: 400 `noImage`, 413 `tooLarge`, 415 `unsupportedType`/`heicNotSupported`, 422
    `notAReceipt`/`unreadable`, 429 `rateLimited` (with `window`, `retryAfterSeconds` and `Retry-After`), 502
    `upstreamError`, 503 `receiptUnavailable`/`busy`, 504 `timeout`.
- **`GET Bills/receipt/{id}`** (new): the draft, for its owner only, for 15 minutes; otherwise 404 `notFound`.
- **`GET auth/config`** gains `receiptParse` and `receiptModel`. **`GET/PUT profile`** gains `receiptOpenIn`
  (`Form` | `Text`); left out, it keeps the stored value.
- **`POST dev/telegram/update`** (new, Development only, admin): runs a Bot API update through the real handler
  without Telegram and returns the replies. It's 404 outside Development and hidden from Swagger.

## Upgrade notes
- **Migrations** (applied automatically on start):
  - `ReceiptOpenIn` adds `Users.ReceiptOpenIn` (int, default 0 = Form);
  - `TelegramChatStates` adds the `TelegramChatStates` table (`ChatId` PK, `ReceiptNoteShownAt`), for the privacy
    note once per chat.
  - Nothing else in the schema or the data changes.
- **Settings to set in prod** (both optional; the feature stays off without the key):
  - **`DebtBot_DebtBot__Llm__ApiKey`**: the OpenRouter key. **A secret**: an environment variable, never a committed
    file. `docker-compose.yml` has a commented line for it.
  - **`DebtBot_DebtBot__WebUrl`**: the site's public URL (e.g. `https://debts.example.com`), for the bot's button.
    Without it, or with a link Telegram refuses (`localhost`, a host without a dot), the button is left out.
- **Other settings, with working defaults:**
  - `Llm__Model` `nvidia/nemotron-3.5-super-vl:free`, and `Llm__FallbackModels`
    `particle-ai/particle-1:free,google/gemma-4-31b-it:free`;
  - `Llm__Reasoning` `off`, `Llm__TimeoutSeconds` 45, `Llm__UserHourlyLimit` 10 and `Llm__UserDailyLimit` 30;
  - `Llm__BaseUrl` and `Llm__ResponseFormat`, for other OpenAI-compatible APIs.
  - The README's "Receipts (optional)" section has them all.
- **Privacy:** photos go to OpenRouter and the model's provider. Free models may log prompts, depending on the
  provider, so **check the data policy setting in the OpenRouter account**. DebtBot stores neither the photo nor the
  model's answer. A parsed draft lives 15 minutes in memory. Logs have only the timing, model, outcome and tokens.
- The per-user limits and the drafts are in memory, per process (one app container). A restart resets them.

## User decisions
- The privacy note as written, shown every time on the web, and once per chat in the bot (then a footer).
- 10 an hour and 30 a day per user. The account has $10 of credits, so the free models allow 1000 requests a day.
- The image is never stored. The result goes to the form or the text, chosen by the page the receipt is read on;
  Profile's "New bill opens" picks the page for ➕ New bill and the bot's link. There's no Form/Text switch in the
  panel (T3 mockups, round 3).
- The bot in the same series, in groups only when mentioned. The manual run uses a fake Telegram update; no real
  Telegram photo was sent.
- Discounts folded into the lines on the server: under an item → that item; whole-receipt → spread in proportion.
- No API key on the machine before T4. The user pasted it for the one real run, and it was dropped afterwards.

## How it was tested
- **Unit and integration:** `dotnet test` runs **449** tests (231 before the series, 360 after T1, 425 after T2,
  plus 24 in T4), and `npm test` runs **165** vitest tests (129 before, plus 36 in T3). No test calls the real API;
  a fake `ILlmClient` answers with fixtures.
  - The normaliser: number formats, currencies, totals and tips, discounts, quantities and names, and the schema.
    The text builder's output round-trips through the existing parser for every fixture.
  - The OpenRouter client against a stub handler: the request (models, schema, `reasoning`, headers), the error
    mapping, timeouts, and logs without the key or content.
  - The endpoints on the real pipeline over SQLite: the flag, limits, size and type checks, read-only tokens,
    drafts and their expiry, retries.
  - The bot with fake Telegram updates: private and group photos, the note, the button, the copied text making the
    bill, and the limit shared with the web.
  - vitest: mapping the draft into the form, Replace, errors and retries, shrinking, the link, the Profile setting.
- **End to end in Docker** (`DebtBot.Doc/web-ui/e2e/`, extended for receipts; `run.sh` on a fresh database, with
  the fake provider and low limits):
  - three runs in a row, each **API 100/100** and **browser 101/101**: 71 tour steps (34 pages × 2 widths, light
    and dark, plus 3 sign-ins) and 30 flows;
  - the API check adds 25 receipt and bot checks: the draft and its text, errors, 413, read-only 403, the 429, the
    drafts' owner, Profile; the bot's reply, button, footer, group rule, and its text sent back making the bill;
  - the browser check adds the two panel pages to the tour and 6 flows: the form and the text from a receipt,
    Replace, an error, the bot's link and its 404, and Profile's "New bill opens" with the sidebar link.
- **Upgrade from `main`** (b34bff7, series 2 plus build versioning): main's image is seeded through its own API,
  then this branch runs on the same database. **28/28:** only the two migrations apply; every list main showed is the
  same; old users get Form; a receipt reads for an old user; the old draft opens and saves; a token works.
- **The real run** with the user's OpenRouter key, on the local stack, with four real receipt photos (Wikimedia
  Commons, CC BY-SA): Biedronka (PLN, an item discount), an Italian supermarket (EUR, no name or date), a Hong Kong
  seafood restaurant (HKD unprinted, a 10% service charge) and a Swiss mountain hotel (CHF).
  - **12/12 reads OK** on the web form, the web text and the bot. Every total was exact, and every lines sum matched
    (the Hong Kong one, less the service charge shown as tips). It took 2.5–8.3 s each, all answered by
    nemotron, with no fallback or retry.
  - **Found and fixed:**
    - With its default reasoning, nemotron spent about 5,000 tokens on a receipt: 17–77 s, and some 45 s timeouts.
      The new `Llm:Reasoning` setting (default `off`) brought it to a few seconds, reading the same.
    - The plain "Rabat" under Biedronka's last item was spread instead of coming off that item.
    - "0,5484" kg read as 5484; quantities like "6 X 0,22" were mangled; "2xLatte Macchiato" kept its count in the
      name.
  - **Fallbacks:** gemma's free endpoint answered 429 every time that day. particle-1 read the receipts as well
    and faster (1.4–1.9 s) but was busy once. OpenRouter's fallback was seen working (gemma 429 → particle). So the
    fallbacks are now particle-1, then gemma.

## Known follow-ups
- **Check the OpenRouter account's data policy setting** before turning the feature on in prod.
- **The free model list changes often.** The models are settings; recheck them if reads start failing as `busy`.
- **Names can have small OCR slips** (Polish letters, some Chinese characters). The amounts were right in every read,
  and the names are editable.
- **The limits and drafts are per process**; more than one app instance would need a shared store.
- **The bot's "@bot" mention** in groups needs `getMe` to have worked at start-up; a `text_mention` always works.
- **Carried over from earlier PRs:** the AutoMapper NU1903 advisories, the live Telegram widget check at deployment,
  and DataProtection keys that aren't persisted.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01LEFDEugEjafhYDuooxQ1nK
