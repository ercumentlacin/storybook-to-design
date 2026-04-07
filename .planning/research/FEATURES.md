# Feature Landscape

**Domain:** Screenshot-to-Component Conversion Web App (non-technical business analyst users)
**Researched:** 2026-04-07
**Confidence note:** Web search and Context7 were unavailable. Findings are based on training-data knowledge of tools in this category (v0.dev, Locofy, Anima, Builder.io Visual Copilot, Figma Dev Mode, screenshot-to-code OSS tools). Confidence is MEDIUM for common patterns and LOW for specific implementation details.

---

## Table Stakes

Features users expect. Missing = product feels incomplete or unusable.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Drag-and-drop file upload | Standard for any file-based web tool; analysts expect it from tools like Google Slides, Miro | Low | Must accept PNG, JPEG, WebP at minimum. File size validation required. |
| Upload progress indicator | Without it, analysts assume the app is frozen. AI processing takes seconds to tens of seconds. | Low | Two-phase: upload progress bar + AI processing spinner are both needed |
| Visible AI processing stages | "What is it doing?" — if a non-technical user sees a spinner with no context, they close the tab | Medium | Labeled steps: "Analyzing layout", "Matching components", "Rendering" |
| Before/after comparison view | This is the primary deliverable — the analyst's output to show stakeholders | Medium | Side-by-side or slider overlay; both original and recreated must be visible together |
| Downloadable output screenshot | Analysts need to paste into decks/docs; the image must be saveable | Low | Right-click save is insufficient UX; explicit download button required |
| Error message on upload failure | Non-technical users need clear, non-jargon failure messages | Low | "File too large", "Unsupported format", "Processing failed, try again" |
| Error state for failed AI analysis | When AI cannot parse a screenshot, user must know why and what to do next | Medium | Distinguish: "image too blurry", "no UI elements detected", "service error" |
| Responsive to desktop browser | Target users are on desktop; app must work in Chrome/Edge without install | Low | No mobile requirement per PROJECT.md |
| Component match result display | User must see what components were selected, even if they cannot change them | Medium | Even a read-only list of matched components builds trust in the output |

---

## Differentiators

Features that set the product apart. Not universally expected, but high value for this use case.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Confidence score per matched component | Lets analysts understand where the AI is uncertain, and flag outputs for review | Medium | Show LOW/MEDIUM/HIGH or a percentage per element; don't show raw model probability |
| Unrecognized element flagging | Elements with no good component match should be visually flagged in the output, not silently dropped | Medium | Highlight in output screenshot with a distinct border/overlay; include a count in the results panel |
| Conversion history / saved jobs | Analysts work iteratively; they re-run screens after updates, or share links with PM/design team | Medium | Persist last N conversions per user session or account; show thumbnail + timestamp |
| Component match override UI | Power analysts may want to swap a mismatched component for a better fit | High | Optional in v1; adds significant complexity. Non-technical users may not benefit. |
| Component catalog browser | Lets analysts explore what components exist before uploading, setting expectations | Medium | Read-only view of the 100+ component library; searchable; show component name + screenshot |
| Shareable result link | Analysts share results with stakeholders who are not logged in | Medium | Public URL for a result page; no auth required to view |
| Batch upload (multiple screens) | Migration analysis typically covers many screens at once | High | Significant backend queuing complexity; defer unless explicitly requested |
| Annotated output overlay | Show component boundaries on top of the recreated screenshot | Medium | Useful for technical review sessions; toggle-able; aids sign-off conversations |
| Re-run / refresh button | After a catalog update or when the result looks wrong, analyst retries without re-uploading | Low | Persists the original upload, re-triggers the AI pipeline |

---

## Anti-Features

Features to explicitly NOT build, with rationale.

