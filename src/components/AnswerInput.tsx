import { useLayoutEffect, type RefObject } from 'react'

type Editor = HTMLInputElement | HTMLTextAreaElement

function fitSentence(field: HTMLTextAreaElement) {
  const style = getComputedStyle(field)
  const maximum = parseFloat(style.lineHeight) * 5 + parseFloat(style.paddingTop) + parseFloat(style.paddingBottom)
  field.style.height = 'auto'
  field.style.height = `${Math.min(field.scrollHeight, maximum)}px`
  field.style.overflowY = field.scrollHeight > maximum ? 'auto' : 'hidden'
}

export function AnswerInput({ inputRef, multiline, value, locale, direction, placeholder, onChange, onSubmit }: {
  inputRef: RefObject<Editor | null>
  multiline: boolean
  value: string
  locale: string
  direction: 'ltr' | 'rtl'
  placeholder: string
  onChange: (value: string) => void
  onSubmit: () => void
}) {
  useLayoutEffect(() => {
    if (inputRef.current instanceof HTMLTextAreaElement) fitSentence(inputRef.current)
  }, [value, multiline, inputRef])
  useLayoutEffect(() => {
    const field = inputRef.current
    if (!(field instanceof HTMLTextAreaElement)) return
    let width = field.clientWidth
    const observer = new ResizeObserver(() => {
      if (field.clientWidth !== width) { width = field.clientWidth; fitSentence(field) }
    })
    observer.observe(field)
    return () => observer.disconnect()
  }, [multiline, inputRef])

  const props = {
    id: 'answer', value, lang: locale, dir: direction, placeholder,
    autoComplete: 'off', autoCorrect: 'off', autoCapitalize: 'off', spellCheck: false,
    enterKeyHint: 'go' as const, 'aria-describedby': 'answer-feedback',
    onChange: (event: React.ChangeEvent<Editor>) => onChange(event.target.value),
    onKeyDown: (event: React.KeyboardEvent<Editor>) => {
      if (event.key !== 'Enter') return
      // Safari can report the composition-ending Enter as keyCode 229.
      if (event.nativeEvent.isComposing || event.keyCode === 229) {
        if (!multiline) event.preventDefault()
        return
      }
      event.preventDefault()
      if (!event.repeat) onSubmit()
    },
  }
  return multiline
    ? <textarea {...props} ref={node => { inputRef.current = node }} rows={2} />
    : <input {...props} ref={node => { inputRef.current = node }} />
}
