# Button

Capsule buttons in five variants; use **filled** at most once per view, for the action the view exists for ("Publish", "Add screen").

- **tinted** for a strong secondary action, **gray** for everything else, **plain** inside toolbars and rows, **destructive** for remove and unpair.
- Labels are verbs in sentence case. An icon-only button needs `aria-label`.
- Sizes: `sm` (28px) in dense tables, `md` (32px) default, `lg` (44px) for touch-first and empty-state calls to action.
- The consumer provides the icon (a 16px `currentColor` line icon).
