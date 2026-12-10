# Design system

- **Scope:** the design tokens, components and patterns used to build the browser
  applications of the finance and operations domains.
- **Version:** 2.3
- **Status:** In use
- **Owner:** Design System Team
- **Where it lives:** in the `depreciation-app` model application. An application started from
  `depreciation-app` carries the design system with it; the tokens, the six components and the
  lint configuration that enforces their use are part of the template.
- **Related standards:** design system use (FDS), frontend coding (FCO), accessibility (FAC)

This document describes what the design system offers and how it is meant to be used. The
rules that applications must follow are stated in the design system use standard; this
document gives the details those rules refer to.

## 1. Principles

1. **Clarity over decoration.** Calm layouts, colour for meaning, one obvious primary action.
2. **Numbers are first-class content.** Amounts and dates are aligned, formatted by locale and
   never truncated.
3. **State is always in words.** A badge names the state; colour only reinforces it.
4. **Irreversible means confirmed.** Actions that cannot be undone ask first, naming the effect.
5. **Accessible by construction.** Used as documented, components meet WCAG 2.2 AA.
6. **One source of style.** Visual decisions live in tokens and components; applications
   compose, they do not style.

## 2. Foundations: design tokens

Tokens are exposed as CSS custom properties with the prefix `--ds-`. Applications reference
tokens by name and never by value: the values below are those of the light theme and change
with the theme (a dark theme and a high-contrast theme use the same names).

### 2.1 Colour roles

Colours are defined by **role**, not by hue. There is no raw palette for application use: an
application that needs "blue" asks instead for the role it means (an action, information in
progress, a link).

| Token | Light value | Role |
| --- | --- | --- |
| `--ds-color-background` | `#F4F6F8` | Page background behind surfaces. |
| `--ds-color-surface` | `#FFFFFF` | Cards, tables, dialogs, form areas. |
| `--ds-color-surface-subtle` | `#F9FAFB` | Table header, alternate panels. |
| `--ds-color-text-primary` | `#1B1F24` | Body text, values, headings. |
| `--ds-color-text-secondary` | `#4A525C` | Hints, captions, secondary labels. |
| `--ds-color-text-disabled` | `#8A929B` | Text of disabled controls only. |
| `--ds-color-border` | `#D5DAE0` | Dividers and surface outlines (decorative). |
| `--ds-color-border-strong` | `#6B737D` | Borders of input controls (meets 3:1). |
| `--ds-color-action-primary` | `#1F5FAD` | Primary button fill, links, selected states. |
| `--ds-color-action-primary-hover` | `#174A87` | Hover and pressed state of primary actions. |
| `--ds-color-on-action-primary` | `#FFFFFF` | Text and icons on primary and danger fills. |
| `--ds-color-action-danger` | `#B3261E` | Danger button fill. |
| `--ds-color-action-danger-hover` | `#8E1E18` | Hover and pressed state of danger actions. |
| `--ds-color-focus-ring` | `#0B57D0` | Focus indicator of every interactive element. |
| `--ds-color-feedback-error` | `#B3261E` | Validation messages and error text. |
| `--ds-color-feedback-success` | `#1E6B34` | Success message text. |
| `--ds-color-status-neutral-bg` / `-text` | `#E8EBEF` / `#343A41` | Status badge, neutral kind. |
| `--ds-color-status-in-progress-bg` / `-text` | `#E3EEFB` / `#174A87` | Status badge, in-progress kind. |
| `--ds-color-status-success-bg` / `-text` | `#E4F3E8` / `#1E6B34` | Status badge, success kind. |
| `--ds-color-status-warning-bg` / `-text` | `#FDF1DC` / `#7A4A00` | Status badge, warning kind. |
| `--ds-color-status-error-bg` / `-text` | `#FBE7E6` / `#9C1F17` | Status badge, error kind. |

**Documented pairs.** Contrast is guaranteed only for these foreground and background pairs,
which are the only combinations applications may use:

