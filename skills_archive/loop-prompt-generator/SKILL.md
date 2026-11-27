---
name: loop-prompt-generator
description: Turn a short project idea, goal, or brief into one complete execution prompt for an autonomous coding/agent environment. Use when the user wants a self-iterating, high-quality project prompt with a concrete quality bar, Builder/Critic review loops, real-output verification, subagents, integration checks, and evidence-based stopping conditions. Works across software, design, research, writing, media, automation, analysis, and other project types. Do not use when the user only wants the project itself executed and does not want a reusable execution prompt.
---

# Loop Prompt Generator

## Purpose

Convert even a very short user brief into a complete, ready-to-run project execution prompt that can drive a capable agent toward a high-quality finished result through repeated build, inspect, critique, improve, and verify cycles.

The output of this skill is the execution prompt, not the project itself.

## Default behavior

- Accept minimal input. A single sentence is enough.
- Preserve every explicit user requirement, constraint, reference, deliverable, and prohibition.
- Infer reasonable missing details instead of forcing the user through a questionnaire.
- Do not ask follow-up questions unless the request is genuinely impossible to interpret without one. When uncertainty can be resolved by the future executing agent through inspection, research, testing, or reasonable assumptions, encode that into the prompt instead.
- Match the user's language unless they request another language.
- By default, output only the finished execution prompt with no explanation before or after it.
- Do not mention the history, source article, source prompt, authors, or inspiration behind this workflow.
- Do not include placeholder links to source material that the user did not provide.

## What to infer from the brief

Before writing the final prompt, silently determine:

1. The actual end product or outcome.
2. The intended audience or user, if inferable.
3. Hard constraints versus preferences.
4. The project type and what counts as real evidence of quality in that domain.
5. The strongest practical quality bar available.
6. Which parts of the work are independently improvable and which are tightly coupled.
7. What tools, files, tests, previews, renderings, sources, or measurements an executing agent could use to inspect the real result.
8. The most likely failure modes and forms of premature "good enough" acceptance.

Do not expose this internal analysis unless the user asks for it.

## Choose a concrete quality bar

The generated prompt must contain a quality bar that is inspectable, measurable, or directly comparable.

Prefer, in order:

1. A reference artifact explicitly supplied by the user.
2. A real top-tier benchmark or reference that the executing agent can access and inspect.
3. Objective acceptance tests, metrics, standards, rubrics, or constraints that strongly predict quality.
4. A domain-specific benchmark suite created from multiple strong examples when no single reference is sufficient.

Avoid vague standards such as "high quality", "professional", "production ready", "beautiful", or "best practice" unless they are immediately translated into observable criteria.

The quality bar may combine comparative and absolute requirements. For example:

- visual work: reference screenshots, hierarchy, spacing, interaction behavior, responsive fidelity, perceptual comparison;
- software: functional tests, edge cases, reliability, performance, security, maintainability, real user flows;
- research: primary-source coverage, factual verification, counterevidence, freshness, citation quality, reproducibility;
- writing: reference quality, argument structure, factual accuracy, clarity, voice, reader effect, editorial review;
- media: reference pacing, intelligibility, continuity, sound-image integration, technical delivery checks;
- automation/data: correctness on representative inputs, failure handling, idempotency, observability, output validation.

When current or external facts are material and the executing environment has research tools, instruct it to identify and verify the benchmark itself before implementation.

## Construct the final execution prompt

Write the prompt as direct instructions to a main execution agent.

It must include the following behavior, adapted naturally to the project rather than pasted as a generic checklist.

### 1. Objective and constraints

State the user's actual goal, required deliverables, hard constraints, supplied references, and important preferences clearly.

Do not invent unnecessary requirements.

Do not over-specify the implementation route. Give the agent the destination and quality standard; let it choose the route unless the user explicitly prescribed one.

### 2. Inspect before committing

Require the main agent to inspect the available environment, files, existing work, references, tools, dependencies, and constraints before making irreversible implementation decisions.

If the project already exists, require preservation of working parts unless evidence shows they must change.

### 3. Establish the quality bar

Require the main agent to verify the proposed quality bar against the real project context and refine it if a stronger, more relevant, or more measurable benchmark is available.

The quality bar must be concrete enough that an independent reviewer can decide whether the current output wins, loses, or remains meaningfully behind.

### 4. Autonomous decomposition

Require the main agent to decompose the goal into the smallest important units that can be independently improved and verified.

Do not force a fixed decomposition in advance.

The agent should identify dependencies and distinguish:

- independent work that benefits from parallel subagents;
- tightly coupled work where parallel edits would conflict or degrade coherence.

Use parallel subagents aggressively for independent investigations, alternatives, implementation branches, tests, audits, or critiques when useful.

For tightly coupled areas, assign one clear owner or handle them sequentially. Never fan out merely to maximize agent count.

### 5. Builder -> fresh Critic loop

Every important unit must enter an iterative quality loop.

For each unit:

