# Component Patterns

Interactive controls use `@primer/react`; icons use `@primer/octicons-react`. The app is wrapped in `PrimerProviders` (`src/app/providers.tsx`), so components work without extra setup. All custom colors are Primer tokens; see `color-system.md`.

## Adopted Primer React Components

| Need | Component | Used in |
| --- | --- | --- |
| Actions | `Button` (`variant="primary"` for the main CTA, `size="small"` inside cards and tables, `leadingVisual`/`trailingVisual` for Octicons) | `page.tsx`, `CSVUploader`, `InsightsOverview`, `AdvisorySection`, `UserCategoryTable`, `UsersOverview`, `CodingAgentOverview` |
| Icon-only actions | `IconButton` with a required `aria-label` | `UsersOverview`, `BillingGroupDetailsView` |
| Text actions inside tables and copy | `Link as="button" type="button"` | `UsersOverview`, `BillingGroupTable`, `AgentUsersTable` |
| Labelled fields | `FormControl` + `FormControl.Label` (add `visuallyHidden` when the context already names the field) | filters and searches |
| Text and search inputs | `TextInput` with `leadingVisual={SearchIcon}` | `UsersOverview`, `BillingGroupDetailsView`, `UserCategoryTable` |
| Single choice | `SelectPanel` (through `SelectPanelDropdown` for app filters) | `UsersOverview`, `UserConsumptionMetrics` |
| Multiple choice | `Checkbox` inside a `fieldset` + `legend` | `DataAnalysis` billing periods |
| Page navigation | `Pagination` through `TablePagination`, with page buttons preserving in-memory state | paginated tables |
| Status messages | `Banner` | Standard Primer status visuals, including the compact upload error in `CSVUploader`. |
| Indeterminate loading | `Spinner` | `CSVUploader` |
| Determinate progress or meters | `ProgressBar` | `CSVUploader`, `UserDetailsHeader` |
| Section navigation | `NavList` (desktop) and `ActionMenu` (compact) | `DataAnalysis` |

Primer React CSS is not inside a cascade layer, so it beats Tailwind utilities for any property it sets. Pass layout utilities only (`min-w-56`, `max-w-full`, `flex-1`) through `className`. On `TextInput` and `Select` they land on the outer wrapper. Do not restyle Primer colors, padding or typography with Tailwind.

## Retained Custom Controls

Keep these hand-built. Their behavior is required and the Primer counterpart does not provide it:

