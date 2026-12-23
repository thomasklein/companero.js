import { createCompanero } from '../../lib/dom.mjs'

const companero = createCompanero()
const $log = document.querySelector(`.log`)
const $tools = document.querySelector(`.tools`)
const $courses = document.querySelector(`.courses`)

function log(message) {
  const $entry = document.createElement(`li`)

  $entry.textContent = message
  $log.prepend($entry)
}

companero.component(`map`, {
  mount({ params }) {
    log(`map ${params.city}: mounted, waits for consent`)
  },
  consent({ el, params }) {
    el.querySelector(`.placeholder`).textContent = `🗺️ Map of ${params.city} loaded`
    el.classList.add(`is-loaded`)
    log(`map ${params.city}: loaded after consent`)
  },
  unmount({ params }) {
    log(`map ${params.city}: unmounted`)
  }
})

companero.component(`ticker`, {
  mount(context) {
    const { el, signal } = context
    let seconds = 0

    context.isPaused = false

    const interval = setInterval(() => {
      if (!context.isPaused) {
        seconds += 1
        el.querySelector(`output`).textContent = `${seconds}s`
      }
    }, 1000)

    signal.addEventListener(`abort`, () => { clearInterval(interval) })
    log(`ticker: mounted`)
  },
  pause(context) {
    context.isPaused = true
    log(`ticker: paused`)
  },
  resume(context) {
    context.isPaused = false
    log(`ticker: resumed`)
  }
})

companero.component(`courses`, {
  mount({ el, registerTool, signal }) {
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
      execute({ text }) {
        // the browser doesn't check the input
        if (typeof text !== `string`) {
          throw new TypeError(`'text' has to be a string.`)
        }

        $input.value = text
        log(`courses: an agent filtered by '${text}'`)

        return filter(text)
      }
    })

    log(`courses: mounted`)
  },
  unmount() {
    log(`courses: unmounted`)
  }
})

const actions = {
  addMap() {
    document.querySelector(`.maps`).insertAdjacentHTML(`beforeend`, `
      <article data-components="map" data-component-param-map='{"city": "Bern"}'>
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

// Listing the tools is only for this page, so it handles both versions of the API itself.
const toolSource = window.ToolSource ? new window.ToolSource(window) : document.modelContext

async function showTools() {
  const tools = toolSource.tools ?? await toolSource.getTools()

  $tools.textContent = tools.map(({ name }) => name).join(`, `) || `none`
}

if (toolSource) {
  toolSource.addEventListener(window.ToolSource ? `change` : `toolchange`, showTools)
  showTools()
} else {
  $tools.textContent = `not supported by this browser`
}

companero.start()
