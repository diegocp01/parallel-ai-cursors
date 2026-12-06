# Verification — November 14, 2026

- 14 automated tests passed, covering actual scheduler overlap, dependency handoffs, failure rollback and blocking, cancellation, invalid plans, safe geometry, byte-split streaming, provider request contracts, truncation, and local HTTP boundaries.
- One real OpenAI `gpt-6.1-sol` request completed with returned `service_tier: ultrafast`: six validated shapes, 765 total tokens, 1,884 ms wall time. This was a small builder check with a supplied fixture plan, not a full two-provider session.
- Full Anthropic planning is untested live: the user will add the Anthropic API key later. Its request contract and streaming behavior are covered by mocked tests.
- Browser demo completed all six tasks and 170 shapes, with three concurrent drawing cursors observed. Stop halted a session mid-drawing and a subsequent run completed.
- Zoom, fit, region visibility, and SVG download worked. The export parsed as XML with six task layers and no script elements.
- After the requested UI simplification, the canvas fills the window, controls open from a single button and close automatically during a run, and the demo again completed all 170 shapes with no captured browser warnings or errors.
- Final screenshot: `review/canvas-only.png` (ignored local review artifact).

## Video approval and use-case expansion

- 26 tests passed, including 12 new tests for approval/revision/single-use/expiry, canonical edited plan handoff, per-scene worker ownership, exact voiceover preservation, timing and sequencing, and every mode's no-API demo path.
- HTTP integration test: live-provider mocks show one planner call and zero builder calls at review; explicit approval then executes nine builder tasks with a peak of three simultaneous calls and actual predecessor geometry.
- Browser: all four use cases are selectable. Video review displayed zero active builders. Edited scene title and voiceover were preserved in the build and captions. Three visible scene cursors and three active tasks were observed simultaneously after approval.
- Browser: video playback advanced from 12 to 15 seconds; timeline scene buttons seek to the expected boundaries. An actual silent WebM download was verified as VP9, 1920×1080, 720 encoded video frames, final timestamp 23,987 ms (~24 seconds), 1,961,362 bytes.
- Browser: website demo ran with three visible concurrent cursors, completed all sections, and downloaded standalone HTML. Research-board demo completed successfully. No browser errors/warnings were captured.
- No live generation calls were made for this expansion. Anthropic key remains absent; the full live planner-to-video chain is untested. Existing real Sol Ultrafast smoke check is recorded above.
- Review artifacts: `review/video-plan.png`, `review/video-building.png`. Voiceover audio is not generated; scripts, captions, and silent film export are the implemented scope.

## GPT and Claude comparison · December 5, 2026

All 29 tests passed with simulated provider responses. Chrome showed no cursors while one planner was waiting, then both teams drawing. Checked the side-by-side and phone layouts, all four workspaces, and the Claude-side HTML download. The local server had no Anthropic key, so the live comparison and account access to Fast mode remain unverified.

### Planning limit follow-up

The revised Fable planner completed one live office-layout request at high effort in 194 seconds. It produced a valid eight-task graph and reported 1,278 input and 18,308 output tokens. No executors ran in that check. The original interruption's stop code was unavailable. All 30 offline tests passed. A Chrome check simulated a token-limit stop, verified the token breakdown and preserved prompt, then completed a synchronized retry.
