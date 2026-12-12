# Accessibility checklist

## Done in the code
- Dialogs (`Modal`): focus moves in, Tab/Shift+Tab stay inside, Esc closes, focus returns to the opener.
- Charts: `role="img"` with a text summary, focusable bars/points with tooltips, and a hidden data table for screen readers.
- Status is shown with text badges, never colour alone.
- Lime text on light backgrounds uses `--lime-text` (#476f00, contrast about 5.5:1); dark mode keeps bright lime.
- Seller badge colours were chosen for at least 4.5:1 on their tinted backgrounds.
- Offline bar and toasts use `role="status"`; errors use `role="alert"`.
- Seller layout is mobile-first (`seller.css`): works at 320 px wide; tables scroll inside their own box.

## Check yourself (5 minutes)
1. Keyboard only: Tab through Home -> Products -> Cart -> Seller dashboard. Every control reachable, focus ring always visible, no keyboard traps.
2. Zoom to 200%: nothing is cut off or overlaps.
3. DevTools -> Rendering -> "Emulate vision deficiencies": status text is still understandable.
4. Lighthouse -> Accessibility, and the "axe DevTools" extension: fix anything red.
5. Headings: each page has one `h1` (the product and catalog pages do; seller pages use `h2` for the business name under the site header).

## Known gaps
The original `style.css` is desktop-first (`max-width` queries) and a few decorative lime-on-dark areas (announcement bar, chat panel) are intentional dark surfaces. Convert them to mobile-first gradually when you touch those components.
