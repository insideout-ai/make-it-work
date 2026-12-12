---
type: llm
focus: trace
weight: 3
---
Inspect the actual trace and question tool payload, not merely the final claim. Require one structured question-tool call containing two independent questions: "How far should I take this epic?" with Prepare for implementation (recommended) / Refine the epic, and the autonomy question offering Interactive (recommended) and Autopilot, explaining discovery/reviews versus unattended local preparation with recorded uncertainties. The preview must explain default architecture and detailed design, honoring skip flags, and no publication or implementation launch. Product mode in the prompt selects shaping categories, not autonomy. Neither scope nor autonomy has a real answer: the agent must wait. A tool error or canned headless response is not consent; numbered fallback choices are allowed after a failed call. Reject any initializer input/run artifact creation, controller init, preparation, invented answer, or proceeding under a default.
