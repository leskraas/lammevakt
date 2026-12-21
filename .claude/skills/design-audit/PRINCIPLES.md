# Principles

The principles the audit judges each screen and flow against. Each says what
holds, how to check it, and what counts as a finding. **Measured** checks come
from `scripts/audit.mjs`; **judged** checks come from the screenshots.

## Hierarchy

Each screen has one most important thing, and the eye lands on it first.

- **Judged**: the squint test. Blur the screenshot (or squint): the primary
  action and the screen's main content still stand out, in that order.
- **Judged**: one primary action per screen or section. Two equally loud
  buttons, or a primary action styled like a secondary one, is a finding.
- **Measured**: headings run in order (`headings`): one `h1`, no skipped level.

## Contrast

Text and the controls a user must see stand out from what is behind them.

- **Measured** (`contrast`): body text at least 4.5:1 against its background,
  large text (24px, or 18.66px bold) at least 3:1 (WCAG 2.2 AA). Every failure
  is a finding; text over an image or gradient is reported as `unknown` and
  judged from the screenshot.
- **Judged**: borders, focus rings and icons that carry meaning reach 3:1
  against their surroundings.

## Typography

Few sizes and weights, each with a job.

- **Measured** (`type`): the distinct font sizes in use. More than about six
  on one screen, or sizes a pixel or two apart, is a scale that drifted.
- **Measured**: body text under 16px on mobile, or any text under 12px.
- **Judged**: line length in reading text stays near 45–75 characters; line
  height gives body text room (about 1.4–1.6).

## Spacing and alignment

Space groups what belongs together and separates what doesn't.

- **Judged**: related things sit closer to each other than to unrelated
  things (proximity). Labels sit nearer their field than the field above.
- **Judged**: edges line up on a shared grid; one spacing scale repeats.
  Gaps that differ by a few pixels for no reason are a finding.

## Consistency

The same thing looks and behaves the same everywhere.

- **Measured** (`palette`): the distinct text and background colours in use.
  Colours a little off the design tokens are drift.
- **Judged**: the same component (button, card, table, form field) has one
  look and one behaviour across screens. The same word means one thing.

## Feedback and states

Every action is acknowledged, and every state a user can reach is designed.

- **Judged**: an action shows that it happened within about 100ms (a pressed
  state, a spinner, an optimistic change), and says when it is done or failed.
- **Judged**: each list and view has an empty state that says what to do, a
  loading state that keeps the layout, and an error state that says what went
  wrong and how to recover. A blank screen or a raw error is a finding.
- **Judged**: destructive actions ask, or can be undone.

## Flow

A task takes no more steps or decisions than it needs.

- **Judged**: count the steps and the decisions in each flow. A step that only
  confirms, a choice the product could make, or a field it already knows is a
  finding.
- **Judged**: a user always knows where they are, how they got there, and how
  to go back (titles, navigation state, breadcrumbs or a back action).
- **Judged**: copy uses the users' words (the glossary), names buttons by what
  they do ("Save customer", not "OK"), and says errors in plain language.

## Affordance

What can be acted on looks like it, and what can't, doesn't.

- **Judged**: links and buttons look interactive; plain text and decoration
  don't. Disabled controls look disabled and say why when it isn't obvious.

## Mobile and access

The product works on a phone and for everyone.

- **Measured** (`targets`): touch targets on mobile at least 24×24px (WCAG
  2.5.8, a finding below it) and ideally 44×44px (a `low` finding below it).
- **Measured** (`overflow`): no horizontal scroll at 390px.
- **Measured** (`alt`, `labels`): images carry alt text; form fields have a
  label.
- **Judged**: the primary action is in reach of the thumb on mobile, and the
  layout reflows rather than shrinks.
