---
name: "SlateCMS Design System"
description: "A functional, high-density, neutral SaaS design system for a professional block-based CMS with strict semantic validation and feedback states."
---

## Overview

SlateCMS is a production-ready, block-based content management system designed for editorial teams, technical writers, and workspace administrators. Inspired by the structural clarity and keyboard-first efficiency of Notion, Linear, and GitHub, the interface prioritizes functional density, crisp typographic hierarchy, and unmistakable validation feedback over decorative flair.

The visual language is restrained and utilitarian: crisp white and cool off-white surfaces separated by hairline borders, compact toolbars and tables, and strictly semantic color usage. Color never decorates; it communicates interactive focus, saving status, permissions, or validation outcomes.

**Do's and Don'ts:**
- **Do** use thin `1px` hairline borders (`outline-variant`) and subtle tonal surface shifts to structure dense workspaces.
- **Do** pair every semantic color with an explicit icon and concise inline text label so status is never communicated by color alone.
- **Do** preserve user-entered input values during validation failures and provide actionable recovery (e.g., Retry, Resolve Conflict).
- **Don't** use gradients, glowing effects, large decorative illustrations, oversized marketing headings, or heavy drop shadows.
- **Don't** add excessive whitespace or oversized rounded cards that reduce information density.

## Colors

The palette anchors on a deep, authoritative slate-blue primary (`#004369`) and neutral cool grays (`#FAF8FF` to `#191B23`). Generic semantic status colors (`success`, `warning`, `info`, `disabled`) are reserved exclusively for validation, system status, and interactive state feedback.

```yaml
colors:
  success: "#15803D"
  on-success: "#FFFFFF"
  success-container: "#DCFCE7"
  on-success-container: "#14532D"
  warning: "#B45309"
  on-warning: "#FFFFFF"
  warning-container: "#FEF3C7"
  on-warning-container: "#78350F"
  info: "#0369A1"
  on-info: "#FFFFFF"
  info-container: "#E0F2FE"
  on-info-container: "#0C4A6E"
  disabled: "#E5E7EB"
  on-disabled: "#4B5563"
  light:
    primary: "#004369"
    on-primary: "#FFFFFF"
    primary-container: "#005B8D"
    on-primary-container: "#A1D1FF"
    secondary: "#5D5B7D"
    on-secondary: "#FFFFFF"
    secondary-container: "#DAD6FE"
    on-secondary-container: "#5E5B7E"
    tertiary: "#633300"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#844703"
    on-tertiary-container: "#FFBF8D"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#FAF8FF"
    on-background: "#191B23"
    surface: "#FAF8FF"
    surface-dim: "#D8D9E5"
    surface-bright: "#FAF8FF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F2F3FE"
    surface-container: "#ECEDF9"
    surface-container-high: "#E7E7F3"
    surface-container-highest: "#E1E2ED"
    on-surface: "#191B23"
    surface-variant: "#DDE3EC"
    on-surface-variant: "#41474F"
    outline: "#717880"
    outline-variant: "#C0C7D0"
    inverse-surface: "#2E3039"
    inverse-on-surface: "#EFF0FC"
    inverse-primary: "#95CCFF"
    shadow: "#000000"
    scrim: "#000000"
  dark:
    primary: "#95CCFF"
    on-primary: "#003352"
    primary-container: "#005B8D"
    on-primary-container: "#A1D1FF"
    secondary: "#C6C2EA"
    on-secondary: "#2F2D4C"
    secondary-container: "#4A4869"
    on-secondary-container: "#BCB8DF"
    tertiary: "#FFB77C"
    on-tertiary: "#4D2600"
    tertiary-container: "#844703"
    on-tertiary-container: "#FFBF8D"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#11131B"
    on-background: "#E1E2ED"
    surface: "#11131B"
    surface-dim: "#11131B"
    surface-bright: "#363942"
    surface-container-lowest: "#0B0E16"
    surface-container-low: "#191B23"
    surface-container: "#1D1F28"
    surface-container-high: "#272A32"
    surface-container-highest: "#32343D"
    on-surface: "#E1E2ED"
    surface-variant: "#41474F"
    on-surface-variant: "#C0C7D0"
    outline: "#8B919A"
    outline-variant: "#41474F"
    inverse-surface: "#E1E2ED"
    inverse-on-surface: "#2E3039"
    inverse-primary: "#156395"
    shadow: "#000000"
    scrim: "#000000"
```

