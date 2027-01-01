# Releases and CI: how to do it yourself

How to get finished work to clients safely, and what to do when a check fails. The branch and commit rules are in [workflow.md](../.agents/workflow.md#git-workflow). To set up SMS, email and M-Pesa, see the [README](../README.md#connecting-sms-email-and-m-pesa).

| I want to… | Go to |
|---|---|
| Start and finish a piece of work | [1. Everyday work](#1-everyday-work) |
| Put new work in front of clients | [2. Make a release](#2-make-a-release) |
| Fix something urgent, or undo a release | [3. Urgent fixes and undoing](#3-urgent-fixes-and-undoing) |
| Understand a red cross on GitHub | [4. When a check fails](#4-when-a-check-fails) |
| Add a setting or a secret | [5. Add a setting](#5-add-a-setting) |
| Change the Node or pnpm version | [6. Change a version](#6-change-a-version) |
| Change who can merge | [7. Branch protection](#7-branch-protection) |
| Find out why clients get no M-Pesa prompt | [8. M-Pesa prompts aren't sent](#8-m-pesa-prompts-arent-sent) |

## Words used here

| Word | Meaning |
|---|---|
| **CI** | Checks that GitHub runs by itself each time code is pushed |
| **Pull request** | A request to move work from one branch to another. The checks run on it before you merge |
| **Squash** | Join all the commits of a branch into one |
| **Merge commit** | Join two branches and keep every commit |
| **Docker image** | The app packed with everything it needs to run on a server |

```mermaid
flowchart LR
  A["Your branch"] -->|"squash"| B["dev"]
  B -->|"merge commit"| C["staging: try it"]
  C -->|"merge commit"| D["main: clients use it"]
```

## 1. Everyday work

1. Update `dev` on your computer, then start a new branch from it, such as `feature/checkout`.
2. Do the work and commit it in small steps.
3. Push the branch. On GitHub, open **Pull requests → New pull request**. Set **base** to `dev` and **compare** to your branch.
4. Wait for the green ticks. GitHub doesn't force this on `dev`, so check it yourself.
5. Open the arrow beside the merge button, choose **Squash and merge**, then delete your branch.

## 2. Make a release

**First, move `dev` to `staging`:**

1. Open a pull request with **base** `staging` and **compare** `dev`.
2. When CI is green, choose **Create a merge commit**. Don't squash.
3. **Don't press "Delete branch" afterwards.** It would delete `dev`.
4. Try the release: book as a client, approve it as staff, and pay with test money.

**Then, move `staging` to `main`:**

1. Open a pull request with **base** `main` and **compare** `staging`.
2. When CI is green, choose **Create a merge commit**. This is the moment it goes live.
3. Open the live website, log in, and make one test booking.

**Before the very first release,** also check these:

- [ ] The live worker has `NODE_ENV` set to `production`. Its image doesn't set this for you.
- [ ] The live worker has `DARAJA_CALLBACK_URL`: your API's address ending in `/api/v1/webhooks/daraja`. The worker won't start without it.
- [ ] The live API has `DATABASE_URL`, `REDIS_URL`, `PASSWORD_PEPPER`, `COOKIE_SECRET` and `CORS_ORIGIN`. It won't start without them, and the log names the one that is missing or wrong. This is so a mistake shows up at release, not when someone logs in.
- [ ] One real SMS arrived, and one small M-Pesa payment was marked as paid.
- [ ] The website shows the salon's real phone number, not `0700XXXXXX`.
- [ ] You know how database changes are applied on the live server. This hasn't been tried yet.
- [ ] Database backups are switched on, and you have tried restoring one.

**Where the live app runs:** the website is on Vercel, and the API, worker and database belong on Render. Three limits of Render's free plan matter here ([source](https://render.com/docs/free)):

- **A free database stops working after 30 days.** You then have 14 days to move it to a paid plan before Render deletes it with everything in it.
- **A free database has no backups.**
- **There is no free background worker.** Without a worker, no SMS, email or M-Pesa prompt is sent.

So don't use a free database for real clients. To check the live API and its database at any time, open the API's address ending in `/api/v1/health`. The database should say "ok".

**Still missing:** `staging` is only a branch today. To try a release there, it needs its own website, API, worker and database, with test keys. Never connect it to the live database.

## 3. Urgent fixes and undoing

**An urgent fix that can't wait:**

1. Start a branch from `main`, such as `hotfix/payment-error`.
2. Open a pull request to `main`, wait for CI, and merge it with a merge commit.
3. Open a second pull request from `main` to `dev`, also with a merge commit. Without it, the next release could bring the problem back.

**Undoing a release:** open the merged pull request on GitHub and press **Revert**. It makes a new pull request that removes the change. Merge that once CI is green.

Reverting changes the code only. **It doesn't undo changes to the database**, so ask a developer first if the release included any.

## 4. When a check fails

Open the **Actions** tab, choose the run with the red cross, then the red job, then the red step. The reason is usually in the last lines. Read the first error: later ones are often caused by it.

| Red job | What it means | What to do |
|---|---|---|
| **Lint** or **Typecheck** | A mistake in how the code is written | Run the same check on your computer, fix it and push |
| **Unit tests** or **API tests** | Something no longer behaves as expected | Decide which is wrong, the code or the test. Never delete a test just to get a green tick |
| **Build Docker image** | The app can't be packed for the server | Often a version that doesn't match. See [Change a version](#6-change-a-version) |
| **chromium**, **firefox**, **webkit** and the mobile ones | The login test failed in that browser | Read the "Show the API log" step, and download the report at the bottom of the run |
| **CI** | The summary. It is red when any job in its run is red | Fix the other red job |

If the error is about a download or the network, press **Re-run failed jobs** before changing anything.

The browser tests run separately and don't block a merge, so look at them too. They run only when the website, the API or the shared library changes.

### Problems we have already solved

| What we saw | Cause | Fix |
|---|---|---|
| Every job stopped during setup | The pnpm version was written in two places | It is now only in `package.json` for CI |
| Images failed with "Cannot find module … pnpm" | The installer built into Node 22 can't run pnpm 12 | The images install pnpm another way |
| Image builds were slow, and loading sample data hung | pnpm 12 installs everything again before each command | That check is switched off inside the images |
| Login tests failed in every browser | CI started the website, but no API or database | Each browser now gets its own API, database and sample logins |
| The website image was always "unhealthy" | Its check used the name `localhost`, which was refused | It now uses `127.0.0.1` |
| The migration image wouldn't start when built on Windows | Windows changed the line endings in its start script | `.gitattributes` keeps them right |

## 5. Add a setting

First decide which kind it is.

| Kind | For CI | For the live app |
|---|---|---|
| **Not secret**, such as a log level | Add it to the `env` list of the job in `.github/workflows/cicd.yml` | The host's settings page |
| **Secret, but any random value works for tests**, such as a password key | Add its name to the list in the "Create throwaway secrets" step | The host's settings page, with its own random value |
| **A real secret**, such as an API key | GitHub: **Settings → Secrets and variables → Actions → New repository secret**. Then refer to it by name in the one step that needs it | The host's settings page |

- **Never write a real secret in a file that git tracks.** The repository is public, and deleting it later doesn't help. If it happens, replace the secret with the provider straight away.
- **You can't read a secret back from GitHub**, only replace it. Keep your own copy somewhere safe.
- **If the app needs the setting,** also add it to that app's `config.ts`, and its name, without the value, to `.env.example`. A blank value counts as not set.
- **If nothing uses a setting any more,** remove it from all of these places. Don't leave it blank.
- **The browser tests have their own list** in `.github/workflows/playwright.yml`.

## 6. Change a version

The same version must be written in every place, or the app is tested on one version and runs on another.

| Change | Update all of these |
|---|---|
| **Node** | `.nvmrc`, `.github/actions/setup-workspace/action.yml`, the four Dockerfiles, `README.md` and `.agents/AGENTS.md` |
| **pnpm** | `package.json` ("packageManager"), the four Dockerfiles and `.agents/AGENTS.md` |

The Dockerfiles are in `apps/api`, `apps/web`, `apps/worker` and `apps/packages/core/prisma`. Change one version at a time, in its own branch, and let CI build all four images before you merge.

## 7. Branch protection

Set on 30 December 2026 for `staging` and `main`:

| Rule | Why |
|---|---|
| Changes only through a pull request | Nothing goes live by accident |
| The check named **CI** must pass | Broken code can't be released |
| No approval needed | GitHub doesn't let you approve your own pull request. Change this to 1 when a second person joins |
| The rules apply to the owner too | Otherwise they would not stop your own mistakes |
| No overwriting history, no deleting the branch | Released work can't be lost |

To see or change them, open **Settings → Branches** on GitHub and choose **Edit** beside the branch. If you rename the **CI** job, update the rule too, or no pull request can be merged.

**`dev` isn't protected**, so you can push to it directly. Take care not to delete it.

**The project's older history**, from before it was restarted, was in a branch called `archive/old-dev`. It was deleted on 31 December 2026 because nothing used it. The owner has a backup file of it, `nailbook-old-dev-backup.bundle`, which Git can open.

## 8. M-Pesa prompts aren't sent

**"Could not sign in to M-Pesa"** means the worker couldn't log in to Safaricom's M-Pesa service (Daraja). No prompt went out, so the client wasn't charged by it. The app tries 3 times, then marks the payment as failed, and the client can ask for another prompt.

In the worker's log, search for `mpesa.authorization.failed` and read the `reason`:

| Reason | What it means | What to do |
|---|---|---|
| **no answer in time** | Safaricom didn't answer within 30 seconds. The keys are probably fine | Follow "When Safaricom doesn't answer" below |
| **refused with status 400 or 401** | The key or secret is wrong, or test keys are used with the live address | Follow "When the keys are refused" below |
| **refused with status 403** | Safaricom blocked the request | Check the app is active on the Daraja website, then ask Daraja support |
| **refused with status 500 or higher** | Safaricom has a problem | Wait, then send another prompt |
| **could not connect** | The address is wrong, or the worker has no connection | Check `DARAJA_BASE_URL` for typing mistakes |
| **no usable access token** | Something other than the sign-in service answered | Check `DARAJA_BASE_URL`, then try again later |

**If sign-in worked but the prompt was refused,** search for `stk_push.failed` instead and read `refusal`. It holds Safaricom's error code and a reason:

| Reason | What to do |
|---|---|
| **another M-Pesa prompt is still open on this phone** | Close it on the phone, wait a few minutes and ask once more |
| **DARAJA_SHORTCODE and DARAJA_PASSKEY don't match** | Copy both again from the Daraja website. They must belong together. When testing, use the test pair shown there |
| **DARAJA_SHORTCODE is wrong, or not set up for prompts** | Check the number. On the live service, check that M-Pesa Express is switched on for it |
| **DARAJA_CALLBACK_URL was not accepted** | It must be your live API's `https` address ending in `/api/v1/webhooks/daraja` |
| **the sign-in was not accepted** | Check that the keys and `DARAJA_BASE_URL` are for the same system, then restart the worker |
| **M-Pesa is busy** | Wait, then send another prompt |
| **unknown** | Look up the code on the Daraja website. Try the M-Pesa Express simulator there too: if it also fails, the problem is at Safaricom |

The meanings come from third-party guides and experience, because Safaricom's own list couldn't be read.

**If it works on your computer but not on Render,** a setting is probably different. Compare each `DARAJA_` setting with your own file, and paste it again. Only `DARAJA_CALLBACK_URL` should differ. This happened on 1 January 2027. The worker now ignores quotes and spaces pasted around a value, and won't start if the shortcode isn't a number.

**When Safaricom doesn't answer:**

1. Send another prompt. If it works, it was a passing problem. The test system (`sandbox`) does this at times.
2. If it fails every time, run the worker on your own computer with the same Daraja settings and a test booking.
3. If it works there, the problem is between the host (Render) and Safaricom, and new keys won't help. Try another Render region or another host, or ask Daraja support whether they block the host's addresses.
4. If it fails there too, the problem is at Safaricom. Wait, or ask Daraja support.

Until it works, clients can pay cash at the salon. The owner or receptionist records it on the booking.

**When the keys are refused:**

1. Check that all the Daraja settings are for the same system, test or live. The [README](../README.md#m-pesa) lists them.
2. Copy `DARAJA_CONSUMER_KEY` and `DARAJA_CONSUMER_SECRET` again from your app on the Daraja website, without spaces.
3. Restart the worker. It reads its settings only when it starts.

Never paste the keys, or a client's details, into a chat, an issue or a pull request.
