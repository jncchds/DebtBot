---
name: receipts-orchestration
description: "How the DebtBot receipts series (LLM receipt parse via OpenRouter, web and bot) is run: orchestrator 2d61b037, branch receipts, decisions and Progress"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 2d61b037-4fe9-4bda-b282-d89cc71bca09
  modified: 2026-11-28T21:08:48.077Z
---

The receipts series of DebtBot, started 2026-11-27 after series 2 (PR #35) and the receipt plan (PR #36) were merged to main. Run like [[series-2-orchestration]] and [[web-ui-orchestration]] with the `orchestrate-tasks` skill.

**Sessions**
- Orchestrator: "DebtBot orchestrator 3", id `2d61b037`, session id `2d61b037-4fe9-4bda-b282-d89cc71bca09`. Worktree `/mnt/git/DebtBot/.claude/worktrees/receipts`, branch `receipts` (from origin/main 1a65510, with origin/receipts-handoff merged in).
- "DebtBot orchestrator 2" (645e1162) is finished and wrote the handoff (`DebtBot.Doc/series-2/handoff-receipts-series.md`).
- Docs: `DebtBot.Doc/receipts/`. Spec: `DebtBot.Doc/series-2/receipt-parse.md`. Workers branch `task/NN-name` from local `receipts`. Draft PR: https://github.com/jncchds/DebtBot/pull/38.
- Don't touch prod; the user deploys it (publish.yml on main).

**Tasks:** T1 backend, T2 bot, T3 UI (mockups first), T4 e2e, docs, PR description and the real manual run.

**Decisions**
- 2026-11-24 (user, design): privacy note as written, shown every time; 10/h and 30/day per user; $10 of OpenRouter credits (about 1000 free requests a day); image never stored; result opens in Form or Text by a Profile setting with a per-receipt switch; bot in the same series; recheck the free models when building.
- Defaults I picked: the Profile "Receipts open in" setting is stored on the user server-side (T1 adds the migration), so it follows the user across devices.
- The API key is a secret: never committed, logged or shown in reports.
- 2026-11-27 (user): no key on the machine before T4; the user pastes it to the T4 worker for the manual run only, not kept anywhere. The manual run is the worker's alone: the web flow with the real key, and the bot through the real service with a fake Telegram update (no real Telegram photo).

**Progress**
- 2026-11-27: series set up (branch `receipts`, docs, memory, common.md with my ids); plan in `plan.md`; questions about the key and the manual run sent to the user.
- 2026-11-27: user answered (key only at T4, worker-only manual run); T1 brief committed; T1 (receipt backend) started as worker "DebtBot R T1 receipt backend", id bd813e8f.
- 2026-11-27: at the user's request (via session "DebtBot"), merged local main b34bff7 (build versioning, PR #37, not yet pushed to origin/main) into receipts. Keep the Dockerfile's VERSION/COMMIT ARGs and /p:Version /p:SourceRevisionId flags.
- 2026-11-27: T1 stopped on the usage limit, WIP 86c2b67 pushed (359/360 tests; models rechecked: nemotron default, gemma fallback stay). 2026-11-28 after a machine restart: resumed bd813e8f to fix the 413 test, docs, runtime check, report.
- 2026-11-28: T1 merged into receipts: OpenRouterClient, ReceiptService (JsonSchema.Net), normaliser, text builder, in-memory 15-min drafts, POST/GET Bills/receipt (413 via [DisableFormValueModelBinding]), in-memory per-user limiter, auth/config receiptParse+receiptModel, Profile receiptOpenIn (migration), Fake provider (Development only, fixture by file name). 360 .NET tests (I reran: 360/360); t1check 19/19. Worker bd813e8f stopped, worktree and branch removed. Notes: a browser over 5 MB may see a network error, treat as tooLarge; particle-1:free could replace the gemma fallback; limiter and drafts are per process.
- 2026-11-28 (user): discount lines are folded into lines server-side (item discount into the item above, whole-receipt discount spread in proportion; totals exact; a warning). Given to T2. My default: a `WebUrl` setting for the bot's web button, none → no button.
- 2026-11-28: T2 (receipt bot, plus discount folding) started as worker "DebtBot R T2 receipt bot", id c182b3bc.
- 2026-11-28: T2 merged into receipts: ReceiptDiscounts (discountFolded/Spread/Skipped, no negative lines), warning text on the server (`warning.message`), ReceiptPhotoHandler (private photos and image documents; groups only with a mention; /AddBill + text in <pre>, people hint, warnings, privacy note once per chat via TelegramChatStates migration), `DebtBot:WebUrl` for the button (localhost dropped), Development+admin-only `POST api/v1/dev/telegram/update` for T4's bot run. 425 .NET tests (I reran: 425/425); t2check 24/24. Worker c182b3bc stopped, cleaned up. Open for T4: how real models name discounts; WebUrl isn't in docker-compose.yml (add a commented line).
- 2026-11-28: T3 (receipt UI, mockups first) started as worker "DebtBot R T3 receipt UI", id 3b5c0327.
- 2026-11-28: T3 merged into receipts. User decisions in its mockups (round 3): no Form/Text switch, New bill fills the form and Paste text fills the text; the Profile setting is "New bill opens: Form / Paste text" (always shown, stored in receiptOpenIn, drives the sidebar link and the bot's link landing); Replace keeps people, clears payments. /bills/new/receipt, /bills/new/paste/receipt, ?receipt= load. vitest 165, .NET 425; I rebuilt the frontend and .NET and reran vitest. t3check 29/29. Worker 3b5c0327 stopped, cleaned up.
- 2026-11-28: T4 brief (e2e, upgrade, docs, PR description, real run with the user's pasted key) written; T4 started as worker "DebtBot R T4 receipt e2e", id 66a0fe06.
- 2026-11-28: T4 merged into receipts: receipts folded into web-ui/e2e (runs 2–5 API 100/100, browser 101/101), upgrade from local main 28/28. Real run with the user's key: 4 real receipts × web form, web text, bot = 12/12 OK in 2.5–8.3 s, nemotron, exact totals. Fixes from it: `Llm:Reasoning` default off (nemotron was 17–77 s), a plain discount under the last item comes off that item, comma before 4 digits is decimal, quantities read their first number. FallbackModels now particle-1 then gemma (gemma free 429 every time). 449 .NET tests (I reran: 449/449). PR #38 body set from `pr-description.md` via gh api PATCH. Worker 66a0fe06 stopped, cleaned up. The key is in no repo file, but it is in the T4 worker's session transcript (the user pasted it there; ~/.claude/projects/*task-04/66a0fe06-*.jsonl): told the user. Waiting for the user to say when to mark #38 ready.

**Why:** the user wants a clean context per task, mockup approval per view, and a durable record.
**How to apply:** follow this and the skill for every receipts task. Related: [[web-ui-palette]].