| Foreground | Background | Contrast (light) |
| --- | --- | --- |
| `text-primary` | `surface`, `surface-subtle`, `background` | at least 14:1 |
| `text-secondary` | `surface`, `surface-subtle`, `background` | at least 7:1 |
| `on-action-primary` | `action-primary`, `action-primary-hover`, `action-danger`, `action-danger-hover` | at least 6:1 |
| `action-primary` (links) | `surface`, `background` | at least 5.5:1 |
| `feedback-error`, `feedback-success` | `surface` | at least 6:1 |
| `status-<kind>-text` | `status-<kind>-bg` | at least 6:1 |

### 2.2 Spacing

A 4-pixel base scale. Every margin, padding and gap uses a step of this scale.

| Token | Value | Typical use |
| --- | --- | --- |
| `--ds-space-1` | 4 px | Icon to label, badge padding. |
| `--ds-space-2` | 8 px | Between related controls, table cell vertical padding. |
| `--ds-space-3` | 12 px | Table cell horizontal padding, field label to control. |
| `--ds-space-4` | 16 px | Between form fields, card padding on small screens. |
| `--ds-space-5` | 24 px | Card padding, between groups of fields. |
| `--ds-space-6` | 32 px | Between page sections. |
| `--ds-space-7` | 48 px | Page top and bottom margins on large screens. |
| `--ds-space-8` | 64 px | Empty state illustrations and large separations. |

### 2.3 Typography

| Token | Value | Use |
| --- | --- | --- |
| `--ds-font-family-base` | system user-interface sans-serif stack | All text. |
| `--ds-font-family-mono` | system monospace stack | Identifiers in technical contexts only. |
| `--ds-font-size-xs` | 12 px | Badge text, table footnotes. |
| `--ds-font-size-sm` | 14 px | Table cells, hints, validation messages. |
| `--ds-font-size-md` | 16 px | Body text, form controls. |
| `--ds-font-size-lg` | 20 px | Section headings (`h2`). |
| `--ds-font-size-xl` | 24 px | Dialog titles, sub-page headings. |
| `--ds-font-size-2xl` | 32 px | Page title (`h1`). |
| `--ds-font-weight-regular` | 400 | Body text and values. |
| `--ds-font-weight-medium` | 500 | Labels, table headers, buttons. |
| `--ds-font-weight-bold` | 700 | Headings, totals rows. |
| `--ds-line-height-tight` | 1.25 | Headings. |
| `--ds-line-height-base` | 1.5 | Body text and controls. |

All numeric content (table cells of numeric type, amount fields, totals) uses tabular figures,
set by the components; applications do not set it themselves.

### 2.4 Radius and elevation

| Token | Value | Use |
| --- | --- | --- |
| `--ds-radius-sm` | 2 px | Badges. |
| `--ds-radius-md` | 4 px | Buttons, inputs. |
| `--ds-radius-lg` | 8 px | Cards, dialogs. |
| `--ds-elevation-0` | none | Flat surfaces on the page background. |
| `--ds-elevation-1` | soft 1 px shadow | Cards and tables. |
| `--ds-elevation-2` | 4 px shadow | Menus, select panels. |
| `--ds-elevation-3` | 16 px shadow | Dialogs. |

## 3. Components

The design system has six components. Each is a thin wrapper over the corresponding Angular
Material component: the wrapper fixes the theme, the variants, the accessibility behaviour
and the API, so that applications get consistent screens without touching Material. All
components are standalone and use signal-based inputs.

### 3.1 `ds-button`

**Purpose.** Triggers an action. Wraps the Material button.

| Input | Type | Default | Description |
| --- | --- | --- | --- |
| `variant` | `primary` \| `secondary` \| `danger` | `secondary` | Visual weight and meaning. |
| `type` | `button` \| `submit` | `button` | Native button type. |
| `disabled` | boolean | false | Not operable; stays focusable (see Accessibility). |
| `loading` | boolean | false | Shows a progress indicator in place of the icon and blocks further clicks. |
| `icon` | icon name | none | Leading icon from the design system icon set. |
| `ariaLabel` | string | none | Required when the button shows only an icon. |

