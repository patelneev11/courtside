# UI Foundation preview

The component gallery at `/ui-preview` is a specimen, not a sign-up or booking
flow. It uses sample copy and has no submission, account, payment, or tier logic.

- **Theme and type:** show the Day or Night palette and the UI type scale.
  Respect the system setting unless `?theme=light` or `?theme=dark` is set.
  Use Inter for UI copy and JetBrains Mono only for the sample UTR value.
- **Form controls:** show “Email address” empty with a hint and with an invalid
  value and recovery text. Show “Continue” ready, “Sending link…” loading,
  and “Continue” disabled.
- **Booking controls:** show “Available” and “Waitlist” badges, a selected time
  and an available time, and an unavailable (disabled) time. Show info, success,
  and error messages independently.
- **Layout:** a full-width token specimen above two cards, stacked on narrow
  screens. Use native labeled controls and keyboard interactions, visible focus,
  and at least 44 × 44 CSS px targets.

Web consumers import `@courtside/ui/styles.css` and render the output of
`getThemeCss()` in a stylesheet. The theme and scale tokens themselves do not
depend on React or the DOM.