| Anti-Feature | Why Avoid | What to Do Instead |
|--------------|-----------|-------------------|
| Code export for analysts | PROJECT.md explicitly out-of-scope. Analysts are non-technical; code output adds no value and creates support burden (they'll ask "what do I do with this?") | Screenshot is the deliverable. If developers need code later, that is a separate product. |
| Pixel-perfect layout fidelity controls | Analysts are showing stakeholders intent, not handing off to engineers. Demanding spacing precision kills iteration speed and adds no business value at this stage. | Accept and document that output is representative, not pixel-perfect. |
| Custom component creation / markup injection | Requires technical skill. Breaks the constraint that only existing library components are used. Opens a vector for breaking the design system. | Treat unmatched elements as flagged unknowns; never generate ad-hoc HTML. |
| Mobile / responsive preview modes | Out of scope for v1 per PROJECT.md. Adds rendering complexity with separate viewport logic. | Desktop only. Document this explicitly in the UI ("desktop screens only"). |
| Account / team management | Overengineers v1. Business analysts likely belong to an org but team permission systems are a distraction before product-market fit. | Ship without auth or with the simplest possible session identity (e.g., local browser session or SSO pass-through). |
| Editable component props / theming UI | Non-technical users cannot meaningfully interact with component props. This is a code-level concern. | Show the default/story state of each matched component. No prop editor. |
| Figma / design file import | Different input domain. Adds a separate parsing pipeline. Out of scope for the stated screenshot use case. | PNG/JPEG screenshot only. |
| AI prompt customization ("describe the screen differently") | Exposes AI internals to non-technical users who have no frame of reference for prompting. Creates support noise. | Internalize the prompt; iterate on the system prompt in the backend. |

---

## Feature Dependencies

```
File Upload
  └── AI Processing Pipeline
        ├── Processing Stage Indicator (depends on pipeline having stage events)
        ├── Component Match Result Display (depends on pipeline output)
        │     ├── Confidence Score Display (depends on match result)
        │     ├── Unrecognized Element Flagging (depends on match result)
        │     └── Component Match Override UI (depends on match result — HIGH complexity)
        └── Rendered Output Screenshot
              ├── Before/After Comparison View (depends on both input and output screenshots)
              ├── Downloadable Output Screenshot (depends on output screenshot)
              ├── Annotated Output Overlay (depends on output screenshot + match result)
              └── Shareable Result Link (depends on persisted result)

Component Catalog (precondition for pipeline)
  └── Component Catalog Browser (read-only UI over catalog data)

Conversion History
  └── Re-run / Refresh Button (depends on persisted original upload)
  └── Shareable Result Link (depends on persisted result)
```

---

## MVP Recommendation

Prioritize for v1 launch:

1. **Drag-and-drop upload with file validation** — table stakes, low complexity
2. **Two-phase progress indicator** (upload + AI processing stages) — table stakes, low complexity
3. **Component match result display (read-only)** — table stakes, builds trust
4. **Before/after comparison view** — table stakes, the primary deliverable
5. **Downloadable output screenshot** — table stakes, how analysts use the output
6. **Error states** (upload failure, AI failure, unrecognized elements) — table stakes, non-technical users need clear guidance
7. **Confidence score per match + unrecognized element flagging** — differentiator, medium complexity, high trust value

Defer to v2:
- **Conversion history** — useful but not blocking adoption; defer until retention matters
- **Shareable result link** — useful for stakeholder workflows but requires persistence layer beyond session
- **Component match override UI** — high complexity, low value for non-technical primary users
- **Batch upload** — high backend complexity; validate single-screen workflow first
- **Annotated output overlay** — nice-to-have for technical review sessions; not required for analyst primary workflow

---

## Sources

- Training data: v0.dev, Locofy.ai, Anima, Builder.io Visual Copilot, screenshot-to-code (OSS), Figma Dev Mode — patterns observed in this tool category as of mid-2025. **MEDIUM confidence** for table stakes patterns, **LOW confidence** for specific implementation conventions.
- PROJECT.md constraints confirmed from file read: non-technical users, screenshot output only, no code export, desktop only, 100+ component library.
- Web search was unavailable during this research session. No external sources verified.