| Output | Emitted when |
| --- | --- |
| `clicked` | The button is activated by pointer, Enter or Space, and is neither disabled nor loading. |

**Variants.** `primary`: the single main action of a page or dialog. `secondary`: every other
action, including "Cancel". `danger`: irreversible or destructive actions only (delete,
reverse, release to another system).

**States.** Default, hover, focus (focus ring), pressed, disabled, loading.

**Accessibility.** A disabled button remains focusable and is announced as unavailable, so
that keyboard users can discover it; a tooltip may explain why. While `loading`, the button
announces "in progress". Icon-only buttons without `ariaLabel` fail the component's own
check in development builds.

| Do | Don't |
| --- | --- |
| Label with a verb and its object: "Post entries", "Approve invoice". | Use "OK", "Yes" or "Submit". |
| Keep one `primary` per page and per dialog. | Use `danger` for emphasis on a non-destructive action. |
| Use `loading` while the backend processes the action. | Disable a button with no indication of why. |

### 3.2 `ds-form-field`

**Purpose.** One labelled input with hint and validation messages. Wraps the Material form
field and input, select, textarea and date picker.

| Input | Type | Default | Description |
| --- | --- | --- | --- |
| `label` | string | required | Visible label; also the programmatic label. |
| `control` | form control | required | The reactive form control the field is bound to. |
| `type` | `text` \| `number` \| `amount` \| `date` \| `select` \| `textarea` | `text` | Kind of input. |
| `required` | boolean | false | Adds "(required)" to the label text. |
| `hint` | string | none | Help text under the control. |
| `options` | list of value and label | none | Choices for `select`. |
| `currency` | ISO 4217 code | none | Required for `amount`; sets decimals and shows the code as suffix. |
| `min`, `max` | number or date | none | Bounds for `number`, `amount` and `date`. |
| `errorMessages` | map of validator key to message | standard texts | Messages for each validator error. |
| `readonly` | boolean | false | Shows the value as text, focusable, not editable. |

| Output | Emitted when |
| --- | --- |
| `blurred` | The control loses focus. |

**States.** Empty, focused, filled, invalid, disabled, read-only. The invalid state is shown
only after the control has been touched or the form submitted.

**Accessibility.** Label, hint and error message are linked to the control so that a screen
reader announces them together. Placeholders are never used as labels. `amount` fields accept
locale input and send the value as a decimal string with the minor units of the currency.

| Do | Don't |
| --- | --- |
| Write labels that name the data: "Acquisition date". | Rely on placeholder text to explain the field. |
| Give a specific error message: "Enter a date in March 2026 or later". | Show "Invalid value". |
| Use `amount` with the currency from the data. | Type a currency symbol into the label. |

### 3.3 `ds-table`

**Purpose.** Displays a collection as rows and columns, with sorting, paging and row
navigation. Wraps the Material table, sort header and paginator.

| Input | Type | Default | Description |
| --- | --- | --- | --- |
| `caption` | string | required | Accessible name of the table, shown above it or visually hidden. |
| `columns` | list of column definitions | required | Each with `key`, `header`, `type` (`text`, `number`, `amount`, `date`, `status`, `link`), `sortable`, and for `amount` the key of the currency field. |
| `rows` | list of records | empty | Rows of the current page. |
| `totalItems` | number | none | Total for paging; paging appears above 50 rows. |
| `pageSize` | 25 \| 50 \| 100 | 50 | Rows per page. |
| `sort` | column key and direction | none | Current sort. |
| `loading` | boolean | false | Shows the loading state. |
| `error` | problem title or none | none | Shows the error state with a retry action. |
| `emptyMessage` | string | "No items match" | Text of the empty state. |
| `totals` | record | none | Optional totals row, as returned by the backend. |

