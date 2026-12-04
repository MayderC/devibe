const copyButton = document.querySelector('[data-copy]')
const command = document.querySelector('#command')
const feedback = document.querySelector('.copy-feedback')

copyButton?.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(command.textContent)
    feedback.textContent = 'Comando copiado.'
  } catch {
    feedback.textContent = 'Selecciona el comando para copiarlo.'
  }
})
