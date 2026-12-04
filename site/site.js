const copyButton = document.querySelector('[data-copy]')
const command = document.querySelector('#command')
const feedback = document.querySelector('.copy-feedback')
const theme = document.querySelector('[data-ui-theme]')

try {
  const saved = localStorage.getItem('devibe-theme')
  if ([...theme.options].some(option => option.value === saved)) theme.value = saved
} catch {}
document.documentElement.dataset.devibeTheme = theme.value
theme.addEventListener('change', () => {
  document.documentElement.dataset.devibeTheme = theme.value
  try { localStorage.setItem('devibe-theme', theme.value) } catch {}
})

copyButton?.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(command.textContent)
    feedback.textContent = 'Comando copiado.'
  } catch {
    feedback.textContent = 'Selecciona el comando para copiarlo.'
  }
})