| Output | Emitted when |
| --- | --- |
| `sortChange` | A sortable header is activated. |
| `pageChange` | The page or page size changes. |
| `rowActivated` | A row is opened by click or Enter. |
| `retry` | The retry action of the error state is activated. |

**Column types.** `number` and `amount` are right-aligned with tabular figures; `amount`
shows exactly the minor units of the row's currency and the currency code in the header when
all rows share one currency, otherwise in each cell. Negative amounts show a minus sign, never
colour alone. `date` uses the locale's short date. `status` renders a `ds-status-badge`.

**Accessibility.** Header cells are real column headers; sortable headers are buttons that
announce their sort state. Row activation is reachable by keyboard. Wide tables scroll
horizontally inside their container at small widths.

| Do | Don't |
| --- | --- |
| Sort and page on the server for large collections. | Compute totals in the browser. |
| Keep identifiers in the first column, as the link to the detail page. | Use a table for layout. |

### 3.4 `ds-page-layout`

**Purpose.** The frame of every routed page: application header, navigation, page title,
page actions and content. Wraps the Material toolbar and sidenav.

| Input | Type | Default | Description |
| --- | --- | --- | --- |
| `pageTitle` | string | required | Shown as the page's single `h1`; also sets the document title "page – application". |
| `breadcrumbs` | list of label and route | none | Path from the feature's list page. |
| `backLink` | route | none | "Back" link for detail and form pages. |

| Slot | Content |
| --- | --- |
| actions | Page actions, at most one `primary` button. |
| filters | Filter fields above a list. |
| content | The page body (inside the main landmark). |
| message | Page-level success and error messages, in a live region. |

**Accessibility.** Provides the header, navigation and main landmarks, a "skip to content"
link, and moves focus to the page title after every route change. Messages in the message
slot are announced politely, errors assertively, and stay at least 10 seconds.

| Do | Don't |
| --- | --- |
| Use it as the root of every routed page. | Add a second header, navigation bar or `h1`. |
| Put page actions in the actions slot. | Scatter page-level buttons through the content. |

### 3.5 `ds-status-badge`

**Purpose.** Shows the state of a business object as a short label with a coloured
background. Wraps the Material chip in a non-interactive form.

| Input | Type | Default | Description |
| --- | --- | --- | --- |
| `kind` | `neutral` \| `in-progress` \| `success` \| `warning` \| `error` | `neutral` | Meaning of the state. |
| `label` | string | required | The state name, always shown. |
| `size` | `default` \| `small` | `default` | `small` inside dense tables. |

No outputs. The badge is not interactive and is not focusable. The `in-progress` kind shows a
small activity icon in addition to its colour; `error` and `warning` show an icon too, so that
the kinds differ in shape and not only in colour.

| Do | Don't |
| --- | --- |
| Choose the kind from the mapping in 5.5. | Use a badge as a button or a filter. |
| Show the state name users know: "Pending approval". | Show the kind ("warning") or a code as the label. |

### 3.6 `ds-dialog`

**Purpose.** A modal dialog for a short form or a confirmation. Wraps the Material dialog.
Dialogs are opened through the design system's dialog service, which accepts the inputs below
and returns the outcome.

| Input | Type | Default | Description |
| --- | --- | --- | --- |
| `title` | string | required | Dialog heading. |
| `kind` | `form` \| `confirmation` | `confirmation` | Form dialogs project fields; confirmations show a message. |
| `message` | string | none | What will happen, to which items. |
| `confirmLabel` | string | required | Verb of the action. |
| `confirmVariant` | `primary` \| `danger` | `primary` | `danger` for irreversible actions. |
| `cancelLabel` | string | "Cancel" | Label of the secondary action. |
| `processing` | boolean | false | Shows progress on the confirm button; blocks closing. |

| Output | Emitted when |
| --- | --- |
| `confirmed` | The confirm button is activated. |
| `cancelled` | Cancel, Escape or the close button. |

