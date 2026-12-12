export const button = (act, label, cls = '') =>
  `<button class="${cls}" data-act="${act}">${label}</button>`
export const row = (key, value) => `<div class="row"><span>${key}</span><b>${value}</b></div>`
export const actions = (...all) => '<div class="actions">' + all.join('') + '</div>'
