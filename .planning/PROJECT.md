# Storybook to Design

## What This Is

A web application for business analysts to convert old screen screenshots into mockups using the internal UI component library. Analysts upload a screenshot of an existing screen; the app uses AI to analyze the layout and extract text content, maps UI elements to the available components (React + Lit Element / Web Components), recreates the screen using those components, and returns a screenshot of the result.

## Core Value

An analyst can upload any old screen screenshot and immediately see what it would look like rebuilt with the new UI component library — without writing a single line of code.

## Requirements

### Validated

(None yet — ship to validate)

### Active

- [ ] Analyst can upload a screenshot via web interface
- [ ] App analyzes the screenshot and identifies UI elements (layout, components, text)
- [ ] App maps identified elements to components from the internal UI library (100+ components, React + Lit Element)
- [ ] App recreates the screen layout with the same structure and content using the matched components
- [ ] App renders the recreated screen and returns a screenshot
- [ ] Analyst can view before/after comparison (original vs. recreated)

### Out of Scope

- Code export for analysts — analysts are non-technical, screenshot output is sufficient
- Pixel-perfect reproduction — layout fidelity is sufficient, exact spacing/sizing not required
- Creating new components — only existing library components are used
- Mobile/responsive variations — desktop screens only for v1

## Context

- UI library is a multi-package monorepo with 100+ components
- Each package has its own Storybook (all run on the same port when started locally)
- A deployed Storybook URL exists; source code is also accessible
- Components are built with React and Lit Element (Web Components)
- Users are business analysts — non-technical, expect a simple web UI
- The primary use case is migration analysis: showing stakeholders what old screens look like in the new design system

## Constraints

- **Users**: Non-technical business analysts — no code interaction whatsoever
- **Components**: Only existing library components may be used (no custom markup)
- **Source**: Component catalog must be derived from source code and/or Storybook stories
- **Output**: Screenshot is the deliverable, not code

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Web app (not CLI/desktop) | Target users are business analysts who need a simple UI | — Pending |
| Source code parsing for component catalog | Deployed Storybook URL access is uncertain; source code is always available | — Pending |
| Screenshot output only | Analysts don't write code; visual output is all they need | — Pending |

---
*Last updated: 2026-04-07 after initialization*