**Accessibility.** On opening, focus moves to the first field of a form dialog, or to
"Cancel" in a confirmation. Focus stays inside the dialog; Escape closes it unless
`processing`; on closing, focus returns to the element that opened it. The title is the
dialog's accessible name and the message its description.

| Do | Don't |
| --- | --- |
| State the effect and the scope: "Post 1,240 entries to period 3 of 2026 for LE01?" | Ask "Are you sure?" |
| Keep the dialog open with `processing` until the backend answers. | Close the dialog before the result is known. |

## 4. Rules of use

The design system use standard (FDS) states these as rules; in short:

- Application code builds its user interface only from `ds-` components, with plain HTML for
  text structure inside their content areas.
- It never uses Angular Material or the CDK directly (no imports, no `mat-` selectors, no
  overrides of Material styles).
- Stylesheets contain no hand-written colours, spacing, font sizes, weights, radii or shadows;
  they use the tokens above, combining colours only in the documented pairs.
- The lint configuration of `depreciation-app` checks this: an ESLint rule rejects Material and
  CDK use, and a Stylelint rule rejects literal colour, spacing and typography values.
- Components are not copied or restyled; a feature may compose them, under its own prefix,
  to add behaviour.

## 5. Patterns

### 5.1 List with filters

`ds-page-layout` with the list title, filters in the filters slot (each a `ds-form-field`),
and a `ds-table` in the content. Filters apply on "Apply filters" (secondary button) or on
change for selects; the current filters are kept in the route's query parameters so that a
filtered list can be bookmarked and shared. The identifier column links to the detail page
`/<feature>/<id>`. Paging appears above 50 rows; sorting and paging are server-side. The
result count is announced after each search.

### 5.2 Detail page

`ds-page-layout` with the object's identifier or name as title, its status badge, a back link
and actions in the actions slot (one primary at most). Read-only data comes first, in labelled
sections of label and value pairs, then related collections as tables. Actions the user can
never perform are hidden; actions not yet possible are disabled with an explanation.

### 5.3 Form with validation

