---
name: ui-visual-redesign
description: Redesign an existing product UI by improving information structure, hierarchy, density, action placement, and visual language—not merely restyling it. Use for screenshots, mockups, dashboards, admin tools, SaaS, CRM/ERP, scheduling, or existing frontends that need to become clearer, more efficient, more modern, or more information-dense while preserving product truth.
---

# UI Visual Redesign

Redesign the interface around how users **understand, decide, and act**.

The goal is not “make it prettier.” The goal is:

> Use less interface to communicate more useful meaning.

Treat the guidance below as judgment principles, not a rigid checklist. Adapt to the product, user task, available evidence, and existing design system.

## Start with meaning, not styling

Before changing colors, radius, shadows, or components, understand:

- What is the user trying to accomplish here?
- What must they notice first?
- What decisions do they make?
- What actions naturally follow those decisions?
- Which information is essential now, and which can wait?

Do not let the database schema dictate the page structure.

Preserve the product's real functionality and business meaning unless the user explicitly asks to change them.

## Restructure information aggressively, but deliberately

Look for opportunities to reduce cognitive and structural overhead:

- remove duplicated information;
- hide low-value empty fields;
- combine related fields into meaningful units;
- move secondary information behind progressive disclosure;
- reduce containers that exist only to create visual grouping;
- bring the most relevant action next to the state that motivates it.

A useful test: **does this element help the user understand, decide, or act?** If not, question why it is occupying primary space.

One important pattern:

```text
Date: Fri, Sep 11
Start: 09:30
End: 11:00
```

may be better expressed in an overview as:

```text
Fri, Sep 11 · 09:30–11:00
```

Likewise, prefer `Unassigned → Assign` over showing an empty assignment state far away from the action that resolves it.

## Separate overview from detail

The first layer should optimize for scanning and orientation. Detail should appear when needed.

Do not force the overview to carry every field, history item, document, setting, or edit control. Conversely, do not hide information that users repeatedly need just to make the interface look minimal.

Use the right depth for the task: inline details, expandable sections, side panels, tabs, drill-down, or secondary pages.

## Build hierarchy with meaning

Visual emphasis should roughly match business importance.

Prefer hierarchy created through typography, spacing, alignment, grouping, and restrained visual encoding before adding more cards, borders, backgrounds, or decoration.

A card should usually represent a genuinely distinct object, module, or interaction boundary—not simply “some information that belongs together.”

Use visual encoding where it reduces reading: status, progress, people, time, type, urgency, or sequence. Keep those signals consistent and learnable.

## Increase density through compression, not shrinking

When the user wants “more information in the same space,” first improve the structure:

- eliminate repetition;
- merge semantics;
- reduce chrome;
- shorten scan paths;
- reveal detail progressively;
- encode relationships visually.

Only then tighten spacing or typography. Dense UI should feel efficient, not cramped.

## Respect product truth

Do not invent features, states, data, or actions just to improve the mockup.

If proposing functionality that does not already exist, label it as a proposal.

When redesigning an existing frontend, preserve working behavior unless there is a clear reason to change it. Reuse the existing design system when it helps coherence.

## Use references for principles, not imitation

When the user supplies a Before/After or inspiration image, infer why it works:

- what was removed;
- what was merged;
- what moved closer together;
- what became visually quieter or stronger;
- what changed in the scan path;
- what information became easier to act on.

Transfer those principles to the user's product instead of copying surface styling or unrelated business content.

## Verify the redesign as a real interface

If implementation or rendering tools are available, inspect the actual result rather than trusting the plan or source code.

Compare Before and After on the dimensions that matter for this task: clarity, scan speed, information density, action proximity, hierarchy, consistency, and preservation of functionality.

Test with realistic content, including awkward cases such as long labels, missing data, unusual states, or narrower layouts when relevant.

Keep iterating while a meaningful structural or visual gap remains.

## Output behavior

Match the output to what the user asked for.

- For critique: identify the few highest-impact problems and explain the redesign direction.
- For a redesign plan: show the proposed information structure and the most important changes.
- For implementation: modify the real interface, render/run it, and verify it.
- For visual generation: prioritize the actual redesigned artifact; keep commentary concise.

Do not turn the response into a generic UI textbook. Explain only the decisions that materially affect this interface.

## Final standard

A successful redesign should make the interface easier to scan, easier to understand, and easier to act on without losing necessary information or product truth.

If the result is merely more fashionable while the same structural problems remain, the redesign is not finished.
