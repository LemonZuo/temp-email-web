/**
 * Sanitizes a mail body with DOMPurify and, unless `allowRemoteImages` is set, strips every
 * reference that could hit the network (img src, srcset, CSS url(), @import ...).
 * `blocked` counts how many references were removed. With `preserveDirection`, `direction` is the `dir` the mail
 * declared on `<html>` / `<body>` (lost with those elements when the body is serialized); `auto` is resolved to
 * `ltr` / `rtl` where the browser supports `:dir()`.
 */
export function blockRemoteContent(
  html: string,
  options?: { allowRemoteImages?: boolean; preserveDirection?: boolean },
): { html: string; blocked: number; direction?: string }
