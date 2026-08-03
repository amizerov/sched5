(() => {
  const resetTimers = new WeakMap()

  function fallbackCopy(text) {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const copied = document.execCommand('copy')
    textarea.remove()
    if (!copied) throw new Error('Copy command was rejected')
  }

  async function copyText(text) {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return
    }
    fallbackCopy(text)
  }

  function setButtonState(button, copied) {
    const message = copied ? 'Код скопирован' : 'Скопировать код'
    button.classList.toggle('is-copied', copied)
    button.setAttribute('aria-label', message)
    button.setAttribute('title', message)
    const status = button.querySelector('.copy-status')
    if (status) status.textContent = message
  }

  document.addEventListener('click', async (event) => {
    const button = event.target.closest?.('.copy-code-button')
    if (!button) return
    const code = button.closest('.code-block')?.querySelector('pre code')
    if (!code) return

    try {
      await copyText(code.textContent || '')
      const previousTimer = resetTimers.get(button)
      if (previousTimer) window.clearTimeout(previousTimer)
      setButtonState(button, true)
      resetTimers.set(button, window.setTimeout(() => {
        setButtonState(button, false)
        resetTimers.delete(button)
      }, 5000))
    } catch {
      button.setAttribute('aria-label', 'Не удалось скопировать код')
      button.setAttribute('title', 'Не удалось скопировать код')
    }
  })
})()
