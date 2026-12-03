# InfoDotNet — design system

InfoDotNet is a web platform for running digital signage: upload media, build playlists, schedule them onto screens, and watch every screen from one place. The interface is quiet, precise and content-first, in the spirit of Apple's platforms. The brand itself is louder: a Cobalt screen with a Sunbeam corner, built to be recognized from across a room.

## Logo

The mark is a rounded screen whose top-right corner peels over, like a fresh poster going up in an ad space. The peel is the one quirk; everything else is plain geometry that stays readable at 16px and at billboard distance. Files are in the Logos asset group. On load, the app animates it: the screen pops in, the corner flips over its diagonal from Cobalt to Sunbeam, and the wordmark wipes in.

## Principles

- **Content is the hero.** Previews of what plays on a screen always sit on the black `stage`, whatever the theme.
- **One loud color, one spark.** `accent` (Cobalt) carries actions and selection. `sunbeam` appears sparingly: the logo's corner, urgent schedule slots, highlights on dark. No gradients, no glow.
- **Clarity at a glance.** Screen health is a status pill with a dot and a word (`green`, `orange`, `red` on their `-soft` grounds). Color is never the only signal.
- **Every action answers.** Saves, adds and deletes confirm with a toast; reversible removals offer Undo.

## Voice

Write the way a calm, competent operator talks. Short sentences, sentence case, no exclamation marks, no emoji.

- Buttons are verbs: "Add screen", "Publish", "New playlist".
- Status is a plain fact: "Online", "Last seen 3 min ago", "Nothing scheduled".
- Errors say what happened and what to do: "That code has expired. Refresh the player to get a new one."

## Color: the Signal palette

Blue and yellow is the pairing road signs use for distance legibility.

| Name | Light | Dark | Role |
|---|---|---|---|
| Cobalt | `#2B4BFF` | `#2B4BFF` fill, `#8C9BFF` text | `accent`, `accent-fill` |
| Sunbeam | `#FFC93C` | `#FFC93C` | `sunbeam` (text on it is `on-sunbeam`) |
| Night | `#111322` | page `#0B0C14` | `label` in light, the dark-theme ground |
| Paper | `#F7F6F2` | text `#F7F6F2` | `bg` in light, `label` in dark |

- Text: `label` and `label-2` pass 4.5:1 on `bg` and `surface` in both themes. `label-3` is for placeholders and chevrons only.
- Never put `sunbeam` on Paper or white; it fails contrast. Use it on Cobalt or Night.
- Status: `green` / `orange` / `red` text on their `-soft` grounds.

## Type

The system face first (SF Pro on Apple devices), Inter as the web fallback. `display` for titles of 22px and up, `sans` for everything else, `mono` for pairing codes. `brand` (Montserrat 800) is for the wordmark only.

## Layout

- Sidebar (240px, `material`) plus content; it becomes a top bar under 860px and icon-only under 560px (labels stay available to screen readers).
- Inset grouped lists (`radius-lg`) with hairline `separator` rows. Media grids use `space-5` gaps.
- Touch screens get 44px targets and 16px inputs. Sheets become bottom sheets on phones.

## Shape

Corners are generous and concentric: `radius-sm` inputs, `radius-md` media cards, `radius-lg` lists, `radius-xl` sheets. Buttons and pills are capsules (`radius-pill`).

## Motion

Motion explains where things came from and where they went.

- Enter decelerates (`cubic-bezier(.2,.8,.2,1)`, ~360ms); exit accelerates and runs ~60% as long (~170ms).
- Pages rise in by 10px; sibling cards stagger by 40ms, capped at 280ms.
- Sheets scale up from 97% and leave faster than they came. Toasts spring up from the bottom.
- Lists reorder with FLIP: items glide to their new place rather than jumping.
- The segmented control's thumb slides between options.
- Player slides crossfade over 700ms with a 2.5% settle.
- Everything collapses to instant under `prefers-reduced-motion`.

## Iconography

Line icons at a 1.6px stroke with round caps and joins on a 24px grid, in `currentColor`. Icons sit beside a label and never stand alone without an accessible name.

## Components

`Button` (filled, tinted, gray, plain, destructive), `SegmentedControl`, `Switch`, `StatusPill`, `GroupedList` with `ListRow`, and `TextField`. They live in `components/bundle.js` as `window.InfoDotNet` and expect React 18 on the page. Their classes (`ads-*`) are in `components/bundle.css` and read the tokens as CSS variables.
