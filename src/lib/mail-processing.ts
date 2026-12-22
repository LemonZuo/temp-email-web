import DOMPurify from 'dompurify'
import { api } from './api'
import type { MailAttachment, ParsedMail } from './mail-parser'
import { blockRemoteContent } from './remote-content-policy'

/**
 * Site-provided AI summaries and translation (`POST /api/mails/:id/summarize|translate`, worker
 * `mails_api/mail_ai_processing_api.ts`). By default the browser sends the content it shows; with
 * `ENABLE_MAIL_PROCESSING_READ_FROM_SERVER` the worker parses the stored mail and only the format is sent.
 */

export type MailAction = 'summarize' | 'translate'

/** Target languages the worker accepts (`mail_ai_processing/index.ts` LANGUAGES). */
export const TRANSLATION_LANGUAGES = [
  { value: 'zh', label: '简体中文' },
  { value: 'en', label: 'English' },
  { value: 'ja', label: '日本語' },
  { value: 'de', label: 'Deutsch' },
  { value: 'es', label: 'Español' },
  { value: 'pt-br', label: 'Português (Brasil)' },
  { value: 'vi', label: 'Tiếng Việt' },
] as const

export type MailSummary = { text: string; language: string }

/** `html` when the HTML body was translated, `text` otherwise. */
export type MailTranslation = { subject: string; text?: string; html?: string; language: string }

/** The worker allows up to 120s for the model. */
const PROCESSING_TIMEOUT_MS = 125_000

const BLOCK_TAGS = ['p', 'div', 'br', 'li', 'tr', 'td', 'th', 'blockquote', 'pre', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']

/**
 * Plain text for the model: the text part when there is one (summaries), otherwise the HTML body as text with line
 * breaks after blocks. For translation, link targets are kept next to the link text so they survive.
 */
function mailText(mail: ParsedMail, translate: boolean): string {
  const text = mail.text.trim()
  if ((!translate && text) || !mail.message) return text
  const content = DOMPurify.sanitize(mail.message, {
    RETURN_DOM_FRAGMENT: true,
    ALLOWED_TAGS: ['a', 'table', 'thead', 'tbody', 'tfoot', 'ul', 'ol', ...BLOCK_TAGS],
    ALLOWED_ATTR: ['href'],
  })
  if (!content) return text
  if (translate) {
    for (const link of content.querySelectorAll('a[href]')) {
      const href = link.getAttribute('href')!.trim()
      if (/^https?:\/\//i.test(href) && !link.textContent?.includes(href)) link.after(` (${href})`)
    }
  }
  for (const block of content.querySelectorAll(BLOCK_TAGS.join(','))) block.after('\n')
  return content.textContent?.trim() || text
}

/** Sanitized HTML body to translate, or '' when there is no HTML with real elements. */
function translationHtml(mail: ParsedMail): string {
  if (!mail.message) return ''
  const template = document.createElement('template')
  template.innerHTML = blockRemoteContent(mail.message, { allowRemoteImages: true }).html
  return template.content.querySelector('*:not(br)') ? template.innerHTML : ''
}

/** HTML parsed by the worker still points inline images at `cid:`; point them at the attachments shown here. */
function restoreInlineImages(html: string, attachments: MailAttachment[]): string {
  if (!html || !attachments.length) return html
  const template = document.createElement('template')
  template.innerHTML = html
  for (const [selector, attribute] of [
    ['img[src^="cid:" i]', 'src'],
    ['[background^="cid:" i]', 'background'],
  ] as const) {
    for (const element of template.content.querySelectorAll(selector)) {
      const id = element.getAttribute(attribute)!.slice(4)
      const attachment = attachments.find((a) => a.id === id)
      if (attachment) element.setAttribute(attribute, attachment.url)
    }
  }
  return template.innerHTML
}

type RequestOptions = {
  /** The reader shows the plain-text body (translate that instead of the HTML) */
  showText: boolean
  /** '' = the worker uses the interface language (`x-lang`) */
  targetLanguage: string
  readFromServer: boolean
}

function requestBody(mail: ParsedMail, action: MailAction, { showText, targetLanguage, readFromServer }: RequestOptions) {
  const translate = action === 'translate'
  const language = translate && targetLanguage ? { targetLanguage } : {}
  if (readFromServer) return translate ? { format: showText ? 'text' : 'html', ...language } : {}
  const html = translate && !showText ? translationHtml(mail) : ''
  const content = html ? { html } : { text: translate && showText ? mail.text.trim() : mailText(mail, translate) }
  return { subject: mail.subject, ...content, ...language }
}

export async function summarizeMail(mail: ParsedMail, options: RequestOptions): Promise<string> {
  const { text } = await api.post<{ text: string }>(`/api/mails/${mail.id}/summarize`, requestBody(mail, 'summarize', options), {
    timeout: PROCESSING_TIMEOUT_MS,
  })
  return text
}

export async function translateMail(mail: ParsedMail, options: RequestOptions): Promise<Omit<MailTranslation, 'language'>> {
  const result = await api.post<{ subject: string; text?: string; html?: string }>(
    `/api/mails/${mail.id}/translate`,
    requestBody(mail, 'translate', options),
    { timeout: PROCESSING_TIMEOUT_MS },
  )
  if (typeof result.html === 'string') {
    return { subject: result.subject, html: options.readFromServer ? restoreInlineImages(result.html, mail.attachments) : result.html }
  }
  return { subject: result.subject, text: result.text ?? '' }
}
