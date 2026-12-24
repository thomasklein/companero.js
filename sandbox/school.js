// A page where tools are useful for agents: many courses, but only five at a time. Used by test/agents.mts.
import { createCompanero } from '../lib/companero.js'
import { announceTools } from '../lib/webmcp.js'

const days = [`Monday`, `Tuesday`, `Wednesday`, `Thursday`, `Friday`]
const titles = [
  `Pottery for beginners`, `Italian cooking`, `Pottery glazing`, `Night photography`,
  `Bread baking`, `Pottery wheel basics`, `Watercolour`, `Sewing`
]
const courses = Array.from({ length: 40 }, (_, i) => ({
  number: `C${101 + i}`,
  title: titles[i % 8],
  day: days[(i * 3) % 5],
  priceChf: 60 + (i * 37) % 90,
  freePlaces: (i * 5) % 7
}))
const findByTitle = (text) => courses.filter(({ title }) => title.toLowerCase().includes(text.toLowerCase()))
const companero = createCompanero()

companero.component(`courses`, ({ el, registerTool, signal }) => {
  let found = courses
  let start = 0

  function show() {
    el.querySelector(`ul`).replaceChildren(...found.slice(start, start + 5).map((course) => {
      const $item = document.createElement(`li`)

      $item.textContent = `${course.number} ${course.title}, ${course.day}, CHF ${course.priceChf}, ${course.freePlaces} free places`

      return $item
    }))
    el.querySelector(`output`).textContent = `${start + 1} to ${Math.min(start + 5, found.length)} of ${found.length}`
  }

  el.addEventListener(`submit`, (event) => {
    event.preventDefault()
    found = findByTitle(event.target.elements.text.value)
    start = 0
    show()
  }, { signal })
  el.addEventListener(`click`, ({ target }) => {
    const next = start + Number(target.dataset.step)

    if (next >= 0 && next < found.length) {
      start = next
      show()
    }
  }, { signal })
  show()

  registerTool({
    name: `find_courses`,
    title: `Find courses`,
    description: `Finds courses of this school. Returns number, title, day, price in CHF and free places of all matching courses.`,
    inputSchema: {
      type: `object`,
      properties: {
        text: { type: `string`, description: `Part of the title` },
        day: { type: `string`, enum: days },
        maxPriceChf: { type: `number` },
        minFreePlaces: { type: `integer` }
      }
    },
    annotations: { effectHint: `none` },
    execute({ text = ``, day, maxPriceChf = Infinity, minFreePlaces = 0 }) {
      if (day && !days.includes(day)) {
        return { problem: `There are only courses on ${days.join(`, `)}.` }
      }

      return findByTitle(String(text)).filter((course) => (
        (!day || course.day === day) && course.priceChf <= maxPriceChf && course.freePlaces >= minFreePlaces
      ))
    }
  })
})

companero.component(`booking`, ({ el, registerTool, signal }) => {
  const $status = el.querySelector(`[role=status]`)

  el.addEventListener(`submit`, (event) => {
    event.preventDefault()
    $status.textContent = `Booked. This is only a demo, nothing was paid.`
  }, { signal })

  registerTool({
    name: `prepare_booking`,
    title: `Prepare a booking`,
    description: `Fills in the booking form for a course. Does not book: the visitor checks the form and sends it.`,
    inputSchema: {
      type: `object`,
      properties: {
        course: { type: `string`, description: `Course number, like C101` },
        people: { type: `integer`, minimum: 1 }
      },
      required: [`course`, `people`]
    },
    annotations: { effectHint: `modifies` },
    execute({ course, people }) {
      const found = courses.find(({ number }) => number === course)

      if (!found) {
        return { problem: `There is no course ${course}.` }
      }
      if (!Number.isInteger(people) || people < 1 || people > found.freePlaces) {
        return { problem: `Choose 1 to ${found.freePlaces} people for ${course}.` }
      }

      el.elements.course.value = course
      el.elements.people.value = people
      $status.textContent = `Prepared for ${people} people. Please check and send.`

      return { prepared: found, people, next: `The visitor has to check the form and send it.` }
    }
  })
})

// test/agents.mts opens the page with '?b' to compare it without the note
if (location.search !== `?b`) {
  companero.component(`agent-note`, ({ el, signal }) => { announceTools(el, { signal }) })
}

companero.start()
