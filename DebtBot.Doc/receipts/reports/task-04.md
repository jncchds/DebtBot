# T4 report: e2e, real run, docs

- **Branch:** `task/04-receipt-e2e`, based on the local `receipts` at `b9b54ea`.
- **Commits:**
  - `9fcab49`: the receipt checks folded into `web-ui/e2e` (API, bot, browser), the upgrade check for the receipt migrations, the README section and the compose `WebUrl` line;
  - `7f30de8`: fixes from the real run (discount under the last item, decimal comma before 4 digits, quantities) and the `Reasoning` setting, off by default;
  - the last commit: particle-1 as the first fallback, docs, the PR description and this report.

## What was built
### e2e with the fake provider (`web-ui/e2e/`)
- **`compose.e2e.yml`:** `Llm__Provider=Fake`, 12 receipts an hour and 24 a day per user (so the 429 check is quick), and `WebUrl=https://debts.example.com` for the bot's button.
- **`api-check.mjs`, "Receipts":**
  - `auth/config` (`receiptParse`, the fake model);
  - `POST Bills/receipt`: 401 anonymous; the cafe draft, with its text parsing on `Bills/text/preview`; a folded discount; `notAReceipt` and `unreadable` 422; `busy` 503; HEIC 415; 5 MB + 1 byte 413; a read-only token 403; the 13th in an hour 429 with `Retry-After`, and another user unaffected;
  - `GET Bills/receipt/{id}`: 200 for the owner, 404 for someone else and for an unknown id;
  - Profile `receiptOpenIn`: Form → Text, kept when left out, 400 for an unknown value.
  - Who reads what is chosen so each per-user limit is only spent where it's checked: Boris the drafts and errors, Lena the limit, Grisha the bot. Anna's reads are left for `check.mjs`.
- **`api-check.mjs`, the bot** (`POST dev/telegram/update`, Grisha sending):
  - admin-only;
  - a private photo gets one reply with the `/AddBill` bill in a code block, no negative line, the hint, the warning, the privacy note and the button. Its draft is 200 for Grisha and 404 for Boris;
  - the second photo gets the footer;
  - a group photo without a mention is ignored (no reply, no download), and one with a mention is read, with that chat's own note;
  - **the reply's text, sent back with its entities, makes the bill** (12.06 EUR, the folded lines);
  - not-a-receipt gets the web's message.
- **`check.mjs`:**
  - the tour has the two panel pages (`/bills/new/receipt` and `/bills/new/paste/receipt`) at 1280 and 390 px, light and dark;
  - 6 flows, with Anna: From a receipt on New bill (the panel with the note and no switch; the form; the folded-discount warning, dismissed); "Replace the form?" (Keep, then Replace, and the printed time); an error keeping the form; Paste text (the text, the hint, the warning, the preview); the bot's link `?receipt=` (fills the form, URL cleaned, and the 404 message); Profile › New bill opens (Paste text moves ➕ New bill and the bot's link to Paste text, then back to Form).
- `t1check`–`t3check` stay in `reports/` as records. `e2e/README.md` describes the additions.

### Upgrade check
- `upgrade-check.mjs`: on top of `main` (local `main` at b34bff7, series 2 plus build versioning), exactly `ReceiptOpenIn` and `TelegramChatStates` apply. `TelegramChatStates` exists and is empty; every old user has `ReceiptOpenIn` 0 (Form). Profile shows `Form`, and a receipt reads for an old user, with his stored `@username` in the text.
- `upgrade.sh`'s note now builds the main image from the local `main` (`git archive main`). `origin/main` doesn't have build versioning yet (1a65510).

### Fixes from the real run (with tests)
- **A plain discount under the last item is that item's.** Biedronka prints `Rabat -2,00` under each discounted item, the last one included. T2's rule took "a plain Discount after the last item" as the receipt's and spread it, against the user's rule ("a discount right under an item is subtracted from it"). Now it comes off the item. A percentage in the name still decides when it's clear: "Discount 10%" that is 10% of all the items (not of the item above) is spread. T2's "Several discounts" test had a "Discount 5%" of 0.45, which is 5% of nothing on that receipt, so it's now 0.50 (5% of the items).
- **A single comma followed by other than exactly 3 digits is a decimal comma.** Thousands groups have 3 digits. "0,5484" (kg on the Italian receipt) had read as 5484.
- **Quantities read their first number:** "6 X 0,22" is 6, and "0,5484kg x E 2,79/kg" is 0.5484 (they had become ×60.22 and ×5484279). Up to 4 decimals are shown.
- **A printed count in front of a name** ("2xLatte Macchiato", "3 x Beer", "2×Pizza") moves into the quantity, so the line reads "Latte Macchiato ×2". "4x4 Tyres" is left alone (a digit follows the x).
- **`Llm:Reasoning`** (new, default `off`): OpenRouter's `reasoning` for thinking models. `off` sends `{enabled: false}`; `low`/`medium`/`high` send `{effort}`; empty leaves the model's default. See the real run for why.
- **`Llm:FallbackModels`** is now `particle-ai/particle-1:free,google/gemma-4-31b-it:free` (was gemma alone). See the real run.