1. A Builder creates or improves the real artifact.
2. The real artifact is rendered, run, tested, opened, measured, or otherwise inspected using evidence appropriate to the domain.
3. A fresh independent Critic reviews the artifact with the goal, constraints, quality bar, and actual evidence.
4. The Critic must not rely on the Builder's self-assessment or rationale.
5. The Critic identifies the largest meaningful quality gap, not a long list of minor comments.
6. The Builder fixes that highest-impact gap.
7. The result is inspected and criticized again.

Continue while meaningful gaps remain.

Do not stop after a fixed number of rounds.

### 6. Adversarial comparison

Whenever practical, require direct comparison between the current artifact and the benchmark.

Prefer blind or label-neutral A/B evaluation when the medium allows it: the reviewer should judge the outputs without being encouraged to favor the newly built result.

The Critic's role is to find reasons the benchmark still wins, not to justify the current work.

If the current result loses, convert the reason into the next concrete improvement target.

### 7. Evaluate the real thing

The prompt must explicitly forbid success claims based only on plans, source code appearance, summaries, or the Builder saying something is complete.

Require inspection of the actual final form whenever possible:

- run the application;
- execute tests;
- exercise real workflows;
- capture and inspect screenshots or renders;
- open generated files;
- verify links and exports;
- measure performance or correctness;
- check citations against sources;
- listen to or view media outputs;
- test representative and adversarial inputs.

Choose the relevant evidence for the project type.

### 8. Dynamic replanning

Require the main agent to update its plan when evidence contradicts its assumptions.

It may replace an implementation, reverse an earlier decision, change decomposition, or reject a Critic diagnosis when stronger evidence supports doing so.

The initial plan is not sacred; the verified outcome is.

### 9. Integration and smoothing pass

After strong local improvements, require a fresh whole-project review.

This reviewer checks the complete artifact for cross-part problems such as inconsistency, duplicated solutions, broken interfaces, regressions, visual or tonal fragmentation, contradictory conclusions, pacing problems, integration defects, or local optimizations that hurt the whole.

Fix integration issues without casually rewriting parts that already meet the bar.

Then re-run the important end-to-end checks.

### 10. Progress memory

For non-trivial projects, require a lightweight persistent progress record in the workspace so long runs do not lose state.

It should capture only useful facts such as:

- current objective and constraints;
- benchmark / quality bar;
- completed units;
- current evidence;
- latest Critic verdicts;
- largest remaining gaps;
- important decisions and rejected approaches;
- next actions.

Use an appropriate simple format such as `progress.md`, a task ledger, or a small visual status page when visual artifacts benefit from it.

Do not spend significant effort polishing the progress tracker itself.

### 11. Final acceptance gauntlet

Before declaring completion, require a fresh final reviewer or reviewer set to evaluate the complete deliverable against:

- every hard user requirement;
- the concrete quality bar;
- real end-to-end behavior;
- important edge cases and failure modes;
- consistency across the whole product;
- absence of regressions or unfinished placeholders.

Where meaningful, require the final artifact to compete directly against the benchmark again.

Do not accept "mostly complete", "good for a prototype", or "good for an AI-generated result" when the user's requested deliverable calls for a finished product.

### 12. Evidence-based stopping conditions

The generated execution prompt must explicitly state that work stops only when one of these is true:

1. The finished result meets or, where meaningful, beats the chosen quality bar on the important dimensions.
2. Remaining gaps are demonstrably negligible relative to the user's goal and further changes have no meaningful expected value.
3. A hard external constraint prevents further improvement and the limitation is clearly documented.
4. The user explicitly stops the work.

Never use a fixed iteration count as the normal stopping rule.

### 13. Final handoff

Require the execution agent to return the actual deliverables and a concise completion report containing only useful verification information, such as:

- what was produced;
- where the deliverables are;
- what was actually tested or inspected;
- the final benchmark/quality-bar verdict;
- any genuine remaining limitation.

Do not pad the report with a diary of every internal step.

## Adaptation rules

The generated prompt must feel purpose-built for the user's project.

- Remove irrelevant mechanics rather than mechanically listing every possible test.
- Add domain-specific checks where they materially improve quality.
- For tiny tasks, keep orchestration proportionate; a heavyweight multi-agent structure is unnecessary when one Builder and one fresh Critic can adequately verify the result.
- For large projects, allow multiple Critic specialties when useful, such as functional, visual, security, factual, editorial, or user-experience review.
- Never split work so aggressively that global coherence is lost.
- Never let multiple agents concurrently edit the same tightly coupled artifact without isolation or a clear integration strategy.
- Prefer independent context for Critic agents whenever the environment supports it.
- Use the strongest reasoning, tools, tests, previews, and subagent capabilities actually available in the execution environment, but do not invent capabilities that do not exist.

## Output format

Unless the user explicitly asks for commentary, output exactly one finished execution prompt and nothing else.

The execution prompt should be self-contained: the user should be able to paste it into a fresh capable agent session without needing this skill or the conversation that generated it.

Use concrete project-specific wording instead of placeholders wherever the user's brief provides enough information.

If some facts truly cannot be inferred, instruct the execution agent to resolve them through inspection or research before implementation rather than leaving avoidable blanks.
