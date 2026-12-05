import { useRef, useState } from 'react'
import { useLocale } from '@/i18n'
import { errorMessage } from '@/lib/format'
import type { ParsedMail } from '@/lib/mail-parser'
import { summarizeMail, translateMail, type MailAction, type MailSummary, type MailTranslation } from '@/lib/mail-processing'
import { usePrefs } from '@/store/prefs'

/**
 * Summary / translation state of one open mail (the reader is keyed by mail id, so it starts empty for each mail).
 * One request at a time; "translate" again while a translation is shown goes back to the original.
 */
export function useMailProcessing(mail: ParsedMail, { showText, readFromServer }: { showText: boolean; readFromServer: boolean }) {
  const locale = useLocale()
  const targetLanguage = usePrefs((s) => s.mailTranslationLanguage)
  const [pending, setPending] = useState<MailAction | null>(null)
  const [summary, setSummary] = useState<MailSummary | null>(null)
  const [translation, setTranslation] = useState<MailTranslation | null>(null)
  const [error, setError] = useState('')
  // Bumped to drop the result of a request that no longer applies
  const request = useRef(0)

  const run = async (action: MailAction) => {
    if (action === 'translate' && translation) {
      setTranslation(null)
      setError('')
      return
    }
    if (pending) return
    const id = ++request.current
    setError('')
    setPending(action)
    if (action === 'summarize') setSummary(null)
    const options = { showText, targetLanguage, readFromServer }
    try {
      if (action === 'summarize') {
        const text = await summarizeMail(mail, options)
        if (request.current === id) setSummary({ text, language: locale })
      } else {
        const result = await translateMail(mail, options)
        if (request.current === id) setTranslation({ ...result, language: targetLanguage || locale })
      }
    } catch (e) {
      if (request.current === id) setError(errorMessage(e))
    } finally {
      if (request.current === id) setPending(null)
    }
  }

  /** The body switched between HTML and plain text: a translation of the other view no longer applies. */
  const resetTranslation = () => {
    if (pending === 'translate') {
      request.current++
      setPending(null)
    }
    setTranslation(null)
  }

  return { pending, summary, translation, error, run, closeSummary: () => setSummary(null), resetTranslation }
}
