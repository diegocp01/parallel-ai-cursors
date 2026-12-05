# Parallel AI Cursors

GPT-6.2 Astra plans the work, then GPT-6.2 Sol agents draw together on one canvas, each with its own cursor.

![Three agent cursors draw a wall, a courtyard tree, and a bed on the same floor plan](assets/cursors-drawing-floor-plan.gif)

## Install and run

With Node.js 22 or newer installed, clone the repository and start the server. The app uses Node’s built-in modules.

```sh
git clone https://github.com/diegocp01/parallel-ai-cursors.git
cd parallel-ai-cursors
npm start
```

Open [localhost:4318](http://localhost:4318/). Choose **Offline demo** to try the included examples without an API key.

For **Live API**, copy `.env.example` to `.env.local` and set `OPENAI_API_KEY` there, or export it in the server’s shell before starting the app.

## Live canvas

Describe the result and select **Start building**. Astra plans the work, then Sol cursors immediately build independent pieces on one surface. A dependent cursor can connect or label those pieces once they are ready. The offline example prints Mount Fuji, a pagoda and cherry blossoms in parallel, then adds the fishing boats.

### Try it on camera

Select **Live canvas**, **Offline demo**, and **3 cursors** to replay the Fuji print. To see a fresh interpretation, select **Live API** and start with this brief.

> Make a Japanese woodblock print of Mount Fuji at first light. Have three cursors work together: one cuts a snowcapped mountain and still blue lake, one builds a five-story vermilion pagoda on the far shore, and one prints a flowering cherry branch across the upper left. Once the lake is ready, add two small fishing boats.

## Architecture demo

Choose **Architecture example**, open controls, select **Offline demo** and three cursors, then click **Run offline demo**. The README illustrates three edits on this courtyard house and slows the strokes so you can see where each cursor draws.

## Other workspaces

- **Architecture example:** the original shared SVG drawing canvas, pan/zoom, optional task-region guides, and SVG export.
- **Research board:** organizes the brief's evidence, hypotheses, open questions and proposed experiments. No web access is wired into this mode; its prompts prohibit fabricated citations. SVG export.
- **Website building:** workers create semantic sections of a styled landing page, with a final section depending on the others. Export produces a standalone HTML/CSS page. Buttons use local page anchors; there is no deployed site or backend/form submission.

Live canvas opens on a blank dotted grid. The other workspaces show their own examples. Results are held in memory. Export anything you want to retain before switching or reloading.

## Live providers

The local Node.js server calls the OpenAI Responses API directly with its built-in `fetch`. Both roles use the same server-side `OPENAI_API_KEY`. The server reads it from the environment or the ignored `.env.local` file on each request.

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

26 automated tests use fixtures and mocked provider streams, including HTTP proof that planning makes zero builder calls and only explicit approval starts concurrent workers. No API credits are used by the test suite. See [VERIFICATION.md](VERIFICATION.md) for actual browser and live-provider checks.

[OpenAI Ultrafast](https://developers.openai.com/api/docs/guides/ultrafast-mode)
