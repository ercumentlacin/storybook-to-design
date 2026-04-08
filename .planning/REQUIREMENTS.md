# Requirements: Storybook to Design

**Defined:** 2026-04-07
**Core Value:** An analyst can upload any old screen screenshot and immediately see what it would look like rebuilt with the new UI component library — without writing a single line of code.

## v1 Requirements

### Upload

- [ ] **UPLD-01**: User can upload a PNG/JPG screenshot via drag-and-drop or click-to-select

### Processing

- [ ] **PROC-01**: App shows step-by-step progress during conversion (Analyzing → Mapping → Rendering → Screenshot)
- [ ] **PROC-02**: App displays a clear, actionable error message when processing fails

### Component Catalog

- [x] **CAT-01**: App parses the monorepo source code to build a component catalog (ts-morph)
- [x] **CAT-02**: App enriches the catalog with Storybook stories.json when the deployed URL is accessible; falls back to source-only when unavailable
- [x] **CAT-03**: Catalog includes component names, props, and usage examples for each component

### AI Analysis

- [x] **ANLZ-01**: App uses Claude vision to analyze the uploaded screenshot and identify UI elements (layout structure, component types)
- [x] **ANLZ-02**: App extracts visible text content from the screenshot for use in the recreated screen

### Component Mapping

- [x] **MAP-01**: App maps identified UI elements to React components from the catalog
- [x] **MAP-02**: App flags elements that have no matching component in the library

### Code Generation

- [ ] **GEN-01**: App generates React code that recreates the detected layout using matched components with the same text content

### Rendering

- [ ] **RNDR-01**: App renders the generated React code in a Playwright headless browser
- [ ] **RNDR-02**: App captures a screenshot of the rendered page

### Result View

- [ ] **RSLT-01**: User can view the original and recreated screenshots side-by-side
- [ ] **RSLT-02**: User can download the recreated screenshot as PNG
- [ ] **RSLT-03**: User can see the list of library components used in the recreation
- [ ] **RSLT-04**: User sees warnings for any elements that could not be matched to a library component

## v2 Requirements

### History

- **HIST-01**: User can view past conversions in a history panel
- **HIST-02**: User can share a conversion result via link

### Rendering

- **RNDR-V2-01**: App supports Lit Element (Web Components) rendering in addition to React

### Result View

- **RSLT-V2-01**: User can manually override a component match via UI

## Out of Scope

| Feature | Reason |
|---------|--------|
| Code export | Analysts are non-technical — screenshot output is sufficient |
| Pixel-perfect reproduction | Layout fidelity is the goal; exact spacing/sizing not required |
| Creating new components | Only existing library components may be used |
| Mobile/responsive variations | Desktop screens only for v1 |
| Real-time collaboration | Single-user workflow sufficient for v1 |
| AI prompt customization | Adds complexity without analyst benefit |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| CAT-01 | Phase 1 | Complete |
| CAT-02 | Phase 1 | Complete |
| CAT-03 | Phase 1 | Complete |
| ANLZ-01 | Phase 2 | Complete |
| ANLZ-02 | Phase 2 | Complete |
| MAP-01 | Phase 2 | Complete |
| MAP-02 | Phase 2 | Complete |
| GEN-01 | Phase 3 | Pending |
| RNDR-01 | Phase 4 | Pending |
| RNDR-02 | Phase 4 | Pending |
| UPLD-01 | Phase 5 | Pending |
| PROC-01 | Phase 5 | Pending |
| PROC-02 | Phase 5 | Pending |
| RSLT-01 | Phase 5 | Pending |
| RSLT-02 | Phase 5 | Pending |
| RSLT-03 | Phase 5 | Pending |
| RSLT-04 | Phase 5 | Pending |

**Coverage:**
- v1 requirements: 15 total
- Mapped to phases: 15
- Unmapped: 0

---
*Requirements defined: 2026-04-07*
*Last updated: 2026-04-07 after roadmap finalization*
