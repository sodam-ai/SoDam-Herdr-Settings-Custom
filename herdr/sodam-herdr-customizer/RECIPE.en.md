# Herdr Customizer (sodam-herdr-customizer)

A Herdr 0.1.20 mod that opens as a dialog over your screen. It shows the settings, keybindings and themes Herdr is using right now in five tabs, offers a button that confirms Herdr can write files, and a button that creates a new theme file where only the accent color differs. It does not change your existing settings, keybindings or theme files. **It is a pre-release: checked on one Windows PC with Herdr 0.1.18 and 0.1.20 only (closing on 0.1.20 only), and the screen text is Korean only.**

![Herdr Customizer](preview.png)

> The screen text of this mod is Korean only. The Korean version of this brief is `RECIPE.md`.

## What you see

- One dialog, 960 wide and 0.9 of the window high (`overlay.kind` is `dialog` in `mod.json`). It takes no place in a tab or sidebar (`place: none`).
- Top line: the title "허더 커스터마이저", a green pill "기존 설정은 안 바꿈" (does not change existing settings), and a pill on the right that reads "쓰기 점검 통과 기록 있음" (write check pass on record), "쓰기 점검 실패" (write check failed) or "쓰기 점검 전" (not yet checked).
- Below it, five tabs: **개요 (overview) · 단축키 (keys) · 설정 (settings) · 테마 (themes) · 안전 (safety)**.
  - Overview: Herdr version, number of keybindings, number of settings shown, and how many entries this tool added (0 today).
  - Keys: all keybindings grouped by section, with a search box. View only.
  - Settings: of the items this tool knows (up to 14), the values of those Herdr actually has (11 on the development PC). View only.
  - Themes: six accent colors to choose from (blue, purple, green, orange, pink, teal), a theme copy button, and the theme list.
  - Safety: where this tool may write and where it never writes, plus the write check button.
- Bottom line: "Esc 닫기 · 허더의 기존 설정·단축키·테마는 바꾸지 않음" (Esc closes; existing settings, keybindings and themes are not changed).

## How it behaves

- **Open:** `herdr-app do mod.open --name sodam-herdr-customizer`. No key is bound (`keys.json` is left alone).
- **Close:** run the same command once more, or press `Esc` once in an empty tab. Both were seen to close it on Herdr 0.1.20 on 2026-12-06.
- **Reads:** when the dialog opens it reads `keys.json`, `customizer-owned.json` and `customizer-selftest.tmp` in the Herdr home folder. When you press a create button on the Themes tab it also reads the source `themes/atom-one-dark.json`. If a read fails the dialog still opens and says why.
- **Writes (three kinds only):** the first press of a button shows an explanation and a preview; only the second press runs it. The theme files (2 and 3) are created as new files only; if one already exists, nothing is created. Only the check file (1) is updated: during the check the tool updates the record it just made, and on a later check it continues only from a record this tool made. If a file with other content is there, it stops and does not overwrite it.
  1. Safety tab "쓰기 점검" (write check) → one file, `customizer-selftest.tmp`.
  2. Themes tab accent → `themes/sc-<color>.json` (six fixed colors, so at most six files).
  3. Themes tab copy → one file, `themes/customizer-atom-one-dark-copy.json`.
- **Order lock:** the buttons for 2 and 3 do not appear until the write check has passed. After a Herdr update the dialog asks for the check again. A shared lock keeps two writes from running at once.
- **It never deletes.** There is no delete feature, so files it made stay. The screen shows the file location and how to remove one yourself.
- Settings, keybindings and the current theme are not changed. To use a new theme, a person picks it in Herdr's settings (on 2026-12-07, applying one with the command closed the open tool dialog by itself).
- **Network:** none. The code has no `fetch`, `XMLHttpRequest`, `WebSocket` or address strings (`http://`, `https://`), and an automated test guards this.
- **Running programs:** none. It does not use `exec`, `hc` or `child_process`.
- **Files outside its own folder:** all reads and writes above happen inside the Herdr home folder (the place `appHome()` returns). That is outside the mod's own folder, so the person installing it must be told.

## Built from

- Mod folder `mods/sodam-herdr-customizer/`: one `mod.json` + 18 `.js` files = 19 files. No build step and no Node needed to run it.
- Screen parts come only from `gpui-kit` (`View`, `div`) and `gpui-base` (`v_flex`, `h_flex`, `InputState`, `Input`).
- Herdr functions: exactly these 11 (`main.js` imports 9 and `herdr-io.js` imports 3; `readTextFile` is in both).
  - `settings` — read the current setting values
  - `keys` — read the current keybindings
  - `themes` — read the theme list
  - `theme` — read the colors of the current theme
  - `appHome` — get the Herdr home folder location
  - `readTextFile` — read a text file inside that folder
  - `writeTextFile` — write a file (imported only in `herdr-io.js`)
  - `updates` — read the Herdr version
  - `props` — get this dialog's id
  - `closeOverlay` — close the dialog
  - `checking` — tell whether `herdr-app check` is running (imported only in `herdr-io.js`)
- Calculation lives in pure-function files (`view-model.js`, `accent-theme.js`, `safe-write.js` and others); `main.js` only draws.
- Node is needed only to run the automated tests in the development folder (`npm test`), not to run the mod. License: Apache-2.0.

## Watch out

- **Pre-release.** It was checked on one Windows PC with Herdr 0.1.18 and 0.1.20 only (closing on 0.1.20 only). The screen text is Korean only.
- **Not yet seen on a real screen:** choosing the new theme by hand in Herdr's settings to apply and revert it (the command was checked on 2026-12-07); creating the other 5 accent colors; closing with the same key in a tab where work is running; another PC; Mac and Linux.
- It is not known whether the `Esc` you press also reaches the terminal behind the dialog (for example an AI that is working). **In a tab where work is running, run the open command again instead of pressing `Esc`.**
- `Ctrl+Alt+Shift+Esc` is Herdr's emergency recovery key. Do not press it on this dialog.
- An installing agent must tell the person first: this mod uses no network and runs no program, but it reads files in the Herdr home folder and may create up to 8 files there (1 check + 6 accent + 1 copy; the check file is also updated).
- The tool cannot delete the theme files it makes. They are created only after the write check has passed and a button has been pressed twice.

## Done when

Only things that were actually run are listed.

- `herdr-app check` passes on the mod folder.
- Running `herdr-app do mod.open --name sodam-herdr-customizer` opens the dialog and all five tabs are visible (seen 2026-12-06).
- Running the same command again closes it, and `Esc` once in an empty tab also closes it (seen 2026-12-06). `overlays` in `herdr-app status` is empty.
- With a key bound to open it (on this PC, `Ctrl+Shift+U`), pressing the same key once more on the open dialog closes it (seen 2026-12-07, checked by the owner in an empty PowerShell tab, Herdr 0.1.20). It was not tested in a tab where work is running.
- After opening and closing, the contents of `keys.json`, `settings.json` and the existing files in `themes/` are unchanged (when no button was pressed).
- On the Themes tab, pressing pink, reading the preview, and then `만들기` (create) makes one new file, `themes/sc-pink.json` (seen 2026-12-07, Herdr 0.1.20). Applying it with `herdr-app do app.theme --name sc-pink` and going back with `--name graphite` (the original dark theme on this PC) returns the saved theme value to the original (seen the same day). The created file stays.
- `npm test` passes in the development folder with 0 failures.
