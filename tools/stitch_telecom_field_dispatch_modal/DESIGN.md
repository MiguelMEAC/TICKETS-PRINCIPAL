---
name: TeleOps Command Interface
colors:
  surface: '#faf8ff'
  surface-dim: '#d2d9f4'
  surface-bright: '#faf8ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f2f3ff'
  surface-container: '#eaedff'
  surface-container-high: '#e2e7ff'
  surface-container-highest: '#dae2fd'
  on-surface: '#131b2e'
  on-surface-variant: '#584237'
  inverse-surface: '#283044'
  inverse-on-surface: '#eef0ff'
  outline: '#8c7164'
  outline-variant: '#e0c0b1'
  surface-tint: '#9d4300'
  primary: '#9d4300'
  on-primary: '#ffffff'
  primary-container: '#f97316'
  on-primary-container: '#582200'
  inverse-primary: '#ffb690'
  secondary: '#006398'
  on-secondary: '#ffffff'
  secondary-container: '#5bb8fe'
  on-secondary-container: '#00476e'
  tertiary: '#006c49'
  on-tertiary: '#ffffff'
  tertiary-container: '#00b07a'
  on-tertiary-container: '#003b26'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#ffdbca'
  primary-fixed-dim: '#ffb690'
  on-primary-fixed: '#341100'
  on-primary-fixed-variant: '#783200'
  secondary-fixed: '#cce5ff'
  secondary-fixed-dim: '#93ccff'
  on-secondary-fixed: '#001d31'
  on-secondary-fixed-variant: '#004b73'
  tertiary-fixed: '#6ffbbe'
  tertiary-fixed-dim: '#4edea3'
  on-tertiary-fixed: '#002113'
  on-tertiary-fixed-variant: '#005236'
  background: '#faf8ff'
  on-background: '#131b2e'
  surface-variant: '#dae2fd'
typography:
  headline-xl:
    fontFamily: Inter
    fontSize: 2rem
    fontWeight: '700'
    lineHeight: 2.5rem
    letterSpacing: -0.025em
  headline-lg:
    fontFamily: Inter
    fontSize: 1.5rem
    fontWeight: '600'
    lineHeight: 2rem
    letterSpacing: -0.02em
  headline-md:
    fontFamily: Inter
    fontSize: 1.25rem
    fontWeight: '600'
    lineHeight: 1.75rem
    letterSpacing: -0.015em
  headline-sm:
    fontFamily: Inter
    fontSize: 1.125rem
    fontWeight: '600'
    lineHeight: 1.5rem
    letterSpacing: -0.01em
  body-lg:
    fontFamily: Inter
    fontSize: 1rem
    fontWeight: '400'
    lineHeight: 1.5rem
  body-md:
    fontFamily: Inter
    fontSize: 0.875rem
    fontWeight: '400'
    lineHeight: 1.25rem
  body-sm:
    fontFamily: Inter
    fontSize: 0.75rem
    fontWeight: '400'
    lineHeight: 1rem
  telemetry-lg:
    fontFamily: JetBrains Mono
    fontSize: 1.125rem
    fontWeight: '600'
    lineHeight: 1.5rem
    letterSpacing: -0.02em
  telemetry-md:
    fontFamily: JetBrains Mono
    fontSize: 0.875rem
    fontWeight: '500'
    lineHeight: 1.25rem
    letterSpacing: -0.01em
  telemetry-sm:
    fontFamily: JetBrains Mono
    fontSize: 0.75rem
    fontWeight: '500'
    lineHeight: 1rem
    letterSpacing: 0em
  label-caps:
    fontFamily: Inter
    fontSize: 0.6875rem
    fontWeight: '700'
    lineHeight: 0.875rem
    letterSpacing: 0.06em
rounded:
  sm: 0.125rem
  DEFAULT: 0.25rem
  md: 0.375rem
  lg: 0.5rem
  xl: 0.75rem
  full: 9999px
spacing:
  gutter: 1rem
  gutter-desktop: 1.5rem
  margin: 1rem
  margin-desktop: 2rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 0.75rem
  space-lg: 1rem
  space-xl: 1.5rem
  space-2xl: 2rem
---

## Brand & Style

This design system targets mission-critical telecommunications operations, field engineering dispatch, and network operations center (NOC) environments. The aesthetic marries high-density technical utility with modern clarity—blending high-precision enterprise software with tactile, responsive feedback.

The interface evokes uncompromising operational readiness, clarity under stress, and situational awareness. It eliminates visual noise to reduce cognitive fatigue during multi-hour operational shifts.

