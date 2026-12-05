# Parallel Canvas

A canvas-first workspace for parallel AI builders, with four selectable uses: **live canvas**, **architecture**, **research boards**, and **website building**. GPT-6.2 Astra (low effort) plans; GPT-6.2 Sol (Ultrafast, low effort) builders work on dependency-aware tasks with their own visible cursors.

## Run

Node 22 or newer; no dependencies to install.

```sh
npm start
```

Open http://localhost:4318. Use the compact picker at the top left to switch workspaces. The small settings button opens the brief, mode, concurrency and session details. Controls close automatically when work starts. Choose **Offline demo** to test any workspace without API calls. Initial previews and demos are fixed examples, not model-generated responses to the current brief.

## Live canvas

Describe the result and select **Start building**. Astra plans the work, then Sol cursors immediately build independent pieces on one surface. A dependent cursor can connect or label those pieces once they are ready. The offline example draws three transit lines at once and finishes their shared interchange and legend.

### Try it on camera

Select **Live canvas**, **Live API**, and **3 cursors**. Paste this brief and start recording before you click **Start building**.

> Draw a retro pinball playfield called **Midnight Orbit**. Start three cursors together. On the left, build a cyan comet ramp. At the top right, build three coral planet bumpers with rings. Along the bottom, build a pair of gold flippers and a launch lane. When all three are done, trace one dotted silver ball path from the launcher, around the ramp, between the planets and back to the flippers. Add a single silver ball at the last dot. Use bold outlines and lettering big enough to read on a phone.

## Other workspaces

- **Architecture example:** the original shared SVG drawing canvas, pan/zoom, optional task-region guides, and SVG export.
- **Research board:** organizes the brief's evidence, hypotheses, open questions and proposed experiments. No web access is wired into this mode; its prompts prohibit fabricated citations. SVG export.
- **Website building:** workers create semantic sections of a styled landing page, with a final section depending on the others. Export produces a standalone HTML/CSS page. Buttons use local page anchors; there is no deployed site or backend/form submission.

Switching workspaces shows that workspace's example; current results are held in memory. Export anything you want to retain before switching or reloading.

## Live providers

Both roles use the OpenAI Responses API with the same server-side `OPENAI_API_KEY`. The server reads it from the environment or the ignored `.env.local` file on each request.

The planner uses `gpt-6.2-astra` with low reasoning effort and a strict JSON schema. Builders use `gpt-6.2-sol` with low reasoning effort and `service_tier: "ultrafast"`. There is no automatic model substitution or demo fallback. Provider-reported token usage and returned service tier are in Session details. Ultrafast is a premium tier. Stop aborts upstream requests, but already-incurred provider usage remains billable.

## Coordination and validation

The server validates graph IDs, bounds, references and acyclicity before dispatching. Tasks own their own layers, scenes or HTML sections. Completed direct dependencies are included in each downstream request. Actions are allowlisted data, not model-provided code or arbitrary HTML.

Video tasks are derived deterministically from the reviewed scenes: independent visual roots → captions → assembly. Validation enforces scene ownership, local timing, frame bounds, complete caption coverage, the exact approved voiceover wording, and approved scene ordering/transitions. A failed task's output is removed, dependent tasks block, and unrelated tasks can finish.

Limits: one active session per server; 2–6 builders; 12 tasks; 180 actions per task; 5-minute run timeout. Video: 2–5 scenes, 3–20 seconds each, 90 seconds total maximum. The planner has a 6,500-token output cap and each builder 10,000. Planning is one pass; automatic replanning and critique are not implemented.

The local server binds to loopback, allowlists public assets and rejects cross-origin requests. Keep it local; this is not a hosted multi-user service.

## Verification

```sh
npm test
```

26 automated tests use fixtures and mocked provider streams, including HTTP proof that planning makes zero builder calls and only explicit approval starts concurrent workers. No API credits are used by the test suite. See `VERIFICATION.md` for actual browser and live-provider checks.

[OpenAI Ultrafast](https://developers.openai.com/api/docs/guides/ultrafast-mode)
