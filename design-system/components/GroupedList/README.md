# GroupedList

An inset, rounded list of related rows on `surface`, with hairline separators indented to the text, as in iOS Settings. Use `ListRow` for each row.

- A short header names the group; an optional footer explains it.
- A row with `onClick` becomes a button with a chevron. Put status pills in `accessory`, short values in `detail`.
- The consumer provides any `leading` thumbnail or icon (32–40px, `radius-sm`).