### Docs
- `docker-compose.yml`: a commented `DebtBot_DebtBot__WebUrl=` line with a one-line note, under the LLM key line.
- `README.md`: one "Receipts (optional)" section: what it does on the web and in the bot, discounts, the settings table (key, `WebUrl`, models, `Reasoning`, the limits), the free models and their limits, privacy (the note, what's stored, the data policy setting), groups only when mentioned, and the fake provider. The intro and the settings table mention it too.
- `web-ui/api.md`: the web's use of the endpoints, the Development-only `POST dev/telegram/update`, and the discount rule. The URL map (`mockups/shell/README.md`) already matched the code; I checked it against `App.tsx`.

## Tests
- **.NET: 449 passed, 0 failed** (425 before, plus 24): number formats (2), quantities (9), discounts (4, and 1 changed), `reasoning` in the request (7), and the setting (2).
- **vitest: 165 passed** (16 files, unchanged; no UI change).

## Runtime check
### e2e, 3 runs in a row (fake provider)
| Run | API | Browser | Note |
|---|---|---|---|
| 1 (fresh build) | 100/100 | 100/101 | my new Profile step clicked too early: it waited for `/bills/new/paste` or the question, and the path came first. Fixed: it waits for "Replace the text?" |
| 2 | 100/100 | 101/101 | |
| 3 | 100/100 | 101/101 | |
| 4 | 100/100 | 101/101 | |
| 5 (fresh build of the final code) | 100/100 | 101/101 | after the real-run fixes, `Reasoning` and the fallback change |

Runs 2–4 are the three runs in a row after the fix, on the same image. Run 5 repeats them on the final code. The browser check has 71 tour steps (now 34 pages) and 30 flows.

### Upgrade from `main`
**28/28 passed** (`upgrade.sh`): main's image (built from local `main`, b34bff7) seeded through its API, then this branch on the same database. Only `ReceiptOpenIn` and `TelegramChatStates` apply. Every list main showed is unchanged for three people and for Admin › Users. The old draft opens as the form and saves with PUT, an old user has `receiptOpenIn` Form, a receipt reads for an old user, and an API token works.

### The real run (OpenRouter, free models)
- **The stack:** the e2e stack (Development) with a throwaway override setting `Provider=OpenRouter` and higher limits. The key came from the shell environment of the one `docker compose up` command (a bare `DebtBot_DebtBot__Llm__ApiKey` in the override, no value in any file). `realrun.mjs` (`reports/task-04/scripts/`) drives it: headless Chrome through the real UI (New bill › From a receipt, then Paste text › From a receipt, the page shrinking each photo), then the bot through `POST dev/telegram/update` with each photo as the download and an empty caption.
- **The receipts:** four real receipt photos from Wikimedia Commons (CC BY-SA), not stored in the repo:
  1. **Biedronka**, Wrocław (PLN): 3 items, a `Rabat -2,00` under the last one, total 8.27 ("Polish supermarket receipt.jpg");
  2. **an Italian supermarket** (EUR): 6 lines, no shop name or date printed, 6 × 0,22 water and 0,5484 kg of apples, total 11.85 ("Italian supermarket receipt showing value-added tax (IVA) categories.jpg");
  3. **Star Seafood Restaurant**, North Point, Hong Kong (HKD, not printed): 8 lines in Chinese, 647.0 plus a 64.5 service charge, total 711.5 (the "HK 北角 … Star Seafood Restaurant food bill Receipt … 2019" photo);
  4. **Berghotel Grosse Scheidegg**, Grindelwald (CHF): 4 lines with "2x"-style counts, total 54.50 ("ReceiptSwiss.jpg").

**First pass, with the model's default reasoning** (`nvidia/nemotron-3.5-super-vl:free`):
- On the web, Biedronka's form read took **77 s**: a 45 s timeout, then an answer in 32 s with **5,098 completion tokens**. Its Paste text read failed with **504** after two 45 s timeouts.
- Through the API, the four took 24, 19, 41 and 17 s, and all were right.
- A timeout never reaches the fallback: OpenRouter is still waiting on the primary.
- A direct probe with a short prompt: reasoning on was 3.4 s with 1,087 reasoning tokens; off was 3.9 s with 120 tokens and the same reading. The speed depends on the load, and the reasoning is what makes it slow and variable with our long prompt.

**Final pass, on the final code** (defaults: reasoning `off`, fallbacks particle-1 then gemma): **12/12 reads OK**, all answered by `nvidia/nemotron-3.5-super-vl:free`. No fallback was used, and there was no retry or timeout.

| Receipt | Path | Time | Total (receipt) | Lines sum | Currency | Warnings | Notes |
|---|---|---|---|---|---|---|---|
| Biedronka | form / text / bot | 3.0 / 2.5 / 3.9 s | 8.27 (8.27) | 8.27 | PLN | "The discount “Rabat” (2.00 PLN) was taken off “PoleŽw kos 100g”." | lines 1.99, 3.29, 2.99 exactly as printed; one name misread ("PoleŽw kos" for "Polędw łos") |
| Italian | form / text / bot | 4.4 / 2.8 / 3.9 s | 11.85 (11.85) | 11.85 | EUR | none | "Receipt" (no name printed), no date; `×6` and `×0.5484` |
| Hong Kong | form / text / bot | 3.9 / 4.0 / 3.8 s | 711.50 (711.5) | 647.00 | none | "No currency is printed: set the currency." | the 64.50 service charge shows as tips; 8 Chinese names, a few characters misread between reads; text `XXX` until set |
| Swiss | form / text / bot | 2.9 / 8.3 / 3.5 s | 54.50 (54.50) | 54.50 | CHF | none | "Latte Macchiato ×2", the date and time 2007-07-30 13:29:17 |

- **Web:** the form was filled every time, and Paste text previewed "Looks good" every time. **Bot:** one reply each, with the `<pre>` bill, the hint, the note the first time and then the footer, and the button, whose draft opened.
- **The times are the browser's round trip** for the web (the shrunk JPEG upload included) and the dev endpoint's for the bot. The model calls were 2.5–8.3 s; the tokens per call were about 2,700–4,200 in (the image) and 230–360 out.
- **How the model named discounts:** only Biedronka has one, and the model called it **"Rabat"** (the printed word) with −2.00. It didn't fold it into the item itself, with or without reasoning. "Rabat" is in T2's plain-discount list; the fix above handles where it is.
- **Warnings seen:** a folded discount and "no currency printed". With reasoning on, the Hong Kong `$13` in a line name made it "`$` could be several currencies". No `linesTotalMismatch`: every lines sum matched its total, less the Hong Kong service charge.
- **particle-ai/particle-1:free** (the brief's one try), as the primary with no fallback, on the four photos: three read correctly in **1.4–1.9 s**, and Biedronka got **429 (busy)** at once. Retried 20 s later, Biedronka read correctly in 1.7 s, with the best Polish ("ChlebPszen-Żyt550g", "Ser ż.Świat.", "Polędw kos"). The readings matched nemotron's.
- **google/gemma-4-31b-it:free:** **429 on all four** as the primary, and 429 in the direct probe too. Its free endpoint was saturated all afternoon.
- **The fallback path:** with gemma as the primary and particle as the fallback, the Swiss read got 429 from gemma, and OpenRouter answered with **particle-1** (1.8 s; the draft's `model` says so). The Hong Kong read got 429 from both, and the user got our `busy` message (503).
- **Should particle replace gemma? Yes, and both are kept:** `FallbackModels` is now `particle-ai/particle-1:free,google/gemma-4-31b-it:free`. Particle reads as well as nemotron and faster, but its free endpoint is sometimes busy too, so gemma stays as the last resort.
- **The app log** had one line per call (outcome, status, model, ms, tokens), with no key, image or receipt content.
- **The OpenRouter account's data policy setting** is for the user to check (not done here).

### Dropping the key
After the run, the stack was taken down with its volumes. No DebtBot container is left, and no remaining container's environment has the key. My shell never exported it: it was inline in the commands that needed it. `grep` for its prefix finds nothing in the worktree or the job's tmp folder. `git grep "sk-or-v1"` finds only T1's fake test key (`sk-or-v1-test-key-not-real`). The throwaway override held only the variable's name.

### Clean-up
The stacks are down with their volumes. `debtbot-main:local` and its source copy are removed, as is the e2e image after the last run. The build cache is pruned and `dotnet build-server shutdown` was run.

## Decisions
- **The e2e limits are 12/24, not lower:** the browser flows read 7 receipts as Anna, and the 429 check uses its own user (Lena), so it doesn't eat Anna's.
- **The discount rule change** (see "Fixes"): the user's rule is "right under an item → that item". T2's extra "plain Discount after the last item → spread" was a guess, and the first real receipt with a discount broke it. I kept a percentage that matches the whole receipt as the way to tell a receipt's discount there.
- **`Reasoning` off by default:** the measurements above. The readings without reasoning were as good on these four. The costs were raw quantities in names and quantity strings, which the normaliser now handles. It's one setting to turn back on (`low`, or empty for the default).
- **The fallback order** (see the real run).
- **The photos aren't committed:** they're CC BY-SA from Wikimedia Commons, named above, and 0.5–1.1 MB each.
- **Not changed:** `TimeoutSeconds` stays 45, because with reasoning off the slowest call was 8.3 s.

## Left open
- **The data policy setting** in the OpenRouter account: the user's to check.
- **The bot's photos were the 1920 px originals.** Telegram would send at most 1280 px. ImageMagick isn't on the machine, so the bot got the same files as the web's input; the web shrank them to 1600 px.
- **Small OCR slips in names** (Polish letters on nemotron, a few Chinese characters) are left for the user to edit; the amounts were right in every read.
- **Prompt and schema tokens:** our system prompt carries the schema twice (in the prompt for `json_object` models, and as `response_format`), about 1,500 tokens a call. Trimming it was out of scope.
- Carried over: the limiter and the drafts are per process.
