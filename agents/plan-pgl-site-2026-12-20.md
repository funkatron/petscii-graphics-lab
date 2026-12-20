# PETSCII Graphics Lab site plan

Last updated 20 December 2026.

This is the product site plan for PETSCII Graphics Lab. The rules every Meade Street site shares are in the [marketing sites guide](https://github.com/funkatron/meadestreet-handbook/blob/main/marketing-sites.md); this plan holds only what is specific to the Lab. Pricing and launch timing come from the Claude Docs doc "Commercial launch plan".

## Next action

Edward buys **petsciigraphicslab.com** in the Cloudflare dashboard. Then the site repository can be created from `funkatron/project-template` (guide build step 2).

## Product intake

Answers to the guide's intake questions. "Open" means not decided yet.

| Topic | Answer | Source |
| --- | --- | --- |
| Name | **PETSCII Graphics Lab**; **PETSCII Lab** where space is short | AGENTS.md, Names and branding |
| Domain | **petsciigraphicslab.com**, site at the root. Not bought yet | Edward, 20 Dec |
| Prices | iPad **$9.99** (App Store); Mac, Windows and Linux **$14.99** (itch.io, buyers may pay more). One-time purchase | Launch plan |
| Launch offer | **$7.99** iPad and **$11.99** desktop for the first 14 days. Show the end date once the launch date is set | Launch plan |
| Show prices before launch | **Yes, show prices now.** Name the launch offer without a date until the launch date is chosen | Edward, 20 Dec |
| Where it sells | App Store (iPad) and itch.io (desktop) | Launch plan |
| Free version | The browser editor at https://funkatron.github.io/petscii-graphics-lab/, linked as "Try it". Open: whether it stays complete or becomes a demo | Launch plan, open question |
| Version and readiness | 0.52.23 on 20 Dec. Desktop and iPad builds exist; store accounts and signing are not done | `app-version.js`, packaging plan |
| Launch date | Not yet. Chosen three weeks after the builds, this page and the clips are finished, then not moved | Launch plan |
| Audience | People who draw PETSCII art and own, or emulate, a Commodore 64, C128 or Plus/4 | Launch plan |
| Headline | Draw PETSCII art, animate it, run it on a real Commodore (DRAFT) | Launch plan |
| Three points | Touch-first drawing; animation effects; program and disk exports for C64, C128 and Plus/4 | Launch plan |
| Must not claim | See [Claims to avoid](#claims-to-avoid) | AGENTS.md, guide |
| Compatibility | iPad; Mac, Windows and Linux desktop; any current browser for the free version. Exports run on C64, C128 (40 and 80 columns) and Plus/4, with players for REU, C128 extra RAM and Plus/4 256 KB. Open: minimum iPadOS and desktop OS versions | README, AGENTS.md |
| Proof assets | The desk photo exists (C128, Plus/4, two 1541 drives, CRT). No clips of exports on real hardware yet. Stand-ins: the itch.io cover GIF in `docs/media/itch-cover/` and editor screen recordings, marked DRAFT | Edward, 20 Dec |
| Tester quotes | None yet. The feedback round collects them, used only with permission | Launch plan |
| License and source | BSD 3-Clause; source at https://github.com/funkatron/petscii-graphics-lab. Open: the "what you make is yours" sentence, which Edward approves | `LICENSE`, launch plan |
| Hardware for the AI line | Commodore 128 and Commodore Plus/4 | Launch plan |
| Credits | Open | — |
| Languages | English at launch. German, then Dutch, after the feedback round | Launch plan |
| Mailing list | The shared Buttondown list, no product tag | Guide, decision 3 |
| Who made this | **A personal story**, not the company line: a short blurb in Edward's voice on how long he has been a Commodore fan and user, and how he fell in love with the Commodore 8-bit machines, with the desk photo in place of a headshot | Edward, 20 Dec |

## Decisions that differ from the guide

1. **Who made this.** The guide's decision 4 defaults to a company line with no name, and its company facts say sites speak as the company. For this site Edward chose a personal story (20 Dec), because the Lab trades on nostalgia: visitors should hear how long he has been a Commodore fan and user, and how he fell in love with the 8-bit machines. Treat it as an exception for this site; the handbook's decision 4 is unchanged for now. Edward writes the blurb; do not draft his history for him.
2. **Prices before launch.** The guide's safe default is "coming soon". Edward chose to show prices now.

## Claims to avoid

Claim only what has been checked, and say how.

| Do not say | Why | Say instead, for now |
| --- | --- | --- |
| "Verified on real hardware" | Exports pass in the VICE emulator on PAL and NTSC; physical hardware is still a follow-up (AGENTS.md, `docs/c64-output.md`) | "Tested in the VICE emulator on PAL and NTSC machines" |
| "Tested by hand on a Commodore 128 and Plus/4" (the AI line) | Same reason | Hold the AI line as DRAFT until an export has run on the real machines |
| "The only", "the first", "the best" | Not proven | Say what it does |
| Commodore names in the logo, product name or domain | AGENTS.md and the guide | Machine names in descriptions only |

When a clip of an export running on the real C128 or Plus/4 exists, the first two rows can change.

## Page outline

The guide's standard outline, filled for the Lab. All copy is DRAFT until Edward approves it.

| Order | Block | Contents |
| --- | --- | --- |
| 1 | Headline | Draw PETSCII art, animate it, run it on a real Commodore |
| 2 | Hero clip | Until real-hardware footage exists: the itch.io cover animation or an editor recording, about 10 s, muted, inline |
| 3 | Buy or sign up | App Store $9.99 and itch.io $14.99, each marked "coming"; the launch offer named; "Try it free in your browser"; the email signup |
| 4 | Three points | Touch-first drawing; animation effects; program and disk exports for C64, C128 and Plus/4 |
| 5 | Compatibility | iPad, Mac, Windows, Linux, browser; the machines and memory expansions the exports support |
| 6 | Proof | The desk photo now; real-hardware clips and tester quotes later |
| 7 | How it's made | Design approach, plus the AI disclosure line (DRAFT, see above) |
| 8 | Mailing list | "Hear about new releases" |
| 9 | About | Edward's blurb on his years as a Commodore fan and user, with the desk photo, plus the lineage line "In the spirit of the old construction sets" |
| 10 | Footer | © Meade Street LLC, contact email, source and BSD license links, privacy note, and the line for hardware makers: "Building this into hardware? I can help." |

## Look

Drawn from the product, as the guide asks:
- The machine palettes and real C64 glyphs, used as art and texture, never as the logo.
- The editor's design system (IBM Plex Sans, the c64c theme colors) for text and controls, with a bolder display face for headlines. The face is open.
- Pixel art scaled by whole numbers with `image-rendering: pixelated`.

## Build steps

The guide's steps, one pull request each, in the site's own repository.

| Step | Status |
| --- | --- |
| 1. Intake | Done except the open items above. Domain chosen, not bought |
| 2. Repository from `funkatron/project-template` | Waits for Edward |
| 3. Cloudflare hosting and the domain | Waits for the domain purchase |
| 4. Page skeleton with DRAFT copy | Not started |
| 5. Copy pass with Edward | Not started |
| 6. Signup form | Not started |
| 7. Real assets | Waits for footage |
| 8. Share preview | Not started |
| 9. Go live | Edward's OK |
