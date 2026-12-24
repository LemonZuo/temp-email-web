# Upstream baseline / 上游基线

This frontend is a rewrite of the `frontend/` of
[dreamhunter2333/cloudflare_temp_email](https://github.com/dreamhunter2333/cloudflare_temp_email). The Worker
backend is used unchanged.

本仓库是对上游 `frontend/` 的重写，后端 Worker 直接沿用上游代码，未做修改。

## Baseline / 改造起点

| 项 | 值 |
|----|----|
| Upstream commit | [`a40a6b0`](https://github.com/dreamhunter2333/cloudflare_temp_email/commit/a40a6b0dd8edaacd69c8d8ac71e0d3796650fff9) `a40a6b0dd8edaacd69c8d8ac71e0d3796650fff9` |
| Commit title | `refactor: extract shared mail parser (#1251)` (2026-11-19) |
| Worker version | `v1.15.0` (`worker/src/constants.ts`) |
| DB schema | `v0.0.11` (latest patch `db/2026-11-18-address-expires-at.sql`) |
| Rewrite started | 2026-11-19 (first commit `bd1469c`) |

The API contract, storage keys and routes were taken from upstream at this commit (`frontend/src/` for UI behavior,
`worker/src/` for request/response shapes).

接口约定、浏览器存储键、路由都以这个提交为准：界面行为参考 `frontend/src/`，请求和返回结构参考 `worker/src/`。

## Synced upstream commits / 已同步的上游提交

Upstream commits after the baseline that were reviewed. Fill in a row for every later commit that touches
`frontend/`, `worker/src/` or `db/`.

基线之后已检查过的上游提交。后续凡是改到 `frontend/`、`worker/src/` 或 `db/` 的提交，都补一行。

| Upstream commit | Title | Impact on this repo / 对本仓库的影响 |
|-----------------|-------|------------------------------------|
| `665614b` | refactor: simplify shared address expiry handling (#1253) | `new_address` only accepts `expiresAt` (no `expiresIn`). Presets are now sent as an absolute ISO time (`src/lib/expiry.ts`), which also works with the baseline worker. |
| `50619c4` | refactor: extract address creation utilities (#1254) | Internal refactor, no API change. |
| `fde15f3` | feat: show expired pending-deletion status indicator in mailbox tables (#1257) | Ported: the expired badge in admin accounts and user addresses reads "已过期（待删除）" and turns on when the deadline passes while the page is open (`useNow`). User addresses also show it under the address on phones, where the expiry column is hidden. |
| `893e312` | fix: localize mailbox expiry labels (#1263) | de / es / ja / pt-BR strings only; this repo has zh / en. |
| `6174a46` | feat: add on-demand mail summaries and translation (#1255) | Ported: reader "摘要" / "翻译 · 显示原文" (`useMailProcessing`, `src/lib/mail-processing.ts`) when `/api/settings` returns `enableMailProcessing`; inbox of the current mailbox only. Translation language in Preferences (stored in `tm-prefs`, not upstream's `mailTranslationLanguage` key). Admin AI extract allowlist text now says it also covers summaries / translation. |
| `3eb06f8` | fix: Render plain-text mail without a white background in dark mode (#1268) | Plain-text mail already rendered as text here. Ported the related part: a mail with only one body always shows that body, and the text / HTML switch appears only when it has both (an HTML-only mail with "prefer plain text" used to show the raw source). |
| `c0f4021` | feat: Add server-side mail processing source (#1266) | Ported: with `enableMailProcessingReadFromServer` only `format` / `targetLanguage` are sent, and `cid:` images in the returned HTML are pointed at the parsed attachments. |
| `e6494c6` | fix: Unify mail AI processing limits (#1269) | Worker-side input limit; requests wait up to 125s (`ApiOptions.timeout`). |
| `d974d7b` | fix: lowercase requested address names with the default filter (#1259) | Worker only (uppercase letters are folded instead of dropped). |
| `dbc1742` | feat: store mail larger than the D1 row limit in chunks (#1258) | Worker + DB `v0.0.12`; no API change. After the backend upgrade the admin Database page asks for a migration. Chunked writes need `ENABLE_RAW_MAIL_CHUNKS`. |
| `49d682d` | fix: log the underlying error hidden behind the generic create-address failure (#1270) | Worker logging only. |
| `e6050f4` | fix: decode base64 attachments in /admin/send_mail_by_binding (#1272) | Endpoint not used by this frontend. |
| `36eac6e` | docs: clarify received-sender blocklist behavior (#1275) | Docs only. |
| `ec1b463` | feat: add browser-configured mail AI models (#1256) | Not ported. Only offered when a mailbox has no site model and the worker sets `ENABLE_CUSTOM_MAIL_PROCESSING` (`/api/settings` → `enableCustomMailProcessing`, `GET /api/mails/custom-model`, `POST /api/mails/:id/custom-model`). This site runs a site model, so its mailboxes never get it. |
| `e714f84` | fix: make PR-Agent repository contents read-only (#1278) | Upstream workflow only (it made the fork's scheduled sync fail; synced by hand). |
| `b4d99a4` | fix(i18n): escape literal @ in messages so every locale renders (#1279) | vue-i18n syntax; this repo has its own messages. |
| `be359ce` | docs: make English the default and add six-language documentation (#1277) | Docs only; the `/zh/` and `/en/` links in the address credential dialog still resolve. |
| `6a28168` | chore: upgrade dependencies and patch vulnerable XML parser (#1280) | Worker dependencies. Here: `dompurify` 3.4.18 → 3.5.1 (GHSA advisory for `SAFE_FOR_TEMPLATES`, not used here). |
| `1d165ff` | chore: upgrade AWS SDK for Workers (#1281) | Worker dependencies only. |
| `a0bc5ea` | fix: support Telegram webhook secret verification (#1282) | Worker only (`TELEGRAM_WEBHOOK_SECRET`); Telegram is not configured on this site. |
| `6ac0d58` | fix: sanitize sent mail previews (#1283) | Already the case here: sent mail HTML goes through `blockRemoteContent` and renders in the Shadow DOM `MailHtml`. |
| `9a294b6` | chore: define repository code ownership (#1284) | Upstream repo only. |
| `7145d48` | fix: wait for the user role before prompting for the admin password (#1285) | Already the case here: the console asks only after open settings and user settings are fetched (`features/admin/layout.tsx`). |
| `a0a5f7a` | docs: keep release notes and announcements in bullet form (#1286) | Docs only. |
| `415d0e6` | feat: upgrade version to v1.16.0 (#1287) | Version only; DB schema still `v0.0.12`. |
| `44e6a0e` | feat(frontend): add Arabic (ar) interface locale with RTL layout (#1276) | This repo has zh / en only. |
| `a716cd6` | fix: preserve email direction after HTML sanitization (#1289) | Ported: `remote-content-policy.js` taken over as is (`preserveDirection` returns the `dir` of `<html>` / `<body>`, `auto` resolved); the reader passes it to `MailHtml` (`dir` on `.mail-root`, `text-align: start`). Sent mail and compose preview do not use it, like upstream. |
| `8a3d5f9` | fix: fall back to default in getIntValue for malformed config (#1288) | Worker only. |
| `f6d86ee` | fix: preserve legacy integer config parsing (#1290) | Worker only. |
| `0beab4d` | fix: keep the Arabic language dropdown onscreen (#1291) | Arabic locale; not here. |
| `bb21347` | feat: complete localization across eleven languages (#1293) | Upstream locales / docs; this repo has zh / en. |
| `377b8b5` | feat: make inbox totals optional to reduce D1 reads (#1294) | Ported: the mailbox inbox requests `/api/mails?...&pagination=simple` (`{ results, hasMore }`, no count query) unless Preferences > Reading "显示收件箱邮件总数" (`inboxShowTotal`, off by default) is on. `useInfiniteList` takes either response; without a count the footer reads "已加载 n 封" until the end is reached. Admin / user center lists still count. An older worker ignores the parameter and the count path is used. |
| `c1ad9b2` | fix: clarify the inbox pagination setting (#1295) | Wording of the upstream setting; ours is "显示收件箱邮件总数" (infinite list, no pages). |
| `a5f3db6` | docs: add an AI agent deployment prompt (#1297) | Docs only. |
| `ecc8c4d` | fix: continue Telegram mail pushes after a delivery failure (#1296) | Worker only; Telegram is not configured on this site. |
| `e08c14c` | fix: block SSRF via user-configured webhook URLs (#1298) | Worker only: saving a webhook URL that points at a private / internal address now fails; the webhook pages show the worker's error as usual. |
| `eb0d6ea` | feat: improve Bark webhook preset to POST /push with device_key in body (#1299) | Ported: Bark preset posts to `https://api.day.app/push` with `device_key`, title, from / to and `${url}` (empty unless the worker sets `FRONTEND_URL`). |
| `8289fb9` | fix: allow custom mail model proxying without a global fetch flag (#1301) | Browser-configured models (not ported). |
| `27c89c9` | fix: let allowlisted mailboxes override the site model (#1302) | Browser-configured models (not ported): with `ENABLE_CUSTOM_MAIL_PROCESSING` a mailbox may now use its own model even when the site model is available. Still off on this site. |
| `4b15104` | feat: configure random address length and prefixes for admin mailbox creation (#1303) | Ported in admin "创建地址": the prefix switch always shows and takes a custom prefix (sent inside `name` with `enablePrefix: false`; blank uses the site prefix); single creation picks a typed or a random name; random names are letters of a set length (1–30, default 5, `src/lib/admin-address-name.ts`), unique within a batch (at most 26 one-letter names per domain); default batch count 5. The old fake-name generator is gone. Frontend only. |
| `3c9e1e2` | feat: add optional Miuix 3-pane frontend in miuix_frontend (#1305) | A separate optional frontend (`miuix_frontend/`); nothing to port. |
| `9d1b28a` | docs: add a Cloudflare Pages deployment guide for the Miuix frontend (#1307) | Docs only. |
| `0b09be0` | feat: add Vietnamese (vi) locale (#1306) | Interface locale not ported (zh / en here). The worker accepts `vi` as a translation target: added "Tiếng Việt" to `TRANSLATION_LANGUAGES`. |
| `ef563dc` | test: cover Vietnamese menu navigation and update changelogs (#1310) | Tests only. |
| `2f961f9` | fix: trim mailbox credentials before login (#1312) | Already trimmed here; a whitespace-only email in password login is now rejected before the request. |
| `d9f323b` | docs: protect local mailbox credentials and pin tested mail parsers (#1311) | Upstream agent skill docs only. |
| `40d34ed` | fix: rate limit password logins and use timing-safe comparisons (#1313) | Worker only. The login rate limit needs the `RATE_LIMITER` binding (not configured on this site). |
| `a102313` | fix: send the full certificate chain on IMAP STARTTLS (#1315) | SMTP / IMAP proxy only. |
| `54a7168` | fix(imap): stop logging IMAP passwords (#1318) | SMTP / IMAP proxy only. |
| `45e79bb` | fix(imap): hash plaintext address passwords before backend login (#1319) | SMTP / IMAP proxy only. |
| `36557c4` | docs: list core email features from GitHub About in the READMEs (#1320) | Docs only. |
| `74c21cc` | fix: refresh Turnstile after failed mailbox creation (#1321) | The create form already refreshed Turnstile after a failure; it now also stays disabled until the widget has a token. |
| `2d659f22` | docs: link to Cloudflare email sending options in the SMTP/IMAP proxy guide (#1324) | Docs only. |
| `ed17c685` | feat: add verification sender and mail provider fallbacks (#1322) | Ported: admin "用户设置" has "备用验证码发件人" (`fallbackEmailSenders`, shown while mail verification is on; saving without it used to reset the list). `SEND_MAIL_FALLBACK_PROVIDERS` is worker config only. |
| `892dbd31` | fix: use the allowlist dropdown for fallback verification senders (#1325) | Same field; ours is the existing `StringListInput`, malformed addresses are marked before saving. |
| `14a83bb7` | feat: add optional AI review for outgoing user mail (#1326) | Worker switch, off by default; not enabled on this site. |
| `e03b67f3` | fix: log original mail errors before fallback and on direct sends (#1327) | Worker logging only. |
| `2a8928ca` | feat: add opt-in Web Push notifications for new mail (#1300) | Ported (`src/lib/web-push.ts`, `public/web-push.js`): "新邮件通知" switch in "账户与安全", shown when `/open_api/settings` returns `webPushPublicKey`. Same `webPushBindings` storage as upstream. Differences: the service worker is registered only when the user turns it on; a refused request says why; clicking a notification of another mailbox switches to it; removing a local mailbox also turns its notifications off. Web app manifest and icons added (iOS needs them). Needs DB `v0.0.13` and the VAPID settings. |
| `ccf4c8cf` | fix: keep mailbox logout available and separate Telegram from Web Push (#1328) | Same behaviour here: leaving is immediate and the binding is cancelled in the background with the mailbox's own JWT; only a failure shows a warning. Hidden in the Telegram Mini App. |

**Last synced / 最近同步到:** `ccf4c8cf` (2026-12-24)

## How to sync / 同步方法

```bash
cd ../cloudflare_temp_email
git fetch origin
# Commits since the last synced one that may affect the frontend
git log --oneline ccf4c8cf..origin/main -- frontend/ worker/src/ db/
# API-level changes (request fields, responses, routes)
git diff ccf4c8cf origin/main -- worker/src | grep -E "^[+-].*(c\.req\.(json|query)|c\.json\(|\.(get|post|put|delete)\(')"
```

Port relevant changes, add rows to the table above and update "Last synced".

把需要的改动移植过来，在上表补记录，并更新"最近同步到"。

## Deployed backend / 线上后端

| Date | Worker version | Upstream commit |
|------|----------------|-----------------|
| 2026-11-20 | `v1.15.0` | `a40a6b0` (upgraded from `v1.13.0`) |
| 2026-12-05 | `v1.15.0` | `ddf4572` (DB schema `v0.0.12`, raw mail chunks) |
| 2026-12-07 | `v1.15.0` | `6a28168` (KV namespace bound) |
| 2026-12-10 | `v1.16.0` | `c1ad9b2` |
| 2026-12-14 | `v1.16.0` | `27c89c9` (weekly fork sync) |
| 2026-12-21 | `v1.16.0` | `36557c4` (weekly fork sync) |
