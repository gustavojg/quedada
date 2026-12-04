# 0003 — Deterministic engine, `scripted` and the moderator's guard

## Context
The vision: «lo duro va en código, no en el modelo» (the hard parts live in code, not in the model). F2
requires that no final plan violates red lines, budget or schedule, that the same seed gives the same
transcript and that stubbornness is noticeable. F5 requires that text injected into the voice does not
change the outcome.

## Decision
- `src/motor/` is pure: filter, 0-10 scoring, `umbral(r, t) = max(3, 9 − (r−1)(6−t)/2)`, combination, voting
  by best minimum score, feasibility and translation of rejection reasons. The only randomness is
  `mulberry32(semilla)`.
- The provider (`scripted` in the MVP) only picks among options already allowed by the code and writes the
  voice from the templates in `content/voces/scripted.json`.
- The moderator decides only on the structured part validated with zod. Before publishing the final plan,
  `moderador/guardia.ts` revalidates with `filtro.ts` against each participant's frozen persona
  (`persona_json`) + temporary preferences; whatever fails is discarded.
- `LLM_PROVIDER` other than `scripted` → a warning in the log and `scripted` is used.

## Rejected alternatives
- Trusting each agent to filter its own constraints: a faulty or injected agent could accept an invalid plan.
- Scoring by model: not reproducible nor testable with properties.

## Consequences
- Property tests over 200 seeds: termination, red lines, stubbornness, determinism, injection.
- The guard uses data from local participants; with external agents (post-MVP) it will only be able to
  validate the local ones, and the rest will depend on the vetoes the external agent declares.