Fields in `ds-form-field`, grouped by topic, in a single column. Validation runs on blur and
on submit; on submit with errors, focus moves to the first invalid field and a summary of the
number of errors is announced. The primary button submits and shows `loading` while the
backend processes; "Cancel" is secondary and returns without saving. Backend validation errors
that name a field (from the problem details' list of failing fields) are shown on that field;
other errors appear in the page's message slot with the problem title.

### 5.4 Confirmation of irreversible financial actions

Posting to the ledger, releasing a batch, reversing an entry, deleting a record or sending
data to another system are confirmed in a `ds-dialog` of kind `confirmation`:

- the title names the action ("Post journal entries", "Reverse journal");
- the message states the scope and the amount where there is one ("1,240 entries, total
  48,215.30 EUR, period 3 of 2026, legal entity LE01");
- the confirm button repeats the verb and uses `danger`; "Cancel" has initial focus;
- the request is sent only after confirmation, the dialog shows `processing` until the
  backend answers, and the outcome is shown on the page that started the action.

### 5.5 Status badge mapping for workflow states

Every workflow state of a business object maps to one badge kind. Applications document their
mapping in their own feature documentation using this table as the rule.

| Kind | Meaning | Typical states |
| --- | --- | --- |
| `neutral` | Not started, inactive, or ended without outcome. | Draft, New, Cancelled, Archived. |
| `in-progress` | Work is running or waiting for someone. | Submitted, Pending approval, Processing, Scheduled. |
| `success` | Finished as intended. | Approved, Completed, Posted, Released. |
| `warning` | Finished or running, but needs attention. | Partially completed, On hold, Overdue, Expiring. |
| `error` | Failed or refused. | Rejected, Failed, Blocked. |

The label shows the state name as users know it, never the kind.

### 5.6 Empty, loading and error states

- **Loading:** tables and sections show a skeleton of their layout; the page frame and actions
  stay visible. A loading state longer than one second announces "Loading". Whole-screen
  spinners are not used.
- **Empty:** an empty collection shows the empty message and, when the user can create items,
  the create action. A search with no results says so and offers to clear the filters.
- **Error:** a failed load shows the problem title, a short explanation and a "Retry" action
  in place of the content, announced assertively. The rest of the page stays usable.

### 5.7 Numbers and currency in tables

Numeric and amount columns are right-aligned with tabular figures so that decimal separators
line up. Amounts show exactly the minor units of their currency, formatted for the user's
locale, with the ISO code from the data. Totals rows use the bold weight and come from the
backend. Quantities without unit are right-aligned integers; percentages show the number of
decimals the data carries. Column headers of numeric columns are right-aligned with their
values.

## 6. Requesting a new component or variant

When no component or variant fits, raise a request with the Design System Team describing the
use case, the screens concerned, the states needed and the expected accessibility behaviour.
The team answers within 10 working days with an existing component that fits, a new variant,
a new component on the roadmap, or a refusal with reasons. Meanwhile the screen uses the
nearest existing component. New components are added to `depreciation-app` with their tokens and
tests, documented here, and announced in the template's release notes.

## 7. Static kit for mocks

A design proposal draws its screens as HTML mocks before any application code exists. A mock is
written like an Angular template: only `ds-` tags with the inputs of section 3, plus plain HTML
for text structure. It has no script, no `style` attribute and no stylesheet of its own. The
static kit draws it in a browser: [ds-kit.css](ds-kit.css) and [ds-kit.js](ds-kit.js), with the
tokens of [tokens.css](tokens.css). The renderer adds the kit to the mock; the mock never links
it. Only the light theme is drawn, at 1280 pixels; responsive behaviour is described in words.
[example-mock.html](example-mock.html) uses every component and every state rule below.

**States.** The mock declares its states in `<meta name="mock-states" content="ready posted">`.
An element with `data-when="posted"` shows only in the states it names; an element without it
shows in every state. The URL hash selects the state (`#posted`), the first declared one by
default. A person opening the mock sees a state bar; `?render` hides it.

**Inputs the kit draws.** Attribute names are the inputs' names (`pageTitle`, `confirmLabel`).

| Tag | Drawn from | Content |
| --- | --- | --- |
| `ds-page-layout` | `pageTitle`, `breadcrumbs` (text, `›` between levels), `backLink`; `<meta name="application-title">` names the application | children with `slot="actions"`, `"filters"`, `"message"` (a `<p role="status">` or `<p role="alert">`) and `"content"` (`<section>`s with an `h2`) |
| `ds-button` | `variant`, `disabled`, `loading`, `icon`, `ariaLabel` | the label |
| `ds-form-field` | `label`, `type`, `required`, `hint`, `currency`, `readonly`, `options` (text) | the value shown in the control |
| `ds-table` | `caption`, `loading`, `error`, `emptyMessage`, `totalItems`, `pageSize` | a plain `<table>` with `thead`, `tbody` and an optional `tfoot` of totals; `th` and `td` carry `data-type` (`number`, `amount`, `date`, `link`), a sorted `th` carries `aria-sort` |
| `ds-status-badge` | `kind`, `label`, `size` | none |
| `ds-dialog` | `title`, `kind`, `message`, `confirmLabel`, `confirmVariant`, `cancelLabel`, `processing`; drawn open over the page | for `kind="form"`, its `ds-form-field`s |

**States of a single control** that no input expresses are marked with three attributes, used
only in mocks: `data-focus` (the focus ring, on a `ds-button` or `ds-form-field`), `data-error`
(the message of an invalid `ds-form-field`) and `data-tooltip` (why a disabled `ds-button` is
disabled).

**What the kit reports.** When it has drawn the page, the kit sets `data-ds-kit="ready"` and
`data-ds-kit-state` on `<html>`. In `data-ds-kit-problems` it lists what it could not draw: a
`ds-` tag that is not one of the six components (outlined in red on the page), a state used in
`data-when` but not declared, and a declared state that no element uses.
