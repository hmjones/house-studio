const $ = selector => document.querySelector(selector)
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const menu = $('#menu')
function showNav(open) {
  $('#nav').classList.toggle('open', open)
  menu.setAttribute('aria-expanded', open)
}
menu.onclick = () => showNav(menu.getAttribute('aria-expanded') !== 'true')
$('#nav').onclick = () => showNav(false)
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $('#nav').classList.contains('open')) {
    showNav(false)
    menu.focus()
  }
})

for (const input of document.querySelectorAll('.compare input')) {
  const update = () => {
    input.parentElement.style.setProperty('--split', input.value + '%')
    input.setAttribute('aria-valuetext', (100 - input.value) + '% rendered')
  }
  input.oninput = update
  update()
}

// Each 5 × 5 sprite contains 25 successive model states captured in the editor.
const feet = inches => Math.floor(inches / 12) + '′ ' + inches % 12 + '″'
const demos = {
  wall: ['Room depth', n => feet(240 + n * 3)],
  pitch: ['Roof pitch', n => +(12 + n / 6).toFixed(2) + ' / 12'],
  window: ['Window width', n => feet(24 + n * 1.5)]
}
const frame = $('#frame'), slider = $('#progress'), motion = $('#motion')
let current = 'wall', anim, visible = false, playing = !reduced.matches, loaded = false
let position = 0, direction = 1
function paint(n) {
  frame.style.backgroundPosition = (n % 5) * 25 + '% ' + Math.floor(n / 5) * 25 + '%'
  slider.value = n
  slider.style.setProperty('--amount', n / 24 * 100 + '%')
  const value = demos[current][1](n)
  $('output').value = value
  slider.setAttribute('aria-valuetext', value)
}
function playback() {
  cancelAnimationFrame(anim)
  motion.setAttribute('aria-label', playing ? 'Pause demo' : 'Play demo')
  motion.querySelector('use').setAttribute('href', playing ? '#pause' : '#play')
  if (!playing || !visible || !loaded) return
  let last = performance.now()
  function step(now) {
    position += direction * Math.min(70, now - last) / 2700
    last = now
    if (position >= 1.35 || position <= -.35) direction *= -1
    const t = Math.min(1, Math.max(0, position))
    const n = Math.round(12 * (1 - Math.cos(Math.PI * t)))
    if (n !== slider.valueAsNumber) paint(n)
    anim = requestAnimationFrame(step)
  }
  anim = requestAnimationFrame(step)
}
function loadDemo(id) {
  loaded = false
  current = id
  playback()
  const image = new Image()
  image.onload = () => {
    if (current !== id) return
    frame.style.backgroundImage = 'url("' + image.src + '")'
    loaded = true
    playback()
  }
  image.src = 'assets/' + id + '.webp'
  position = 0
  direction = 1
  $('.controls label').textContent = demos[id][0]
  paint(0)
}
const edits = document.querySelectorAll('.edit button')
for (const button of edits) button.onclick = () => {
  const id = button.getAttribute('aria-controls')
  if (current === id) return
  for (const b of edits) {
    b.setAttribute('aria-expanded', b === button)
    b.nextElementSibling.hidden = b !== button
  }
  loadDemo(id)
}
motion.onclick = () => { playing = !playing; playback() }
slider.oninput = () => {
  playing = false
  playback()
  const n = slider.valueAsNumber
  position = Math.acos(1 - n / 12) / Math.PI
  direction = n === 24 ? -1 : 1
  paint(n)
}
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting
  playback()
}, {threshold: .15}).observe(frame)
new IntersectionObserver(([entry], observer) => {
  if (!entry.isIntersecting) return
  observer.disconnect()
  loadDemo(current)
}, {rootMargin:'500px'}).observe(frame)

const views = document.querySelectorAll('[data-view]')
for (const button of views) button.onclick = () => {
  for (const item of views) {
    item.setAttribute('aria-pressed', item === button)
    document.getElementById(item.dataset.view).setAttribute('aria-hidden', item !== button)
  }
}
