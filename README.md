# Parallel AI Cursors

Give GPT and Claude the same prompt and watch their agents build side by side, each with its own cursor.

![Three agent cursors draw a wall, a courtyard tree, and a bed on the same floor plan](assets/cursors-drawing-floor-plan.gif)

## Install and run

With Node.js 22 or newer installed, clone the repository and start the server. The app uses Node’s built-in modules.

```sh
git clone https://github.com/diegocp01/parallel-ai-cursors.git
cd parallel-ai-cursors
npm start
```

Open [localhost:4318](http://localhost:4318/). Choose **Offline demo** to try the included examples without an API key.

For **Live API**, copy `.env.example` to `.env.local` and set `OPENAI_API_KEY` and `ANTHROPIC_API_KEY` there, or export both in the server’s shell before starting the app.

## Live canvas

Type your brief at the top left. Press **Enter** or click the arrow to start. Use **Shift+Enter** for a new line. Both planners receive the same brief and cursor limit. The first to finish waits with its planning timer frozen. Once both plans pass validation, the server starts both teams with a shared build clock. Each team works on its own canvas. A dependent cursor can connect or label those pieces once they are ready. The offline example prints Mount Fuji, a pagoda and cherry blossoms in parallel, then adds the fishing boats.

### Try it on camera

In **Settings**, select **Live canvas**, **Offline demo**, and **3 cursors**. Click **Run offline demo** to replay the Fuji print. To see a fresh interpretation, select **Live API** and start with this brief.

> Make a Japanese woodblock print of Mount Fuji at first light. Have three cursors work together: one cuts a snowcapped mountain and still blue lake, one builds a five-story vermilion pagoda on the far shore, and one prints a flowering cherry branch across the upper left. Once the lake is ready, add two small fishing boats.

## Architecture demo

Open **Settings**, choose **Architecture example**, select **Offline demo** and three cursors, then click **Run offline demo**. The README illustrates three edits on this courtyard house and slows the strokes so you can see where each cursor draws.

## Other workspaces

- **Architecture example:** the original shared SVG drawing canvas, pan/zoom, optional task-region guides, and SVG export.
- **Research board:** organizes the brief's evidence, hypotheses, open questions and proposed experiments. No web access is wired into this mode; its prompts prohibit fabricated citations. SVG export.
- **Website building:** workers create semantic sections of a styled landing page, with a final section depending on the others. Export produces a standalone HTML/CSS page. Buttons use local page anchors; there is no deployed site or backend/form submission.

Live canvas opens on a blank dotted grid. The other workspaces show their own examples. Results are held in memory. Export anything you want to retain before switching or reloading.

## Live providers

Node.js calls both APIs directly over HTTPS with built-in `fetch`. No SDK, local model or shell agent is required. The server reads `OPENAI_API_KEY` and `ANTHROPIC_API_KEY` from its environment or the ignored `.env.local` on every request. Both keys are required before either live planner runs.

| Team | API | Planner · medium effort | Executors · low effort |
| --- | --- | --- | --- |
| GPT | OpenAI Responses | `gpt-6.2-astra` | `gpt-6.2-sol`, `service_tier: "ultrafast"` |
| Claude | Anthropic Messages | `claude-fable-5-2` | `claude-opus-5-5`, `speed: "fast"` |

The effort labels match across providers, but each model determines how much reasoning it uses. Both speed options cost extra and require account access. The server never substitutes models or retries at standard speed. Choose **Astra** or **Fable** in Settings to inspect the plan, token usage and provider-reported speed, zoom or export that result. Offline demos replay the same scripted example on both sides.

## Coordination and validation

Both plans must have valid task IDs, regions and dependencies with no cycles. If either plan fails, neither team builds. Each scheduler dispatches independent tasks concurrently and passes completed work to its dependents. A failed task loses its output and blocks its dependents. Other independent tasks can finish. The server accepts only validated drawing or page actions.

The shared start measures local dispatch. Provider latency and the time to first stroke can differ. Build clocks stop when the server finishes each team's work, even if cursor animations are still playing. **Stop** cancels both teams. Usage already incurred can still be billed.

The server runs one comparison at a time with up to 12 minutes for planning and a fresh five minutes for building. Each side allows 2–6 simultaneous builders, up to 12 tasks and 180 actions per task. Output limits are 48,000 tokens (including reasoning) per comparison planner and 10,000 per builder. The higher ceiling can increase API spend. Session details separate planner input and output usage when reported. The legacy single-team and video endpoints retain their original OpenAI settings.

The local server binds to loopback, allowlists public assets and rejects cross-origin requests. Keep it local; this is not a hosted multi-user service.

## Verification

```sh
npm test
```

The automated tests use simulated provider responses and spend no API credits. They cover synchronized dispatch, independent task graphs, request settings and failure handling. See [verification notes](VERIFICATION.md) for the scope of browser and provider checks.

[OpenAI Ultrafast](https://developers.openai.com/api/docs/guides/ultrafast-mode) · [Anthropic Fast mode](https://platform.claude.com/docs/en/build-with-claude/fast-mode)
