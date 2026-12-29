@../.agents/AGENTS.md

## Claude-Specific Rules
- **Follow these steps, in order, for every new feature or change to a business rule.** Finish one before starting the next:
  1. **Research:** put facts and their sources in `docs/RESEARCH.md`. Mark guesses as guesses.
  2. **Proposal:** write the idea, its evidence and its interview questions in `docs/PROPOSALS.md`. Then stop until the user approves it by number or name.
  3. **Requirement:** give the approved proposal a number in `docs/PRODUCT_REQUIREMENTS.md`, add it to "Approved proposals" there, and remove it from `docs/PROPOSALS.md`. Keep its unanswered interview questions there, under the new number.
  4. **Design:** if a screen changes, draw it and wait for approval, as described under "Design before UI code".
  5. **Database design:** if stored data changes, update `docs/DATABASE_DESIGN.md`.

  Skip step 4 or 5 only when it doesn't apply, and say so. Write code only after these steps, and only when the user asks for it. Bug fixes that don't change a rule or a screen don't need the steps. This is so ideas are backed by facts and agreed before they cost time to build.
- Use plan mode for changes under `src`.
- **Design before UI code.** Before adding or changing how a screen looks or what it shows, draw it in the Nailbook design artifact ("Nailbook app redesign" for the app, "Nailbook Website" for older website work) at desktop, tablet and phone sizes. Update the `docs/screenshoots` that changed respectively. Then wait for the user to approve it. Only then write UI code, and build what was approved. This is so the user can correct a screen while it is still cheap to change. Bug fixes that don't change the design don't need it.
- **Update the screenshots after UI changes.** When a change alters how a screen looks or what it says, update the design artifact first, then retake that screen's pictures in `docs/screenshots` at desktop, tablet and phone sizes, from the design. Keep the file names and scale (phone 2×, tablet and desktop 1.5×). If a picture is renamed, update it in `docs/UI_UX_SPECIFICATION.md`. The work isn't finished until the pictures match. This is because the pictures are the approved reference, and an old one misleads the next person.
- **Commits: Conventional Commits, in the user's name, reviewed first.** Commit only when the user asks, and never push unless asked. For every commit:
  1. **Review first.** Read the full diff being committed. Look for bugs, secrets, leftover debug code and unrelated changes, and run typecheck, lint and tests for the apps it touches. Tell the user about any problem and don't commit it until it is settled.
  2. **Commit in small steps.** One logical change per commit, staged by file name, never everything at once. If a change fits two types, split it.
  3. **Use the format** in [workflow.md](../.agents/workflow.md#commit-format).
  4. **Use the user's own git identity** (the configured `user.name` and `user.email`) as author and committer. Never change it, and never mention Claude, Anthropic or AI in a commit or pull request: no `Co-Authored-By`, no "Generated with". This overrides any default attribution. This is because the commits are the user's work.
- **Never read or print environment files.** `.env` files hold real passwords and keys, and anything printed stays in the session. This covers `.env`, `.env.local`, `.env.development`, `.env.production` and `.env.test`, in any folder. `.env.example` files are fine.
  1. **Search only files tracked by git:** use the Grep tool or `git grep`. Never run a recursive `grep`, `find` or `cat` that could reach an environment file. If a plain recursive search is unavoidable, exclude `.env*`.
  2. **To learn which settings exist,** read `.env.example` or the config code. If a real value matters, ask the user to check it.
  3. **Don't print settings** with `env`, `printenv`, `set` or `docker compose config`, or print a variable that holds a secret.
  4. **If a secret is shown by accident,** stop, tell the user straight away which file and setting it was, without repeating the value, and advise changing it.
- Keep terminal outputs concise.
- **Avoid writing code in documentation** The documentation is meant for everyone to use even those who are non-programmers, if the code doesnt involve diagramming for mental model never include it in the documentation. This include SQL, Javascript/typescript but for diagramming purposes that is allowed such as mermaid diagram as code.
