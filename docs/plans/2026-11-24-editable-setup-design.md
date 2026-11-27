# Editable, reusable setup - design

Goal: a teacher can maintain the tool herself across reloads and school years: her edits persist,
grades/classes and subjects are editable, and a new year starts clean.

## Decisions

1. **Autosave to localStorage.** Key `pullout-sched:setup:v1`, shape identical to the Save-setup
   JSON (`{students, grades, settings, seed}`). Saved after any `change`/`click` in the page
   (deferred one tick so inline handlers run first), after `generate()`, and after a file load.
   Restored on boot through the same path as Load setup. Storage access is try/catch; a header
   status line says "Saved on this computer" or "Can't save in this browser - use Save setup".
   File Save/Load stay as backup and machine-to-machine transfer.
2. **"Forget this computer"** control clears the stored copy (shared-computer privacy; risk is
   introduced by #1).
3. **"Start new year"** (Students tab): confirm, offer a backup download, then clear students only.
   Grades, subjects, rules, blocked times are kept. Built-in defaults unchanged.
4. **Editable grades/classes.** Each grade row: stable internal `id`, editable `label`, `num`
   (grade level PreK=-1, K=0 .. 12) used for `maxGradeGap`, plus existing times. Add/remove rows;
   removal blocked while students are assigned (message lists them). `compatible()` takes `grades`
   and uses `num`; fallback parses the id (old saves). Fixes latent bug: non-numeric grade ids gave
   `NaN` gaps, which silently passed the grade-gap check. Student cards/tables show the label.
5. **Editable subjects** in `settings.subjects` (default: current 5). Rename propagates to student
   needs; removal blocked while in use. Colors unchanged (`subjClass` substring match; others get
   "Other").
6. **`normalizeSetup(data)`** in the solver block: validates a setup object (throws on missing
   students/grades/settings), merges settings over `defaultSettings()`, fills grade `num`, returns
   `{students, grades, settings, seed}`. Used by file load and localStorage restore.

## Testing

- New `test/config.test.js` (node): grade-level lookup incl. NaN case, homeroom grades,
  `normalizeSetup` migration of old saves and rejection of bad input, solver still feasible with
  relabeled grades.
- Existing `lunch.test.js` and `week.test.js` must stay green unchanged.
- Headless chromium with a persistent `--user-data-dir`: edit -> reload -> edit survives.