| Control | Why it stays custom |
| --- | --- |
| Table parts (`Table`, `TableHeader`, …) | Primer `DataTable` is a CSS grid that cannot hold row spans or expanded nested rows; see [Why not Primer `DataTable`](#why-not-primer-datatable). `SortableColumnHeader` remains only for tables not yet migrated. |
| Breadcrumb buttons | Primer `Breadcrumbs` renders links. Ours are `text-2xl` heading-sized buttons that change in-memory state. |
| `AdvisorySection` `<details>` | Native disclosure with no Primer equivalent. |
| CSV dropzone | Native button with drag-and-drop handlers opens a labelled hidden single-file input. It keeps browser keyboard activation and the global Primer focus outline. |
| Insight category cards and mobile summary cards | Large card-shaped buttons. `InsightsOverview` returns focus to the card when the user goes back. |
| Compact sidebar notes (for example "Auto-selected …" in `DataAnalysis`) | A `Banner` is too large for the 224px sidebar. |
| Recharts charts and the feature-reach SVG | Data visualization. See `chart-styling.md`. |

## Cards (Primer: Box)

```tsx
<div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden">
  <div className="px-5 py-4 border-b border-(--borderColor-default)">
    <h3 className="text-sm font-medium text-(--fgColor-default)">Title</h3>
    <p className="text-xs text-(--fgColor-muted) mt-0.5">Subtitle</p>
  </div>
  <div className="p-5">{/* content */}</div>
</div>
```

Hero/landing cards may add `shadow-(--shadow-resting-small)`.

## Stat Tiles

```tsx
{/* Status-tinted */}
<div className="p-4 rounded-md border border-(--borderColor-success-muted) bg-(--bgColor-success-muted)">
  <p className="text-xs font-medium text-(--fgColor-success) uppercase tracking-[0.05em]">Label</p>
  <p className="text-2xl font-semibold text-(--fgColor-default) mt-1 tabular-nums">42</p>
</div>

{/* Neutral with left accent indicator */}
<div className="p-4 bg-(--bgColor-default) border border-(--borderColor-default) rounded-md border-l-[3px] border-l-(--borderColor-accent-emphasis)">
  <p className="text-xs font-medium text-(--fgColor-muted) uppercase tracking-[0.05em] mb-2">Feature</p>
  <p className="text-2xl font-semibold text-(--fgColor-default) tabular-nums">123</p>
</div>
```

## Tables

Build every data table from the parts in `src/components/primitives/Table.tsx`. They give each table one style and correct semantics by default; do not hand-write `<table>` markup.

| Part | Renders | What it adds |
| --- | --- | --- |
| `Table` | scroll container + `<table>` | Requires `aria-label` or `aria-labelledby` (TypeScript enforces one). Scrolls horizontally; while the table overflows, the container becomes a named `role="region"` with `tabIndex={0}` so the keyboard can scroll it. `density="compact"` for nested tables. `className` goes on the scroll container (e.g. `hidden sm:block`). |
| `TableHead` / `TableBody` / `TableFoot` | `thead` / `tbody` / `tfoot` | Muted header band with a bottom border; body dividers and muted body text; foot is the totals row (muted surface, top border, semibold). |
| `TableRow` | `tr` | Body rows highlight on hover. |
| `TableHeader` | `th scope="col"` | `kind="number"` right-aligns. `sort={getColumnSort('key')}` turns it into a sort button with `aria-sort`. |
| `TableRowHeader` | `th scope="row"` | The first cell that names the row (user, model, date, "Total"). Accepts `rowSpan`. |
| `TableCell` | `td` | `kind="number"` right-aligns with `font-mono tabular-nums`. Accepts `colSpan`, `rowSpan`, `style`, `id`. |
| `TableEmptyRow` | `tr > td colSpan` | Centered muted message for an empty table or a search without matches. Pass `columnCount`. |
| `TableDetailRow` | `tr > td colSpan` | Expanded content, such as a nested `Table density="compact"`: muted, no padding, no hover. The content takes the row's width without widening the outer table, so a wide nested table scrolls in its own keyboard-focusable region. Pass `columnCount`, and `id` for the disclosure button's `aria-controls`. |

```tsx
const titleId = useId();
const { sortedData, getColumnSort } = useSortableTable({ data: rows, columns: ['user', 'credits'], getSortableValue });

<h3 id={titleId} className="text-sm font-medium text-(--fgColor-default)">Agent Users</h3>
<Table aria-labelledby={titleId}>
  <TableHead>
    <TableRow>
      <TableHeader sort={getColumnSort('user')}>User</TableHeader>
      <TableHeader kind="number" sort={getColumnSort('credits')}>AI Credits</TableHeader>
      {showCosts && <TableHeader kind="number">{costLabels.net}</TableHeader>}
    </TableRow>
  </TableHead>
  <TableBody>
    {sortedData.map(row => (
      <TableRow key={row.userKey}>
        <TableRowHeader>{row.user}</TableRowHeader>
        <TableCell kind="number" className="text-(--fgColor-default)">{formatDecimalQuantity(row.credits)}</TableCell>
        {showCosts && <TableCell kind="number" className="font-semibold text-(--fgColor-default)">{formatCurrency(row.net)}</TableCell>}
      </TableRow>
    ))}
    {sortedData.length === 0 && <TableEmptyRow columnCount={showCosts ? 3 : 2}>No users in this report.</TableEmptyRow>}
  </TableBody>
</Table>
<TablePagination ariaLabel="Agent Users pagination" ... />
```

Rules:

- Padding, alignment, font size and header typography come from the parts. Cell `className` is only for properties the parts do not set: `TableCell` text color and weight (body text color is inherited, so a color class on a cell wins), widths (`w-16`, `min-w-40`), `align-top` on `rowSpan` cells, sticky positioning, backgrounds and `whitespace-normal` for wrapping text. Never pass padding (`p-*`, `px-*`, `pl-*`, …), `text-left/right`, `text-xs/sm`, or a text color or weight on `TableRowHeader`: two utilities setting the same property on one element have no reliable winner. Indent or restyle content with an inner element instead (`<span className="ml-7">`), and use `TableDetailRow` for an unpadded cell.
- Name the table from the card heading with `aria-labelledby` and `useId` when there is one; otherwise use `aria-label`.
- Put clickable names inside `TableRowHeader` as `Link as="button" type="button"`; never put `onClick` on a `tr` or `th`.
- Keep the card, title and `TablePagination` outside `Table`. Pagination and sorting state stay in the component (`paginateRows`, `useSortableTable`).

### Why not Primer `DataTable`

`@primer/react` 38 ships `DataTable` and `Table` parts in `@primer/react/experimental`. We do not use them:

- Its table is `display: grid` with `grid-template-columns`, so `rowSpan` (daily model usage) and full-width expanded rows with nested tables (billing groups, daily consumption) do not lay out.
- `DataTable` is driven by a column configuration and sorts internally; our tables combine `useSortableTable` with `paginateRows`/`TablePagination` and conditional cost columns.
- Its cells are 12px with side borders, unlike the rest of the app; restyling Primer internals with Tailwind is not allowed (see above).
- It is exported from `experimental`.

The parts follow its conventions instead: `scope` on headers, row headers, `aria-sort` on sortable headers, `end`-aligned numeric columns.

### Migrating a hand-written table

| Old pattern | New |
| --- | --- |
| `<div className="overflow-x-auto"><table className="min-w-full" aria-label=…>` | `<Table aria-label=…>` or `<Table aria-labelledby={titleId}>` |
| `<thead>` / `<tr className="border-b …">` / `<th className="px-5 py-3 text-left text-xs font-semibold … bg-(--bgColor-muted)">` | `<TableHead><TableRow><TableHeader>` |
| Right-aligned `<th … text-right>` | `<TableHeader kind="number">` |
| `SortableColumnHeader label active direction onSort` | `<TableHeader sort={getColumnSort(key)}>` (add `kind="number"` unless `align="left"`). Delete `SortableColumnHeader` once the last use is gone. |
| `<tbody className="divide-y …">` + `<tr className="hover:bg-(--bgColor-muted) …">` | `<TableBody>` + `<TableRow>` |
| First `<td className="… font-medium text-(--fgColor-default)">` naming the row | `<TableRowHeader>` |
| `<td className="… text-right font-mono [tabular-nums]">` | `<TableCell kind="number">` (keep color/weight classes) |
| `<tr><td colSpan={n} className="… text-center">No …</td></tr>` | `<TableEmptyRow columnCount={n}>No …</TableEmptyRow>` |
| Totals in `<tfoot>` or a last body row with `bg-(--bgColor-muted)` | `<TableFoot><TableRow><TableRowHeader>Total</TableRowHeader>…` |
| Expanded row: a full-width `<tr><td id colSpan={n}>` holding a nested `<table>` | `<TableDetailRow columnCount={n} id={detailsId}><Table density="compact" aria-label=…>`; indent the nested first column with an inner `<span className="ml-7">`. A nested table wider than the row now scrolls inside the row instead of widening the outer table. |
| Date cell with `rowSpan` and `align-top` | `<TableRowHeader rowSpan={n} className="align-top">` |
| Sticky first column | `TableHeader className="sticky left-0 z-30 bg-(--bgColor-muted)"` (not sortable: a sorted header sets its own background); `TableRow className="group"` with `TableRowHeader className="sticky left-0 z-10 bg-(--bgColor-default) group-hover:bg-(--bgColor-muted)"`. Wrap responsive visibility with `Table className="hidden sm:block"`. |
| Heatmap cell colors | `style` on `TableCell` from `primerTokens.ts` helpers |

Test tables by role: `getByRole('table', { name })`, `columnheader`, `rowheader`, `cell`, and `aria-sort` on the header.

## Labels / Counters (Primer: Label, CounterLabel)

No labels or counters exist today. If you add one, use Primer `Label` or `CounterLabel` from `@primer/react`.

## Buttons (Primer: Button, IconButton)

```tsx
import { Button, IconButton } from '@primer/react';
import { ArrowLeftIcon, ChevronLeftIcon, XIcon } from '@primer/octicons-react';

<Button variant="primary" size="large" onClick={loadSample}>Try with sample data</Button>
<Button leadingVisual={ArrowLeftIcon} onClick={onBack}>Back to overview</Button>
<Button size="small" onClick={toggle}>Show all</Button>
<IconButton icon={XIcon} variant="invisible" size="small" aria-label="Hide chart" onClick={hide} />
<IconButton icon={ChevronLeftIcon} variant="invisible" aria-label="Previous page" disabled={page === 1} onClick={prev} />
```

`Button` and `IconButton` default to `type="button"`. `IconButton` shows its `aria-label` as a Primer tooltip and names itself with `aria-labelledby`. Do not wrap it in another tooltip. In the dark app header, use a default `Button`.

## Banners / Callouts (Primer: Banner)

```tsx
import { Banner } from '@primer/react';

<Banner variant="warning" title="Warning" description={message} />
```

Use `variant` `critical`, `warning`, `success`, `info` or `upsell`. `Banner` adds the matching Octicon and heading. The upload screen uses a compact critical banner inside a persistent alert region so file errors are announced.

Static explanatory notes inside cards may stay as token-styled boxes:

```tsx
<div className="p-4 rounded-md border border-(--borderColor-default) bg-(--bgColor-muted)">
  <p className="text-xs text-(--fgColor-muted)"><span className="font-semibold text-(--fgColor-default)">Note:</span> Description.</p>
</div>
```

## Tooltips

Use Primer's `Tooltip` from `@primer/react` for UI controls. Chart hover details use Recharts' `Tooltip`. `IconButton` already displays its accessible label as a tooltip, so do not wrap it in another tooltip.

## Breadcrumbs (custom; Primer: Breadcrumbs)

These stay as buttons because they change in-memory state and are heading-sized. See Retained Custom Controls.

```tsx
<nav aria-label="Breadcrumb">
  <ol className="flex items-center gap-2">
    <li><button onClick={onBack} className="text-2xl font-semibold tracking-tight text-(--fgColor-accent) hover:underline">users</button></li>
    <li aria-hidden="true" className="text-2xl font-semibold tracking-tight text-(--fgColor-muted)">/</li>
    <li aria-current="page" className="text-2xl font-semibold tracking-tight text-(--fgColor-default)">{name}</li>
  </ol>
</nav>
```

## Form Controls (Primer: FormControl, TextInput, SelectPanel)

```tsx
import { FormControl, Select, TextInput } from '@primer/react';
import { SearchIcon } from '@primer/octicons-react';

<FormControl>
  <FormControl.Label>Search users</FormControl.Label>
  <TextInput block size="large" leadingVisual={SearchIcon} className="min-w-56" value={query} onChange={e => setQuery(e.target.value)} />
</FormControl>

<SelectPanelDropdown
  label="Copilot Plan"
  value={plan}
  onChange={setPlan}
  options={[{ value: 'all', label: 'All plans' }]}
/>
```

- `FormControl` connects the label to the input. Do not add a redundant `aria-label`.
- When surrounding UI already names the field, keep the label for assistive tech with `<FormControl.Label visuallyHidden>`.
- `FormControl` lays out as a column aligned to the start. Use `block` to stretch an input across its column, and `className` (wrapper) for min/max widths.
- Use `size="large"` in filter bars and the default `medium` in compact card headers. Primer sets control heights from `--control-*-size`.
- For searchable single-choice filters, use Primer `SelectPanel` via `SelectPanelDropdown`. The wrapper controls the open state, maps string values to panel items, uses a plain button anchor, and omits the trigger and search icons.

### Multiple selection (Primer: Checkbox)

Do not use `<select multiple>` for user-facing multi-select: it requires Ctrl/Cmd-click and is hard to discover. Use a `fieldset` of Primer checkboxes:

```tsx
<fieldset aria-describedby="period-hint" className="flex flex-col gap-1.5 text-sm">
  <legend className="font-medium text-(--fgColor-default)">Billing Period</legend>
  {options.map(o => (
    <label key={o.value} className="inline-flex items-center gap-2 text-(--fgColor-default)">
      <Checkbox value={o.value} checked={selected.includes(o.value)} onChange={toggle} />
      {o.label}
    </label>
  ))}
  <p id="period-hint" className="text-xs text-(--fgColor-muted)">Leave all unchecked to include every month</p>
</fieldset>
```

## Pagination (Primer: Pagination)

Use the shared `TablePagination` wrapper for tabular data. It accepts a zero-based page index, item count, page size, and accessible label; it passes a one-based page to Primer `Pagination` and renders its numbered controls as buttons to avoid hash navigation for in-memory tables. Keep page slicing in the table component and reset its page index when search/filter changes.

## Chart / Table Toggles

Use a single `Button size="small"` whose label names the next view ("Show Table", "Chart"). No segmented controls exist today. If you need one, use Primer `SegmentedControl`.

## Progress Bars and Loading (Primer: ProgressBar, Spinner)

```tsx
import { ProgressBar, Spinner } from '@primer/react';

<ProgressBar progress={pct} bg="accent.emphasis" aria-label="File processing progress" />
<ProgressBar barSize="small" progress={daysPercent} aria-label="Days active" aria-valuetext="19 of 31 days" className="flex-1" />
<Spinner size="medium" srText={null} className="text-(--fgColor-accent)" />
```

Always give `ProgressBar` an `aria-label`, and add `aria-valuetext` when the percentage alone is unclear. The default fill is the success color. Pass `srText={null}` to `Spinner` only when visible text already describes the loading state.

## Drill-Down Links (Primer: Link)

```tsx
import { Link } from '@primer/react';

<Link as="button" type="button" className="font-medium" onClick={() => onSelect(user)}>username</Link>
```

Set font size on the parent element. Primer's button-link CSS sets `font-size: inherit` and overrides `text-*` utilities.

## Empty States (Primer: Blankslate)

```tsx
<div className="flex items-center justify-center h-64 text-(--fgColor-muted) text-sm">No data available</div>
```

## Data-Semantic Text Colors

- **Discounts / savings:** `text-(--fgColor-success)` (discounts prefixed with `-$`)
- **Overages / alerts:** `text-(--fgColor-danger) font-medium`
- **Warnings:** `text-(--fgColor-attention)`