## Typography

**Mulish** provides crisp, geometric structure for page titles and section headings without feeling bloated. **Geist** handles all dense UI controls, tables, forms, and long-form block editor prose with high legibility at small sizes. **Geist Mono** is used for page slugs, HTTP status codes, timestamps, and technical identifiers.

```yaml
typography:
  headline-lg:
    fontFamily: "Mulish"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.3px
  headline-md:
    fontFamily: "Mulish"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.2px
  headline-sm:
    fontFamily: "Mulish"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: -0.1px
  title-md:
    fontFamily: "Geist"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  title-sm:
    fontFamily: "Geist"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  body-md:
    fontFamily: "Geist"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 21px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Geist"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Geist"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  label-md:
    fontFamily: "Geist"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Geist"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.2px
  mono-sm:
    fontFamily: "Geist Mono"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

The application uses a persistent desktop shell (`240px` left navigation sidebar + fluid main workspace, max-width `1080px` for editorial/settings content or full-width for data tables). A strict `4px` base grid ensures compact, predictable alignment across dense toolbars, form rows, and table cells.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 32px
  page-margin: 24px
```

## Elevation & Depth

SlateCMS relies on **low-contrast hairline borders** (`1px solid` using `outline-variant`) and subtle tonal surface stepping (`surface-container-lowest` `#FFFFFF` for active editors and cards against `surface` `#FAF8FF` or `surface-container-low` `#F2F3FE` sidebars). Drop shadows are omitted on inline cards and panels; only modal dialogs, dropdown menus, and toast notifications use a restrained crisp border paired with minimal elevation (`0 4px 12px rgba(25, 27, 35, 0.08)`).

## Shapes

Corner radii are tight and functional. Excessive pill shapes and large rounded cards are avoided in favor of crisp `4px` and `6px` radii that suit dense productivity tools.

```yaml
rounded:
  xs: 2px
  sm: 4px
  DEFAULT: 6px
  md: 8px
  lg: 10px
  full: 9999px
```

## Motion & Micro-interaction

Interactions are immediate and mechanical. Focus rings, button hovers, and inline validation messages appear within `100ms` without bounce. Modals and toasts enter cleanly over `150ms`. Nothing loops or animates decoratively, except explicit loading spinners during asynchronous validation or saving.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 100ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Direct, factual, and calm. Validation errors explain exactly what failed and how to fix it (e.g., `"Slug already exists. Choose a unique path."` rather than `"Oops! Something went wrong."`).
- **Capitalisation:** Sentence case for all headings, labels, buttons, and menu items (`"Publish page"`, `"Add team member"`, `"Save failed"`).
- **Terminology:** Consistent domain nouns: `Page` (not "Document" or "Post"), `Block` (not "Widget"), `Slug` (not "URL key"), `Editor` / `Viewer` (not "Admin" / "Guest" for page sharing).
- **Button and action labels:** Action-oriented verb phrases (`"Create page"`, `"Retry save"`, `"Remove access"`, `"Deactivate user"`).
- **Empty, loading, and error states:** Every async action shows an explicit loading indicator and disables duplicate submission. Every error state preserves user input and offers a clear recovery path.
- **Numbers, dates, and units:** Tabular numerals (`tabular-nums`) for timestamps, counts, and HTTP status codes (`HTTP 409`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Alert** → `@components/alert.html` — `alert-info`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Modal** → `@components/modal.html` — `modal-standard`, `modal-alert`, `modal-drawer`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
- **Toast** → `@components/toast.html` — `toast-success`