### Visual Style
- **High-Density Technical Utility**: Structural grid-first layouts that prioritize rapid data triage without sacrificing optical balance.
- **Selective Glassmorphism HUD**: Subtly frosted control strips, floating action bars, and sticky telemetry heads (`backdrop-blur-md` with 80% opacity) that anchor the user in context.
- **Tactile Micro-Interactions**: Direct physical responsiveness via micro-scaling (`scale-[0.98]`), calibrated border illumination, and explicit active states on actionable telemetry points.
- **Zero Nested Scroll**: Strict single-viewport layout discipline. Worksurfaces scroll globally or leverage dedicated tabbed panels; internal double-scroll overflow states are strictly prohibited.

## Colors

The palette establishes an ultra-clean, clinical canvas calibrated for prolonged screen exposure under fluorescent field offices and bright control rooms.

### Palette Architecture
- **Canvas & Structural Neutrals**:
  - Base Viewport Background: `#F8FAFC` (Slate-50)
  - Surface Card / Raised HUD: `#FFFFFF`
  - Subtle Surface Alt: `#F1F5F9` (Slate-100)
  - Hairline Dividers & Borders: `#E2E8F0` (Slate-200)
  - Interactive Hover Borders: `#CBD5E1` (Slate-300)
  - Structural Emphasized Borders: `#94A3B8` (Slate-400)
  - Primary Typography: `#0F172A` (Slate-900)
  - Secondary / Metadata Typography: `#475569` (Slate-600)
  - Muted Label Typography: `#64748B` (Slate-500)

- **Primary Accent (High-Visibility Operations Orange)**:
  - Primary Base: `#F97316` (Orange-500)
  - Primary Hover: `#EA580C` (Orange-600)
  - Primary Active / Pressed: `#C2410C` (Orange-700)
  - Primary Surface Wash: `#FFF7ED` (Orange-50)
  - Reserved strictly for irreversible actions, primary workflow triggers, dispatch approvals, and main action buttons.

- **Secondary Accent (Electric Stepper Blue)**:
  - Secondary Base: `#0284C7` (Sky-600) / `#2563EB` (Blue-600)
  - Stepper Fill & Active Link: `#0284C7`
  - Selected Row Highlight: `#F0F9FF` (Sky-50)
  - Governs workflow steppers, execution progress, link highlights, and state transitions.

- **Telemetry & Signal Status (Semantic Spectrum)**:
  - **Nominal Signal (Emerald)**: `#10B981` (Base), `#ECFDF5` (Soft Fill), `#047857` (High-Contrast Text). Used for optimal RF links, active carrier locks, and operational nodes.
  - **Marginal / Alert (Amber)**: `#F59E0B` (Base), `#FFFBEB` (Soft Fill), `#B45309` (High-Contrast Text). Used for high attenuation, thermal warnings, and SLA timers approaching thresholds.
  - **Critical Failure (Rose)**: `#F43F5E` (Base), `#FFF1F2` (Soft Fill), `#BE123C` (High-Contrast Text). Used for link drops, fiber cuts, and packet loss breaches.

## Typography

The type system balances human-readable operational narratives with computer-precise numeric telemetry.

- **Inter**: Governs navigation, headers, forms, ticket descriptions, and status descriptions. Leverages font features `cv02`, `cv03`, and `cv04` for unambiguous character distinction.
- **JetBrains Mono**: Strictly applied to RF metrics (e.g., `-64 dBm`, `32 dB SNR`, `98.4% CCQ`), ticket hashes (`#TOC-84920`), IP/MAC addresses, frequency bands (`5.825 GHz`), and MSISDN/phone numbers. Monospaced tabular alignment ensures columnar parity across dense monitoring matrices.
- **Hierarchy Protocol**:
  - `label-caps` is uppercase with tight tracking for section markers and metadata keys (`CARRIER TX`, `BER RATE`).
  - `telemetry-md` is default for all operational field values.

## Layout & Spacing

The design system uses a 4px/8px baseline grid designed to maximize information density without claustrophobia.

### Viewport & Window Disciplines
- **Single Canvas Rule**: Layout heights match viewport boundaries (`h-screen overflow-hidden`). Scrollable data resides strictly in primary content stages; child modules, sidecards, and metrics must flex or paginate. Nested scrollbars are explicitly prohibited.
- **Desktop Grid**: 12-column layout with 24px (`space-xl`) standard gutter. Side navigation collapses to an icon-rail (64px) or full drawer (240px). Primary telemetry monitoring grids use a 6- or 12-column split.
- **Tablet / Field Laptop Breakpoints (`768px - 1024px`)**: Side panels convert to off-canvas sheets. Monitoring grids collapse to 2 columns with fixed minimum card widths of 320px.

## Elevation & Depth

