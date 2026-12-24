import { createCompanero } from '../lib/companero.js'
import { announceTools, isSupported } from '../lib/webmcp.js'

const companero = createCompanero()
const $log = document.querySelector(`.log`)
const $courses = document.querySelector(`.courses`)

function log(message) {
  const $entry = document.createElement(`li`)

  $entry.textContent = message
  $log.prepend($entry)
}

companero.component(`map`, ({ el, params }) => {
  log(`map ${params.city}: started, waits for consent`)

  return {
    consent() {
      el.querySelector(`.placeholder`).textContent = `🗺️ Map of ${params.city} loaded`
      el.classList.add(`is-loaded`)
      log(`map ${params.city}: loaded after consent`)
    },
    unmount() {
      log(`map ${params.city}: stopped`)
    }
  }
})

companero.component(`ticker`, ({ el, signal }) => {
  let isPaused = false
  let seconds = 0
  const interval = setInterval(() => {
    if (!isPaused) {
      seconds += 1
      el.querySelector(`output`).textContent = `${seconds}s`
    }
  }, 1000)

  signal.addEventListener(`abort`, () => { clearInterval(interval) })
  log(`ticker: started`)

  return {
    pause() {
      isPaused = true
      log(`ticker: paused`)
    },
    resume() {
      isPaused = false
      log(`ticker: resumed`)
    }
  }
})

companero.component(`courses`, ({ el, registerTool, signal }) => {
  const $input = el.querySelector(`input`)
  const filter = (text) => {
    const $items = [...el.querySelectorAll(`li`)]

    $items.forEach(($item) => {
      $item.hidden = !$item.textContent.toLowerCase().includes(text.trim().toLowerCase())
    })

    return $items.filter(($item) => !$item.hidden).map(($item) => $item.textContent)
  }

  $input.addEventListener(`input`, () => { filter($input.value) }, { signal })

  // offered to AI agents for as long as this component is on the page
  registerTool({
    name: `filter_courses`,
    title: `Filter courses`,
    description: `Filters the courses shown on this page by title and returns the matching titles.`,
    inputSchema: {
      type: `object`,
      properties: {
        text: { type: `string`, description: `Text to look for in the titles. An empty text shows all courses.` }
      },
      required: [`text`]
    },
    annotations: { effectHint: `none` },
    execute(input) {
      // the browser doesn't check the input
      const text = String(input.text ?? ``)

      $input.value = text
      log(`courses: an agent filtered by '${text}'`)

      return filter(text)
    }
  })
  log(`courses: started`)

  return {
    unmount() {
      log(`courses: stopped`)
    }
  }
})

// agents often don't look for tools on their own, so the page tells them
companero.component(`agent-note`, ({ el, signal }) => { announceTools(el, { signal }) })

const actions = {
  addMap() {
    document.querySelector(`.maps`).insertAdjacentHTML(`beforeend`, `
      <article data-components="map" data-params-map='{"city": "Bern"}'>
        <p class="placeholder">Map hidden until you give consent</p>
      </article>`)
  },
  consent: () => companero.run(`consent`, undefined, { keep: true }),
  pause: () => companero.run(`pause`),
  resume: () => companero.run(`resume`),
  toggleCourses() {
    if ($courses.isConnected) {
      $courses.remove()
    } else {
      document.querySelector(`main`).append($courses)
    }
  }
}

document.querySelector(`nav`).addEventListener(`click`, ({ target }) => { actions[target.dataset.action]?.() })
document.addEventListener(`visibilitychange`, () => { companero.run(document.hidden ? `pause` : `resume`) })

if (!isSupported()) {
  log(`WebMCP is off, turn it on with chrome://flags/#enable-webmcp-testing`)
}

companero.start()
