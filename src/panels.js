import { portrait } from './icons.js'
import { names } from './identity.js'

// Both pickers use the same turntable. Prefix the online IDs because a closed
// native dialog can remain in the document while another one is open.
export function picker(content, online = false) {
  const prefix = online ? 'net-' : ''
  return `<div class="settings-layout">
    <div class="preview"><div id="${prefix}model" class="model"></div>
    <div><h2 id="${prefix}selected"></h2><span class="rotate-hint">左右拖动旋转</span></div></div>
    <div class="options">${content}</div></div>`
}

export function previewAnimal(dialog, preview, id) {
  const host = dialog.querySelector('.model')
  if (preview) preview(host, id)
  else host.innerHTML = portrait(id)
  dialog.querySelector('.preview h2').textContent = names[id]
  dialog.querySelector('.rotate-hint').hidden = !host.querySelector('canvas')
}

// Replacing an active input and calling focus() on a copy dismisses some
// mobile keyboards. Update its surrounding rows without detaching the field.
export function refreshDialog(dialog, html, preserve) {
  const field = document.activeElement
  if (!preserve || !dialog.contains(field) || !field.matches('input[id]')) {
    dialog.innerHTML = html
    return
  }
  const template = document.createElement('template')
  template.innerHTML = html
  let next = template.content.getElementById(field.id)
  let current = field
  const path = []
  while (current !== dialog && next && current.tagName === next.tagName) {
    path.push([current, next])
    current = current.parentNode
    next = next.parentNode
  }
  if (current !== dialog || next !== template.content) {
    dialog.replaceChildren(template.content)
    return
  }
  for (const [node, replacement] of path) {
    while (node.previousSibling) node.previousSibling.remove()
    while (node.nextSibling) node.nextSibling.remove()
    while (replacement.previousSibling) node.before(replacement.parentNode.firstChild)
    while (replacement.nextSibling) node.after(replacement.parentNode.lastChild)
  }
}

// On mobile the keyboard may resize and pan only the visual viewport. Keep
// the native dialog inside it without resizing the scene or recreating inputs.
export function fitDialogs() {
  const viewport = window.visualViewport
  if (!viewport) return
  const style = document.documentElement.style
  function fit() {
    style.setProperty('--view-top', viewport.offsetTop + 'px')
    style.setProperty('--view-height', viewport.height + 'px')
    document.documentElement.toggleAttribute('data-short-view', viewport.height < 240)
    const field = document.activeElement
    if (!field?.matches('dialog[open] input:not([type=range],[type=checkbox])')) return
    const row = field.closest('.net-line') ?? field.closest('label')
    const content = field.closest('.dialog-content')
    if (!row || !content) return
    const box = row.getBoundingClientRect(),
      port = content.getBoundingClientRect()
    if (box.bottom > port.bottom || box.top < port.top)
      content.scrollTop += (box.top + box.bottom - port.top - port.bottom) / 2
  }
  viewport.addEventListener('resize', fit)
  viewport.addEventListener('scroll', fit)
  document.addEventListener('focusin', fit)
  fit()
  return fit
}