Visual hierarchy is primarily driven by structured borders and tonal shifts rather than heavy cast shadows, preserving crisp edge legibility on low-nit mobile field screens.

### Elevation Architecture
- **Base Canvas (Level 0)**: `#F8FAFC`. Background bedrock.
- **Panel Surface (Level 1)**: `#FFFFFF` encased in a crisp `1px solid #E2E8F0` border. No drop shadow.
- **Tactile Floating / HUD Surfaces (Level 2)**: Background `#FFFFFF` at 85% opacity with `backdrop-blur-md`, bordered with `#CBD5E1`. Shadow: `0 4px 6px -1px rgba(15, 23, 42, 0.05), 0 2px 4px -2px rgba(15, 23, 42, 0.05)`.
- **Command Overlays & Dialogs (Level 3)**: `#FFFFFF` surrounded by `1px solid #94A3B8`. Shadow: `0 20px 25px -5px rgba(15, 23, 42, 0.08), 0 8px 10px -6px rgba(15, 23, 42, 0.04)`.

## Shapes

The shape system adopts a technical, controlled radius scale (`roundedness: 1` — Soft / Engineered).

- **Standard Elements (0.25rem / 4px)**: Buttons, inputs, chips, table cell pills, data cards, and telemetry indicators.
- **Panels & Overlays (0.5rem / 8px)**: Modals, HUD headers, alert drawers, and primary cards.
- **Pill / Circular (9999px)**: Strictly reserved for status beacon dots, numeric count badges, and avatar nodes. Full-pill buttons are avoided to preserve the disciplined, tool-like aesthetic.

## Components

### Buttons
- **Primary Operational Action**: Background `#F97316` (High-Vis Orange), border none, text `#FFFFFF`, font weight 600. Hover: `#EA580C`. Active: `#C2410C` with `scale-[0.98]`. Focus ring: 2px `#F97316` with 2px offset.
- **Secondary Action**: Background `#FFFFFF`, border `1px solid #E2E8F0`, text `#0F172A`. Hover: `#F1F5F9` border `#CBD5E1`.
- **Ghost Utility**: Background transparent, text `#475569`. Hover: `#F1F5F9`, text `#0F172A`.
- **Metric Micro-Action**: Height 28px, padding `0 8px`, font JetBrains Mono, size 12px. Designed for inline reset, ping, or trace actions inside telemetry rows.

### Steppers (Electric Blue Highlights)
- Horizontal bar or segmented breadcrumbs tracking work orders and circuit handoffs.
- **Active State**: Track fill `#0284C7`, marker dot `#0284C7` with white inner core and a subtle electric aura (`box-shadow: 0 0 0 3px rgba(2, 132, 199, 0.2)`).
- **Completed State**: Marker filled with `#0284C7` displaying check icon, trailing track line `#0284C7`.
- **Upcoming State**: Track and dot border `#E2E8F0`, dot center `#FFFFFF`.

### Chips & Telemetry Badges
- Composed with `JetBrains Mono`, 12px, font weight 500, padding `2px 8px`, radius 4px.
- **Signal Emerald**: Background `#ECFDF5`, border `1px solid #A7F3D0`, text `#047857`. Displays RF locks, healthy BGP sessions, and live SNR.
- **Signal Amber**: Background `#FFFBEB`, border `1px solid #FDE68A`, text `#B45309`. Displays warning thresholds and marginal latency.
- **Signal Red**: Background `#FFF1F2`, border `1px solid #FECDD3`, text `#BE123C`. Displays down interfaces, fiber alarms, and high packet drop.

### Form Inputs & Telemetry Filters
- Height 36px (compact) or 40px (standard).
- Background `#FFFFFF`, border `1px solid #E2E8F0`, typography `#0F172A`, placeholder `#94A3B8`.
- Focus state: Border `#0284C7`, box-shadow `0 0 0 1px #0284C7`.
- Telemetry filter chips within search bars use mono prefixes (e.g., `snr:>25dB`).

### Cards & Telemetry Blocks
- Structure: White base, crisp `#E2E8F0` perimeter border, padding `16px`.
- Metric header: Uppercase Inter `label-caps` in `#64748B`.
- Metric value: JetBrains Mono `telemetry-lg` in `#0F172A` paired with inline delta or indicator dot.
- No heavy outer shadows; nested sections within cards utilize `#F8FAFC` background with inset hairline borders.

### Data Tables & Telemetry Matrix
- Dense rows with 36px fixed heights.
- Header: `#F8FAFC`, uppercase `#64748B`, border-bottom `1px solid #CBD5E1`.
- Alternating subtle rows avoided in favor of crisp hover highlight: `#F0F9FF` (Sky-50) on cursor over, establishing instant correlation across horizontal columns.