// A page where tools are useful for agents: many courses, but only five at a time. Used by test/agents.mts.
import { createCompanero } from '../lib/companero.js'
import { announceTools } from '../lib/webmcp.js'

const days = [`Monday`, `Tuesday`, `Wednesday`, `Thursday`, `Friday`]
const courses = [...document.querySelectorAll(`tbody tr`)].map((row) => {
  const [number, title, day, price, places] = [...row.cells].map((cell) => cell.textContent)

  // '5 free' and 'CHF 60', because some agents get the cells without the table around them
  return { number, title, day, priceChf: Number(price.replace(`CHF `, ``)), freePlaces: parseInt(places, 10) }
})
const findByTitle = (text) => courses.filter(({ title }) => title.toLowerCase().includes(text.toLowerCase()))
const companero = createCompanero()

companero.component(`courses`, ({ el, registerTool, signal }) => {
  let found = courses
  let start = 0

  function show() {
    const visible = found.slice(start, start + 5).map(({ number }) => number)

    for (const row of el.querySelectorAll(`tbody tr`)) {
      row.hidden = !visible.includes(row.cells[0].textContent)
    }
    el.querySelector(`output`).textContent = found.length
      ? `${start + 1} to ${start + visible.length} of ${found.length}`
      : `No courses found`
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
  // search and paging only work with this script
  el.querySelectorAll(`form, p`).forEach((controls) => { controls.hidden = false })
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
