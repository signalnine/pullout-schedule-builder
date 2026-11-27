# Pullout Schedule Builder

A weekly schedule builder for special-ed pullout services. Enter your caseload (weekly IEP minutes, who can and can't be grouped together) and your school's bell schedule. It finds a week that delivers every student's minutes without touching their lunch or specials, and it keeps your own lunch clear.

It's one HTML file with no install, no account, and no server. Student data never leaves your browser.

## Try it

**Live demo:** <https://rowan-schedule.signalnine.net/?demo> (made-up students; nothing you change is saved).

To use it for real, open that page without `?demo`, or download `pullout-schedule-builder.html` and open it in any modern browser. A blank page offers **Try the demo** too.

## What it handles

- **IEP minutes:** weekly minutes per subject, split into sessions across the days you see students (4- or 5-day week). A minutes check shows anyone who comes up short.
- **Grouping rules:** per student, choose *always alone*, *alone unless with someone you list*, or *can be grouped*. Add *never group with* pairs, which are hard safety rules the schedule never breaks. Set limits for group size, grade span, and academic-level gap.
- **Bell schedule:** each grade or class has its own earliest pull time, lunch, and specials. Two homerooms with different lunches can be two rows at the same grade level. Pulls can cut into specials by a few minutes only if you allow it.
- **Your time:** a protected lunch placed somewhere in a window you choose, plus blocked times for duties and meetings.
- **Output:** a week-at-a-glance grid, landscape printing, and copy-as-text for email.

## Your data

- **Saved automatically, on this computer only.** Changes are kept in your browser's local storage, so the page remembers your setup between visits. Nothing is uploaded anywhere.
- **Save setup / Load setup** downloads your setup as a `.json` file and opens it again. Use it for backups or to move to another computer.
- **Forget this computer** wipes the saved copy. Use it on a shared computer.
- **Start new year** clears your students but keeps grade times, subjects, and rules.

The page works offline once it's open. It loads nothing from the internet: no fonts, scripts, or analytics.

## Hosting it

It's a static file. Put it on any web server, or share the file itself.

## Development

There's no build step and there are no dependencies. Tests need Node.js 22+ (the browser test uses its built-in `WebSocket`).

```sh
node test/lunch.test.js       # teacher-lunch placement
node test/week.test.js        # school-week rules and unscheduled-minutes reporting
node test/config.test.js      # editable grades and subjects, setup-file migration, demo caseload
node test/browser.e2e.js      # drives headless Chromium: demo, autosave, reload, new year, forget
```

`browser.e2e.js` uses a Playwright-installed Chromium if it finds one. Otherwise set `CHROME=/path/to/chrome`.

The first `<script>` block in the HTML is the solver. It's pure JavaScript with no DOM access, and `test/harness.js` loads it into Node so the scheduling logic can be tested without a browser. The second block is the UI.

## License

MIT. See [LICENSE](LICENSE).
