# Herdr Customizer (SoDam-Herdr-Customizer)

[한국어](README.md) | English · Web documents: [Korean HTML](README.html) | [English HTML](README.en.html)

Document date: 2026-12-08

> **Please read this first**
>
> - This tool is **still in development.** Its license is the **Apache License 2.0** (Copyright 2026 SoDam AI Studio). For cautions about third-party material, trademarks and AI-assisted parts, read [Legal, copyright, license and commercial use](#legal) first.
> - What works now is **viewing (settings, keybindings, themes), the write check, and creating new theme files.** Changing keybindings, changing tab shapes, and marketplace or plugin installation **do not exist yet.**
> - **This tool's screen closes with the `Esc` key.** It was confirmed by eye on Herdr 0.1.20 with one press in an empty tab (2026-12-06). It has not been confirmed whether an `Esc` pressed there can also reach the terminal behind it (for example, an AI that is working). **In a tab where work is running, do not press `Esc`;** [run the open command one more time](#run) to close the screen.
> - **Do not press `Ctrl+Alt+Shift+Esc`.** It is Herdr's emergency recovery key. It sets aside the screen layout you are viewing and your keybinding file (`keys.json`) and returns to the default screen.

<a id="toc"></a>
## Table of contents

1. [What this tool is](#what)
2. [Words used in this document](#words)
3. [What works and what does not](#status)
4. [What you need before you start](#need)
5. [How to download](#download)
6. [How to install](#install)
7. [Quick start](#quick)
8. [How to run it (open and close)](#run)
9. [How to use it](#use)
10. [How it works](#how)
11. [Commands](#commands)
12. [How to update and remove it](#update)
13. [Change summary](#changes)
14. [Where files and documents are](#files)
15. [Workflow (order of work)](#workflow)
16. [Architecture (structure)](#arch)
17. [Security and data flow](#security)
18. [Troubleshooting](#trouble)
19. [FAQ (frequently asked questions)](#faq)
20. [Legal, copyright, license and commercial use](#legal)

<a id="what"></a>
## 1. What this tool is

**Herdr** is a program that shows several terminals and AI coding tools (such as Claude Code or Codex) side by side in one window.

**Herdr Customizer** is a small screen that you open inside Herdr. In Herdr, an add-on like this is called a **mod**.

It was started with three goals.

1. Let you change keybindings, themes and tab shapes **without harming** the work you do in Herdr
2. Make it usable even when the PC or folder location is different
3. Make it installable through a marketplace and as a plugin

**Note:** these three are goals. Goal 2 has never been checked on another PC, and goal 3 has not been built. For goal 1, only the part that adds new theme files has been built.

The GitHub repository name is `SoDam-Herdr-Settings-Custom`, and the project and installation folder name is `sodam-herdr-customizer`.

The text on the tool's screen is **in Korean only.** This document shows each Korean label together with its meaning.

<a id="words"></a>
## 2. Words used in this document

If you are new to computers, read this table first.

| Word | Meaning |
|---|---|
| Program (app) | Software that runs on a computer |
| Terminal | A window where you control the computer by typing commands |
| PowerShell | The terminal program that comes with Windows |
| Command | Text you type into a terminal and run with `Enter` |
| Folder / path | A place that holds files / the address of that place |
| `%USERPROFILE%` | A standard way to write "my Windows user folder" |
| Herdr home folder | The folder where Herdr keeps its settings. Usually `%USERPROFILE%\.config\herdr-app` |
| Mod | A small program folder that adds a feature to Herdr |
| Theme | A set of screen colors. One file is one theme |
| Accent color | The color that makes the current selection stand out |
| JSON | A file format used to write settings |
| Git / commit / branch | A tool that keeps change history / a saved point / a separate line of work |
| Keybinding (shortcut) | Pressing several keys together to run a feature |

<a id="status"></a>
## 3. What works and what does not

"Checked in real Herdr" means a person checked it in the real Herdr (0.1.18 and 0.1.20) on the development PC. The one exception is the 2026-12-07 pink theme check, which an AI assistant did with the owner's permission by operating the real screen with the mouse and taking screenshots. Closing was checked on 0.1.20 only.

| Feature | Built | Checked in real Herdr |
|---|---|---|
| Open the tool screen (command) | Yes | Checked |
| View the Overview, Keys, Settings, Themes and Safety tabs | Yes | Checked by eye. Not every case was checked |
| Search keybindings | Yes | No separate record of checking it |
| Write check | Yes | Checked (passed) |
| Create a theme copy | Yes | Checked (file created, shown in the list) |
| Create an accent color theme (6 colors) | Yes | Checked on 2026-12-07 for **pink only** (Herdr 0.1.20; after the preview, `만들기` (create) made `themes/sc-pink.json`). The other 5 colors: **not checked** (automated tests and temporary environment only) |
| Apply the new theme and go back to the previous one | You do it in Herdr settings | Checked on 2026-12-07 **with the command** (`herdr-app do app.theme --name sc-pink`, then `--name graphite`). Choosing it **by hand in the Herdr settings screen: not checked** |
| Close by running the open command again | Described in the Herdr guide | Checked on 2026-12-06 (Herdr 0.1.20). Closing with the same key when you bind a key to open it: checked by the owner on 2026-12-07 (Herdr 0.1.20, empty PowerShell tab) |
| Close with `Esc` in an empty tab | Herdr closes dialogs | Checked on 2026-12-06 (Herdr 0.1.20). Whether the `Esc` also reaches the terminal behind: **not checked** |
| A close button on the screen | None | - |
| Change keybindings or settings | **None** | - |
| Change tab shapes | **None** | - |
| Export and import your settings | Only the checking code exists; **not on the screen** | - |
| Marketplace or plugin installation | **None** | - |

**Note:** the fixes merged on 2026-11-30 (save failure message, handling of special names, emergency recovery key check) were checked with automated tests and the Herdr check in a temporary environment. **They were not checked by eye on a real Herdr screen.**

**Checked on 2026-12-06:** after installing the new version on the development PC, the five tabs (개요·단축키·설정·테마·안전) were seen on Herdr 0.1.20 (no red re-check warning on the theme tab, and the write check pass record shows at the top right). It also closed with one press of `Esc`. **Not checked that day:** creating, applying and reverting accent themes; closing with the same key you connected for opening; another PC; Mac and Linux (part of this is covered by the 2026-12-07 check below).

**Checked on 2026-12-07:** development PC, Herdr 0.1.20. An AI assistant, with the owner's permission, operated the real screen with mouse clicks and took screenshots. On the Themes tab, after pressing pink and reading the preview, pressing `만들기` (create) made one new file, `themes/sc-pink.json` (441 bytes), and the theme list grew from 7 to 8. Compared with `atom-one-dark`, only two values differed: the accent color and the text color on the accent. Applying and reverting were done with the command (`herdr-app do app.theme --name sc-pink`, then `--name graphite`), not in the Herdr settings screen. After applying, the border of the work pane turned pink; after reverting, the saved theme value and the Herdr settings, keybindings and layout state files were the same as before the check. When the theme changed, the open tool dialog closed by itself. The same day the owner also checked closing with the same key, in an empty PowerShell tab. With `Ctrl+Shift+U` bound on this PC to open this tool, pressing it once opened the dialog, and pressing the same key once more closed it. The owner reported that nothing else happened while the dialog was left open. **Not yet checked by eye:** choosing it by hand in the Herdr settings screen; creating the other 5 colors; closing with the same key in a tab where work is running; another PC; Mac and Linux.

<a id="need"></a>
## 4. What you need before you start

### What a user needs

| Item | Required? | Description |
|---|---|---|
| Windows PC (x86_64) | Required | Development and checks were done on Windows 11 only |
| Herdr desktop app (`herdr-app`) | Required | The checked versions are **0.1.18** and **0.1.20** (closing was checked on 0.1.20 only) |
| Windows PowerShell | Required | Comes with Windows. The checked version is 5.1 |
| This project folder | Required | See [How to download](#download) |
| The file `themes/atom-one-dark.json` | Required to create themes | A theme that Herdr ships. Without it, themes cannot be created |
| Cost | For reference | This project can be downloaded and used free of charge (public repository), under the Apache License 2.0. The official Herdr site (`https://herdr.dev/`) says the app is free and open source (Apache 2.0) (checked on 2026-12-08). Terms can change, so check the official site |
| Computer specs | For reference | The official Herdr site says Windows x86_64 is supported (checked on 2026-12-08). **No memory or disk-space requirement was found on that site.** The mod files this tool adds to the Herdr settings folder are 19 files, about 126 KB in total. When Herdr installs the mod it also makes 2 description files (`gpui-kit.d.ts`, `jsconfig.json`), so the real folder is larger (seen on the development PC) |

### What only developers need

| Item | Description |
|---|---|
| Node.js | Needed only to run the automated tests. The checked version is 26.7.0; other versions were not checked |
| Git | Needed to get the repository with `git clone` or to look at the change history |

You do **not** need Node.js to **use** the tool. There are no extra libraries to download. It is not for phones or tablets. It was not tested on Mac or Linux, so support for them cannot be claimed.

<a id="download"></a>
## 5. How to download

### 5-1. Herdr desktop app

1. In a web browser, open Herdr's official download page `https://herdr.dev/download/`.
2. Follow the instructions for **Windows**. On 2026-11-30 the command shown on that page was:

```powershell
powershell -c "irm https://releases.herdr.dev/app/install.ps1 | iex"
```

**Know this before you run it.**

- This command **downloads an installation script from the internet and runs it immediately.** Make sure the address is `releases.herdr.dev`, and look at the latest official instructions again before running it. If you are unsure, open that address in a browser and read the script first.
- While writing this document, the command above was not run and the script was not reviewed. The version it installs may differ from 0.1.18.
- Herdr has a **desktop app** and a separate **terminal edition (Herdr TUI)** with different installation addresses. `https://herdr.dev/install.ps1` is for the terminal edition. This tool needs the **desktop app**.

3. After installation, open a **new PowerShell window** and check:

```powershell
herdr-app --version
```

If you see `herdr-app` followed by a version number, you are ready.

### 5-2. Herdr Customizer

The official repository address is `https://github.com/sodam-ai/SoDam-Herdr-Settings-Custom`. The release list is at `https://github.com/sodam-ai/SoDam-Herdr-Settings-Custom/releases`. All releases are **pre-releases.** The latest is **v0.1.1** (2026-12-08); the first was v0.1.0 (2026-11-30). Do not install a folder obtained from another address.

**The easiest way (ZIP)**

1. Open the address above in a browser.
2. Press the green `Code` button and choose `Download ZIP`.
3. Right-click the downloaded ZIP file and choose to extract it.
4. In the extracted folder, the place where `README.md` and the `herdr` folder appear together is the **project folder.**

**With Git**

```powershell
git clone https://github.com/sodam-ai/SoDam-Herdr-Settings-Custom.git
cd SoDam-Herdr-Settings-Custom
```

<a id="install"></a>
## 6. How to install

Installation means **copying one mod folder into the Herdr home folder.** It does not change your settings file (`settings.json`), your keybinding file (`keys.json`), or your current theme.

Check these before you start.

- Do it when you have no urgent work.
- If it is already installed, do not use these steps; see [How to update](#update).
- In File Explorer, open **the folder that contains this README**, then `Shift` + right-click an empty area to open a PowerShell window. (The menu name can differ between Windows versions. You can also open a window and move there with `cd "path of the project folder"`.)

### 6-1. Check it in a temporary folder first

Copy the whole block below, paste it into the PowerShell window and press `Enter`. It does not touch your real Herdr home folder. The temporary folder stays after the check.

```powershell
if ($env:HERDR_APP_HOME) { Write-Host 'STOP: HERDR_APP_HOME is already set' } else {
  $src = Join-Path (Get-Location) 'herdr\sodam-herdr-customizer\mods\sodam-herdr-customizer'
  $trial = Join-Path $env:TEMP ('customizer-check-' + [guid]::NewGuid().ToString('N'))
  $trialMod = Join-Path $trial 'mods\sodam-herdr-customizer'
  New-Item -ItemType Directory -Path $trialMod | Out-Null
  Copy-Item -Path (Join-Path $src '*.js'), (Join-Path $src 'mod.json') -Destination $trialMod
  Set-Content -Path (Join-Path $trial 'keys.json') -Value '{ "global": {} }' -Encoding ascii
  $env:HERDR_APP_HOME = $trial
  herdr-app check $trialMod
  Remove-Item Env:\HERDR_APP_HOME
}
```

- Continue only if the result shows **`check passed`** with no warning (warn) and no error.
- If you see `STOP`, this PC is set to use a separate Herdr home folder. Stop the installation.
- For any other result, stop and see [Troubleshooting](#trouble).

### 6-2. Copy it into your real Herdr

Run this in the **same PowerShell window**.

```powershell
$dest = Join-Path $env:USERPROFILE '.config\herdr-app\mods\sodam-herdr-customizer'
if (-not $src) { Write-Host 'STOP: run step 6-1 first in this window' }
elseif (Test-Path $dest) { Write-Host 'STOP: already installed' }
else {
  New-Item -ItemType Directory -Path $dest | Out-Null
  Copy-Item -Path (Join-Path $src '*.js'), (Join-Path $src 'mod.json') -Destination $dest
  Write-Host ('COPIED files: ' + (Get-ChildItem $dest -File).Count)
}
```

`COPIED files: 19` means the copy is complete.

**Important:** do not drag the whole folder over, and do not copy with `-Recurse`. Temporary record folders made by development tools could come along. This actually happened once during development. After installation, Herdr may add files such as `jsconfig.json` and `gpui-kit.d.ts` to the folder; this is normal.

<a id="quick"></a>
## 7. Quick start

After installing, just follow these steps. They are **view only**, so they create no files.

1. Start the Herdr app.
2. In Herdr, open an **empty new tab** with `Ctrl+Shift+T`. (If you changed this shortcut, open a new tab the way you usually do.) Keeping that empty tab in view while you open and close the tool lowers the chance of affecting a terminal that is working.
3. In a **PowerShell window opened outside Herdr**, type:

```powershell
herdr-app do mod.open --name sodam-herdr-customizer
```

4. When the "허더 커스터마이저" screen appears in Herdr, click the tabs at the top (개요 Overview, 단축키 Keys, 설정 Settings, 테마 Themes, 안전 Safety) and look around.
5. To close it, run **the same command as in step 3 once more.** Check with your eyes that the screen closed. In the empty tab you are looking at, one press of `Esc` also closes it. Do not press `Esc` in a tab where work is running.

<a id="run"></a>
## 8. How to run it (open and close)

| What you want | How |
|---|---|
| Open | `herdr-app do mod.open --name sodam-herdr-customizer` |
| Close | Run the same command one more time |

- The Herdr guide says that running `mod.open` again closes it. On 2026-12-06 this tool was opened and closed with the same command (checked through `overlays` in `herdr-app status`, Herdr 0.1.20). On 2026-12-07 the owner checked that, with `Ctrl+Shift+U` bound to open this tool on this PC, pressing the same key once more on the open dialog closes it (empty PowerShell tab, Herdr 0.1.20). **It was not tested in a tab where work is running, so in such a tab run the open command again to close it.**
- If it does not close, do not repeat the command many times. See [Troubleshooting](#trouble).
- Installing does not add any button to the Herdr screen. It also does not connect any shortcut to open the tool.
- Opening it by name from Herdr's command palette has not been confirmed.

<a id="use"></a>
## 9. How to use it

![The Overview tab of Herdr Customizer. At the top are the title, a 'does not change existing settings' label and five tabs (Overview, Keys, Settings, Themes, Safety); the body shows Herdr 0.1.20 and the number of keybindings and settings. The screen text is Korean](herdr/sodam-herdr-customizer/preview.png)

*Figure. The Overview tab of this tool (a screen captured directly on the development PC with Herdr 0.1.20). The numbers are from that PC and may differ on your screen. The text on the screen is Korean only.*

### 9-1. Top of the screen

- **기존 설정은 안 바꿈** (existing settings are not changed): shows that this tool does not change Herdr's existing settings, keybindings or themes.
- Status on the right: one of `쓰기 점검 전` (not checked yet), `쓰기 점검 통과 기록 있음` (a passing write check is on record) or `쓰기 점검 실패` (write check failed).

### 9-2. 개요 (Overview) tab

Shows the Herdr version, the number of keybindings, the number of settings displayed, and the number of items this tool has added.

### 9-3. 단축키 (Keys) tab

- Shows Herdr's current keybindings by section. **There is no feature to change them.**
- Type a key name or an action name in the box at the top to filter. Examples: `ctrl+shift+t`, `tab.new`
- The tags on the right mean the following.

| Tag | Meaning |
|---|---|
| 세션키퍼가 연결 / 오케스트레이션 관리가 연결 (linked by Session Keeper / Orchestration Manager) | A key made by another tool. Change it in that tool |
| 모드 열기 키(다른 도구 몫) (a key that opens a mod, owned by another tool) | A key that opens another mod |
| 이 도구가 넣음 (added by this tool) | A key in this tool's record. There is currently no feature that adds keys |
| 주의: 터미널 입력·실행 계열 (caution: types into or runs things in a terminal) | An action that types text into a terminal or needs your confirmation |

**Be careful when sharing your screen:** the text that a keybinding is set to type automatically (`send:`) is shown as it is. If you put something like a password there, it will be exposed in screen sharing or screenshots.

### 9-4. 설정 (Settings) tab

Shows the values Herdr reports for zoom, alert sounds, fonts, font size and weight, ligatures, line height, cell width, scroll speed, minimum text contrast, theme, appearance mode and color overrides. It is **view only.** Other settings are reported as a count; some path-type settings (program, work folder and sound file paths) are not included even in the count.

### 9-5. 안전 (Safety) tab and the write check

Before you can create a theme, you must pass the **write check.** It confirms that Herdr's file saving rules (create a new file only if none exists, replace a file only if its content still matches) work as the guide says.

1. On the `안전` tab, press `쓰기 점검 실행` (start write check). Only an explanation appears.
2. Read it, then press `점검 실행` (run check).
3. Each item shows `통과` (passed) or `실패` (failed).

The check creates **one file, `customizer-selftest.tmp`,** in the Herdr home folder, and it stays there. When the Herdr version changes, you must run the check again. If it does not pass, the tool works in read-only mode.

### 9-6. 테마 (Themes) tab: creating an accent color theme

Based on `themes/atom-one-dark.json`, it makes a new theme file that **adds only 2 colors: the accent color and the text color on top of the accent.** The original file is not changed, and neither is your current theme.

| Button | File created | Accent color |
|---|---|---|
| 파랑 (blue) | `themes/sc-blue.json` | `#61afef` |
| 보라 (purple) | `themes/sc-purple.json` | `#c678dd` |
| 초록 (green) | `themes/sc-green.json` | `#98c379` |
| 주황 (orange) | `themes/sc-orange.json` | `#e5a05c` |
| 분홍 (pink) | `themes/sc-pink.json` | `#f28fad` |
| 청록 (teal) | `themes/sc-teal.json` | `#56b6c2` |

**Blue may show no visible difference.** A check during development found that the original theme's accent is already the same blue; only the text color on the accent differed.

The order is as follows.

1. Pressing a color button shows a **preview only.** Nothing is saved yet.
2. Check the file name and the color contrast. If contrast against the original background is lower than 4.5:1, it is not created. This calculation looks at only one color, the original terminal background.
3. Press `만들기` (create) to save. Press `취소` (cancel) and nothing is created.

**Know this before creating: this tool cannot delete files.** A created file stays. If a different file with the same name already exists, it is not overwritten.

### 9-7. Applying the new theme and going back

You apply it **yourself in the Herdr settings screen.** Applying and reverting the same theme with the command `herdr-app do app.theme --name <name>` was checked on 2026-12-07, but the steps below for **choosing it by hand in the Herdr settings screen have not been checked in real Herdr yet.**

1. Before choosing, **write down the name of the theme currently selected.**
2. In the `Look` screen of Herdr settings, where the theme pictures are grouped, choose the new theme under the `Dark` heading. The name may appear with a space, such as `sc pink`.
3. The `Dark` **button** under `Appearance` **is something different.** Pressing it changes the light/dark mode setting (`settings.json`).
4. To go back, choose the theme you wrote down in the same list.
5. If you cannot read the screen, type the command below in PowerShell, then choose the theme you wrote down.

```powershell
herdr-app do app.theme --name graphite
```

`graphite` is a dark theme included in Herdr. This command **really changes the theme.** On 2026-12-07, after applying `sc-pink`, this command was used to go back to `graphite`, and the saved value returned to the original (Herdr 0.1.20; the original dark theme on this PC was `graphite`). When the theme changed, the open tool dialog closed by itself.

### 9-8. Creating a theme copy (experimental)

It copies `atom-one-dark` exactly, colors included, into `themes/customizer-atom-one-dark-copy.json`. It was built to check whether Herdr accepts a new theme file. You do not need to press it.

<a id="how"></a>
## 10. How it works

### When the screen opens

1. It receives the settings, keybindings and theme list that Herdr reports.
2. It **only reads** `customizer-owned.json` (if present), `keys.json` and `customizer-selftest.tmp` (if present).
3. It draws the screen. **Nothing is saved at this point.**

### When it saves

There are two kinds of saving buttons (write check, create new theme). Both run only after you **see an explanation or preview and press once more.** When creating a new theme, all of these are checked. The numbers only separate the items; they are not the exact order in which the code runs them.

1. Is it one of the 7 fixed file names (6 accent colors + 1 copy)?
2. Does the content match the theme format and the size limit (8KB)?
3. Is it the same content as the preview you confirmed?
4. Is the write check record a pass for this Herdr home folder and this Herdr version?
5. Is no other save in progress (only one at a time)?
6. Create the file only if no file with that name exists
7. Read it back after saving and check the content
8. Check that the name appears in Herdr's theme list

<a id="commands"></a>
## 11. Commands

### For users

| Command | What it does | Does anything change? |
|---|---|---|
| `herdr-app --version` | Shows the Herdr version | No |
| `herdr-app status` | Shows the state of the Herdr window and any errors | No |
| `herdr-app check "path of mod folder"` | Loads a mod once and reports problems. Use it with a temporary folder as in [6-1](#install) | The startup code of the checked mod runs |
| `herdr-app do mod.open --name sodam-herdr-customizer` | Opens the tool; running it again closes it | Screen only |
| `herdr-app do app.theme --name graphite` | Changes the dark theme to `graphite` (emergency use) | **Yes, the theme changes** |

### For developers

Run these in the project folder.

| Command | What it does | Caution |
|---|---|---|
| `npm test` | Automated tests (`tests/*.test.mjs`) | 257 passed on 2026-11-30 |
| `npm run test:compat` | Compatibility test with Session Keeper and Orchestration | Both project folders are needed. It **runs those projects' installation scripts against a temporary home folder.** If that code has changed, read it before running |

No lint, type check or build step is set up in this project.

### How to run the tests, step by step (developers)

1. Install Node.js (the checked version is 26.7.0).
2. Open PowerShell in the project folder.
3. Type `npm test`. It passed if `fail 0` appears at the end.
4. There are no extra packages, so `npm install` is not needed.

### Environment variables

**A user who installs and uses the tool has no environment variable to set.** There is also no API key or `.env` file.

| Name | Who uses it | Description |
|---|---|---|
| `HERDR_APP_HOME` | Herdr | Herdr's variable that changes the Herdr home folder. Used briefly in the [6-1](#install) check. If it is already set, the installation steps stop |
| `CUSTOMIZER_SIBLINGS` | Developer tests | The parent folder where `npm run test:compat` looks for the Session Keeper and Orchestration folders. If unset, the parent of the project folder is used |

### Build and deployment

- **There is no build.** The `.js` files and `mod.json` are used as they are.
- It is not published as an npm package (`private` is `true` in `package.json`).
- There is no server or website deployment. There is also no command line (CLI) deployment tool for this tool.
- The way to distribute it is to get the folder from the GitHub repository and [install](#install) it. There is no marketplace or plugin package yet.
- The latest release is **v0.1.1** (2026-12-08, pre-release); the first was v0.1.0 (2026-11-30). There is no separate installation file; use the source archives that GitHub creates automatically.

<a id="update"></a>
## 12. How to update and remove it

**There is no automatic update and no update notice.** This project also has no update program for beginners.

The update and removal steps below are the basic way of moving files. **There is no record of testing them from start to finish with this tool.**

### Removing (taking the mod out)

1. Close the tool screen.
2. In the File Explorer address bar, type `%USERPROFILE%\.config\herdr-app\mods`.
3. Move the `sodam-herdr-customizer` folder **somewhere outside the `mods` folder** (for example, a backup folder on the desktop). Do not just rename it inside `mods`; Herdr may treat it as a new mod.
4. Tidy up the moved folder only after you confirm there is no problem.

Files that the tool created **stay in the Herdr home folder** even after you take the mod out.

| File that may remain | May you delete it? |
|---|---|
| `customizer-selftest.tmp` | Only if the file contains the text `SoDam-Herdr-Customizer 쓰기 점검 기록` (write check record) |
| `themes\sc-*.json` with one of the 6 names in the table above | Only if you are sure this tool made it and you are not using that theme now |
| `themes\customizer-atom-one-dark-copy.json` | Same as above |

Do not delete `atom-one-dark.json`. Do not delete a file if you do not know what it is.

### Updating

1. Back up the old mod folder with removal steps 1 to 3 above.
2. In the new version's folder, follow [How to install](#install) from the beginning.
3. If there is a problem, move the new folder outside `mods` and put the backed-up old folder back in its original place.

When the Herdr app itself is updated, you must **run the write check again** on the `안전` tab.

<a id="changes"></a>
## 13. Change summary

The first release is **v0.1.0** (2026-11-30) and the latest is **v0.1.1** (2026-12-08); both are pre-releases. v0.1.1 updates the folder location, documents and tests; the mod code is identical to v0.1.0. The mod files contain no version number; versions are told apart by the release name. Below is a summary by date. Click a title to expand it.

<details>
<summary>2026-12-06 ~ 12-08 · v0.1.1 pre-release: folder layout change, screen checks, documents and checks</summary>

- Moved the mod folder to the Herdr gallery layout (`herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/`) (12-06). The old `herdr-mod` folder is no longer used.
- Added the Herdr gallery brief (`RECIPE.md`, `RECIPE.en.md`) and a screen picture (`preview.png`), and added an automated test that guards the folder layout.
- Added a test that guards closing with `Esc`. Decided not to change the screen focus code (12-06).
- On 12-06, on the development PC with Herdr 0.1.20, confirmed by eye that all five tabs show and that `Esc` closes the screen.
- On 12-07, confirmed creating the pink accent theme, applying and reverting it with a command, and closing with the same key that opens the tool (see [section 3](#status)).
- On 12-08, ran an in-house pre-release check (see [section 17](#security)). The mod code was not changed during this check.
- Added cost and computer-spec notes and a screen picture to the README, and compared `LICENSE` with the official text again, recording it in [20-1](#legal).
- Made the pre-release **v0.1.1** on 12-08. The 19 renamed mod files are identical to v0.1.0 (git comparison, 100% match); the folder location, guides, tests and README changed.

</details>

<details>
<summary>2026-11-30 · v0.1.0 pre-release: fixes merged, checks, license chosen</summary>

- Made the first release, **v0.1.0,** as a pre-release.
- Chose the **Apache License 2.0** (Copyright 2026 SoDam AI Studio) and added the `LICENSE` file.
- Fixed: the tool could say "the file is unchanged" even when saving a new file failed partway.
- Fixed: special names such as `constructor` and `__proto__` were handled wrongly in the settings check, the settings screen, keybinding tags and the change preview.
- Fixed: the settings import check could be passed by writing the emergency recovery key in a different order or with an alias.
- Added the user guide (Korean and English), third-party notices and copies of third-party licenses.
- Ran the full tests and an in-house security review, and added rules that exclude private key and certificate files.

</details>

<details>
<summary>2026-11-28 to 11-29 · Screen cleanup and installation</summary>

- Fixed the wide name column so that only the theme list uses it, and restored a missing guidance sentence.
- Put the screen improvements into the installation on the development PC and checked them by eye.
- Changed the color used for the apply test from blue to pink. Blue showed no visible difference from the original.
- Identified the risk of closing this tool with `Esc` and decided not to use `Esc` during tests.

</details>

<details>
<summary>2026-11-27 · Accent themes and save protection</summary>

- Added creation of accent color themes in 6 fixed colors.
- Added a lock so saves do not overlap, a re-check of the write check record, and a protection that does not save settings files when Herdr's response cannot be confirmed.
- Fixed the layout, text size and guidance text of the theme screen.

</details>

<details>
<summary>2026-11-20 to 11-26 · First stage</summary>

- Built the read-only screen, the limit on writable files, the write check, safe saving and the change preview.
- Added theme copy creation and checked it in real Herdr 0.1.18.
- Made the first Git saved point on 11-26.
- In this period, showing delete commands on the screen was removed; the decision was to show only the file location.

</details>

<a id="files"></a>
## 14. Where files and documents are

### Project folder

| Location | Content |
|---|---|
| `README.md`, `README.en.md` | User guide (Korean, English) |
| `README.html`, `README.en.html` | Web documents with the same content. Double-click to open in a browser |
| `herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/` | The 19 mod files to install (18 `.js` files + `mod.json`) |
| `herdr/sodam-herdr-customizer/RECIPE.md`, `RECIPE.en.md` | The brief for sharing the mod through Herdr (so it can be rebuilt from scratch) |
| `herdr/sodam-herdr-customizer/preview.png` | The preview picture for sharing |
| `tests/` | Automated test code and test data |
| `package.json` | Settings for development test commands |
| `LICENSE` | The license of this project (Apache License 2.0) |
| `THIRD-PARTY-NOTICES.md` | Record of third-party material and software used together (Korean and English) |
| `licenses/` | Copies of **third-party** license texts (Apache 2.0 of the Herdr repository, One Dark MIT) |
| `.gitignore` | Rules for files not to put in Git |

### Herdr home folder (`%USERPROFILE%\.config\herdr-app`)

| File | What this tool does |
|---|---|
| `mods\sodam-herdr-customizer\` | Installation location (copied by the user) |
| `settings.json` | Not read or written directly. Values on screen are reported by Herdr |
| `keys.json` | Read only |
| `themes\atom-one-dark.json` | Read only |
| `customizer-selftest.tmp` | Created or updated during the write check |
| `themes\sc-<color>.json` | Newly created after you choose a color and confirm |
| `themes\customizer-atom-one-dark-copy.json` | Newly created after you press the copy button and confirm |
| `customizer-owned.json` | Read if present. The current screen does not create it |

The "places this tool can write" list on the screen also names settings, keybinding, ownership list, profile and backup files. **That is the range allowed in the code; what the current screen actually writes is only the check file and new theme files.**

<a id="workflow"></a>
## 15. Workflow (order of work)

### User flow

```text
Install (temporary check → copy)
  → prepare an empty tab
  → open command
  → view: Overview / Keys / Settings / Themes
  → (only to create a theme) Safety tab: start write check → run check
  → Themes tab: choose color → preview → create
  → (only to apply) write down current theme name → choose in Herdr settings → check → restore
  → close command
```

### Development flow

```text
Write the test first (see it fail) → change code → npm test → herdr-app check in a temporary folder
  → local commit → install after approval → check the real screen
```

Development was done with help from AI tools. Some commits in the Git history carry a co-author line.

<a id="arch"></a>
## 16. Architecture (structure)

```text
User
  │ click
  ▼
main.js (screen) ── accent-view.js (draws color buttons and preview)
  │
  ├─ view: view-model.js ─ rules.js · owned.js · drift.js
  │
  ├─ write check: write-check.js ─ selftest.js ─┐
  │                                             │
  └─ create theme: accent-theme.js · theme-copy.js
                     └ preview.js ─ safe-write.js ┘
                                    │
           paths.js (limits writable places) · write-lock.js (one at a time)
                                    │
                          herdr-io.js (Herdr's read and write functions)
                                    ▼
                          Herdr home folder
```

| File | Role |
|---|---|
| `mod.json` | Mod name and window size (a dialog 960 wide) |
| `main.js` | Screen and buttons |
| `view-model.js` | Calculates what the screen shows |
| `accent-view.js` | Color buttons, preview, apply guidance |
| `accent-theme.js` | Calculates accent theme content and requests creation |
| `theme-copy.js` | The shared protected path for creating a new theme file |
| `preview.js` | Applies only content identical to the confirmed preview |
| `safe-write.js` | Compare, save, back up, check after saving |
| `write-check.js`, `selftest.js` | Write check and record checking |
| `write-lock.js` | Keeps saves from overlapping |
| `paths.js` | Limits which files can be written |
| `herdr-io.js` | Connects to Herdr's file functions |
| `rules.js` | Rules that judge risky actions and settings |
| `owned.js`, `drift.js` | List of items the tool added, and comparison of differences |
| `keys-patch.js` | Code that edits the keybinding file line by line. The screen has no editing feature |
| `profile.js` | Checks for exporting and importing settings. **Not connected to the screen** |
| `verdict.js` | Code that waits for Herdr's save error notice. **Not connected to the screen** |

The mod uses the `gpui-kit`, `gpui-base` and `herdr` modules that Herdr provides. These modules are not included in this project.

<a id="security"></a>
## 17. Security and data flow

### Where data goes

```text
Files in the Herdr home folder ──read──▶ mod (inside my PC) ──show──▶ my screen
                                          │
                                          └─(only after confirmation)─▶ new file in the Herdr home folder
Sending over the internet: none in the mod code
```

- **No network access, program execution or file deletion calls were found** in the mod code (based on code search).
- There is no login, account, password, token, database or server.
- This mod does not collect or send usage records. **How the Herdr app itself handles data** is outside this document. Check Herdr's privacy notice (`https://herdr.dev/privacy/`). It was not reviewed while writing this document.
- The official Herdr repository describes mods as **trusted code that is not sandboxed,** and says mods can run programs, read files and use the network. Install only mods whose source you trust.

### Protections built, and how far they were checked

| Protection | How it was checked |
|---|---|
| Write only to fixed files | Automated tests, random path test |
| Save only the confirmed preview | Automated tests |
| No theme creation before the write check passes | Automated tests, fake screen test |
| No overwriting existing files; one save at a time | Disk test in a temporary folder (imitating how Herdr saves) |
| Theme file format and size check | Automated tests, unusual input tests |

**In-house pre-release check on 2026-12-08:** all 270 automated tests (`npm test`) passed with 0 failures (run twice), and the 77 compatibility tests with sibling tools (`npm run test:compat`) also passed. A new search of the mod code found no network access, program execution or dynamic code execution calls (the remaining matches are only text-pattern functions and the Herdr screen's asynchronous task start, which do not run programs). A search of the repository files and change history found nothing shaped like a password, token or private key, and there are no `.env`, key or certificate files. The mod code was not changed during this check, and the real Herdr settings folder was the same before and after.

This was an **in-house review**, not an external security audit or certification.

### Known limits and risks

- The write check record is **a guard against mistakes, not authentication against forgery.** Any person or program that can write to the home folder can make a record.
- If the `themes` folder is a link (junction) that points somewhere else, **a new theme file is created outside the Herdr home folder.** This was reproduced in a temporary folder. Nothing was overwritten.
- There is no audit log (a record of who changed what and when).
- Error messages may show folder paths on your PC, including your user name. Check before sharing your screen.
- A folder installed before the code fixed on 2026-11-30 has the old code. See [How to update](#update).
- If the values Herdr reports are abnormally empty, part of the screen can stop. According to Herdr's type definitions this should not happen, and no real occurrence has been confirmed. On 2026-12-08, passing a list that contains a `null` item directly to the keybinding and theme calculations made them throw an error (reproduced; not fixed, kept as a pending improvement).

<a id="trouble"></a>
## 18. Troubleshooting

**General rule:** if the result is not what you expected, **stop.** Do not repeat the same button or command, and check the content before deleting any file.

### Installing and running

| Symptom | What to check |
|---|---|
| An error that the `herdr-app` command cannot be found | Try a new PowerShell window. Check that the Herdr **desktop app** is installed |
| `STOP: HERDR_APP_HOME is already set` | Your environment sets a separate home folder. Do not use these installation steps |
| `STOP: already installed` | It is already installed. See [How to update](#update) |
| `STOP: run step 6-1 first in this window` | Run 6-2 in the same window right after 6-1 |
| `check passed` does not appear | Do not copy; stop. Write down your Herdr version and the error text |
| The screen does not open | Check `errors` in `herdr-app status`. Check that the installed folder is named `sodam-herdr-customizer` |
| The screen does not close | Do not keep repeating the command. In an empty tab you can press `Esc` once (not in a tab where work is running). Check what is open in `overlays` in `herdr-app status`. Before quitting Herdr, check your work in progress |
| You pressed `Esc` by mistake | Check that work in the terminal behind was not stopped |
| You pressed `Ctrl+Alt+Shift+Esc` by mistake | Check whether files with `.reset-time` in their name appeared in the Herdr home folder. Your previous layout and `keys.json` were set aside under those names. Do not delete them |

### Messages shown on the screen

The screen shows these messages in Korean. Match the Korean text.

| Message (part) and meaning | What to do |
|---|---|
| 먼저 쓰기 점검을 통과해야 합니다 (pass the write check first) | Run the check on the `안전` tab |
| 업데이트돼서 쓰기 점검을 다시 해야 합니다 (updated, so run the write check again) | The Herdr version changed. Run the check again |
| 점검 파일이 이미 있지만 … 생성이 확인된 기록이 아니어서 (the check file exists but is not a confirmed record) | Open the file location shown and check the content. Delete it yourself and check again only if it says `SoDam-Herdr-Customizer 쓰기 점검 기록`. Otherwise do not delete it |
| 점검 기록이 통과 상태가 아닙니다 (the check record is not a pass) | Run the check again on the `안전` tab |
| 원본 테마 파일(…)을 읽지 못했습니다 (could not read the original theme file) | Check that `themes\atom-one-dark.json` exists |
| 이미 만들어져 있습니다 (already created) | A file with the same content exists. There is nothing new to do |
| 이미 있고 … 덮어쓰지 않습니다 (it exists and will not be overwritten) | A different file with the same name exists. Do not delete it before checking its content |
| 이름의 테마가 이미 목록에 있습니다 (a theme with this name is already listed) | Herdr already has a theme with that name |
| 만드는 중입니다 / 진행 중입니다 (creating / in progress) | Wait until it finishes. If it keeps appearing, check work in progress and then restart Herdr |
| 만들지 않았습니다: 쓰기가 거절되었습니다 (not created: write refused) | The save was refused, and reading the file again confirmed it is in its original state. Check the cause of the error |
| 결과를 확인할 수 없습니다 (the result cannot be confirmed) | Do not delete that file; check its content yourself |
| 파일은 만들어졌을 수 있지만 확인하지 못했습니다 (the file may have been created but could not be confirmed) | Do not retry; first check whether the file exists |
| 테마 목록에 … 나타나지 않았습니다 (did not appear in the theme list) | Open the `테마` tab again after a moment |
| 일부 정보를 읽지 못했습니다 (some information could not be read) | Check the cause shown. The screen shows only what was read |

When you ask for help, send the error text and your Herdr version **after hiding passwords, tokens, personal paths and any text stored in your keybindings.** This project has no public support channel.

<a id="faq"></a>
## 19. FAQ (frequently asked questions)

**Q. Does installing change my current Herdr settings?**

Installation copies one mod folder. It does not change settings, keybindings or your current theme.

**Q. Does just opening the screen create files?**

No. This tool only reads when it opens. However, the Herdr app may create its own files (`jsconfig.json`, `.d.ts`) in the mod folder.

**Q. Can I change keybindings?**

Not yet. It is view only.

**Q. Can I change the tab shape?**

Not yet.

**Q. Can I install it from a marketplace or as a plugin?**

Not yet. You must copy the folder as in [How to install](#install).

**Q. Can the tool delete a theme it created?**

No. You must delete it yourself in File Explorer. Check the conditions in [How to remove it](#update).

**Q. Do the colors change as soon as I create a theme?**

No. It only creates the file. You must choose it yourself in Herdr settings.

**Q. Can I use it on Mac or Linux?**

It has not been checked. Support cannot be claimed.

**Q. Can I use it on a phone?**

It is not made for phones.

**Q. Do I need the internet?**

The mod code makes no internet connection. You need it to download or update Herdr. There is no record of testing all functions offline.

**Q. Do I need an AI service fee or an API key?**

This tool does not call any AI service and does not ask for an API key. Fees for AI tools you use separately in Herdr follow each service's terms.

**Q. Can I use it together with Session Keeper and Orchestration?**

This tool does not change those tools' keybinding lines. On 2026-11-30 and 2026-12-08, 77 automated compatibility checks passed, but they need to be run again if either project changes afterwards.

**Q. May I use it for company work or in a service I sell?**

If you meet the conditions of the Apache License 2.0, the code and documents of this project **may be used commercially.** Third-party material, trademarks and AI-assisted parts are separate, and it is not guaranteed that they are free of problems. Be sure to read below.

<a id="legal"></a>
## 20. Legal, copyright, license and commercial use

> This section is **for reference only. It is not legal advice and its legal effect is not guaranteed.** You are responsible for your use. Before distributing, delivering or using it commercially, check with a professional such as a lawyer. If this document differs from the [LICENSE](LICENSE) text, **the LICENSE text prevails.** This is an English version of the Korean document.

### 20-0. Summary in plain words

**In one line:** the code and documents of this project are under the **Apache License 2.0.** If you meet its conditions, both individuals and companies may use, change, share and sell them. **Other people's material and trademarks are not included in this.**

| What you want to do | Under Apache 2.0 | Also follow or check |
|---|---|---|
| Install it and use it yourself | Allowed | Safety cautions in [How to install](#install) |
| Modify or translate it | Allowed | When you pass it on, mark the files you changed as changed |
| Copy it or fork it | Allowed | "What to do when you pass it on" below |
| Give it to others again (redistribute) | Allowed with conditions | "What to do when you pass it on" below |
| Sell it or rent it for a fee | Allowed with conditions | The conditions above, trademarks (20-4), third-party material (20-3) |
| Put it into a service or business and operate it | Allowed with conditions | Terms of the services used with it, no warranty (20-5) |
| Use it for company work | Allowed | Company rules, and who owns the work (employment or contractor agreement) |
| Deliver it to a customer | Allowed with conditions | Passing on the license notices, ownership, warranty and liability clauses in the contract |
| Use it in classes, lectures, teaching material, videos or blogs | Allowed | If you publish and share the code, the same conditions apply. Check that screens contain no personal information |

"Allowed" in the table is **about the code and documents of this project.** Third-party rights, AI-assisted parts, trademarks and separate contracts may limit it.

**What to do when you pass it on (summary of section 4 of LICENSE)**

- Give the recipient a copy of `LICENSE`.
- Put a prominent notice on files you changed, saying you changed them.
- Do not remove the copyright, patent, trademark and attribution notices of the original.
- If the original has a `NOTICE` file, its content must be passed on too. This project currently has no `NOTICE` file.
- If you give third-party material too, give [Third-Party Notices](THIRD-PARTY-NOTICES.md) and the copies in `licenses/` as well.

**What you must not do**

- Present this project as an official Herdr product, or as endorsed by Herdr
- Use the name, trade name or product names of `SoDam AI Studio` as a trademark without permission, or present your work as endorsed by it
- Remove copyright notices or license copies and then pass it on
- Claim that third-party material is also a work of `SoDam AI Studio`
- Share passwords, tokens, personal information or customer material in code, keybindings, documents or screenshots

**What you must check yourself**

| What to check | What to look for |
|---|---|
| Herdr | The `LICENSE`, `THIRD-PARTY-NOTICES` and privacy notice of the version you use. Herdr's license is separate from this project's license |
| AI tools and models used together in Herdr (for example Claude Code, Codex) | Pricing plan, usage limits, commercial use terms, and how your input is processed or used for training |
| Other external services, APIs and SDKs | This tool's code calls no external API. If one is added later, check its terms and fees |
| Fonts, icons, images, video and audio | This repository has no font, icon, video or audio files; the only image is one `preview.png` (a screenshot of the screen of this tool). If you add them or use them in promotion, check each license. For fonts and icons that Herdr provides, check Herdr's notices |
| Color material and trademarks | 20-3, 20-4 |
| Code and documents made with AI help | 20-2 |

### 20-1. License of this project

- Official name: **Apache License, Version 2.0** (checked on 2026-11-30, official address `https://www.apache.org/licenses/LICENSE-2.0`)
- Copyright notice: **Copyright 2026 SoDam AI Studio**
- Full text: [LICENSE](LICENSE)
- Applies to: the parts of the code and documents of this repository **in which copyright is recognized.** The **third-party material** in 20-3 below follows **its own terms.**
- The files in the `licenses/` folder are copies of **third-party** licenses.
- **Text comparison, 2026-12-08:** `LICENSE` was compared line by line with the official Apache text (`https://www.apache.org/licenses/LICENSE-2.0.txt`). The only difference is that the appendix line `Copyright [yyyy] [name of copyright owner]` is filled in as `Copyright 2026 SoDam AI Studio`; the terms are identical. `licenses/Apache-2.0.txt` differs from the official text only by one blank line at the very beginning (the copy lacks that line; the rest is identical).
- Apache 2.0 includes a patent license (section 3), which ends if you file a lawsuit claiming that this work infringes a patent. See the original text for the exact conditions.

### 20-2. AI assistance and copyright

The code, tests and documents of this project were written with help from AI tools. How far results made with AI help are protected by copyright **can differ by country and situation.** For parts that are not protected, the effect of license conditions may also differ.

**Before final use (distributing, selling, delivering or operating a service), you must check the following yourself.**

- Whether **copyright** is recognized in that part, and who holds it
- The **source** of code, text, colors and so on
- Whether **commercial use** is allowed (including the terms of the AI service used)
- Whether there is a chance of infringing another person's work because it is **similar** to it

It is **not guaranteed** that the parts made by AI are free of these problems. There is no record of checking them with a code similarity tool. The theme files this tool creates from its screen are made by fixed calculation without calling AI.

### 20-3. Third-party software and material

| Item | Included in this repository | License information confirmed |
|---|---|---|
| Herdr desktop app, herdr-core | No | Apache License 2.0 (Herdr official site, `LICENSE` in the installation folder). Other components inside Herdr follow `THIRD-PARTY-NOTICES` in the installation folder |
| `gpui-kit`, `gpui-base`, `herdr` modules | No (provided by Herdr at run time) | Herdr's `THIRD-PARTY-NOTICES` lists gpui-kit components and Apache license files |
| `tests/fixtures/atom-one-dark.json` | **Yes** | **Identical except for line endings** to `defaults/themes/atom-one-dark.json` in the public Herdr repository (`herdrdev/herdr-app`, Apache 2.0), checked on 2026-11-30 |
| Node.js | No (installed separately for development) | Follows the Node.js license |

**Caution about the `atom-one-dark` color material**

- The **One Dark** theme (`one-dark-syntax`) of the Atom editor, which the name is based on, is under the MIT License, with the copyright line `Copyright (c) 2016 GitHub Inc.` The original text is included below.
- **Whether the color values in this repository were derived from that original, and how, has not been confirmed.** Within what was checked in the Herdr repository, no separate attribution for this theme was found.
- Among the 6 accent colors, the values for blue, purple, green and teal also appear in this theme file. They are in the code too (`accent-theme.js`).
- Copies of the license texts are in [Apache 2.0](licenses/Apache-2.0.txt) and [One Dark MIT](licenses/MIT-one-dark-syntax.txt), and the record is in [Third-Party Notices](THIRD-PARTY-NOTICES.md).
- The copies and notices have been added, but **it has not been judged that all distribution conditions are met.** No guarantee is given about the rights in this material.
- The `sc-*.json` and copy themes this tool creates on your PC are based on the `atom-one-dark.json` on your PC. The same caution applies if you give those files to others.

<details>
<summary>Original One Dark (one-dark-syntax) MIT License text</summary>

```text
Copyright (c) 2016 GitHub Inc.

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
"Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

</details>

### 20-4. Trademarks and affiliation

Names such as Herdr, Atom, GitHub, Windows, PowerShell, Node.js, Claude and Codex belong to their respective rights holders. They are used in this document only for explanation. This project is **not an official product** of Herdr or of those companies, and claims no affiliation, sponsorship or endorsement. Section 6 of the Apache License 2.0 **grants no right to use trademarks.** Within what was checked (the official Herdr site and part of the app repository), no separate Herdr trademark guideline was found. That does not prove none exists. The names of the repository and project contain `Herdr`. Whether this name may be used as a product name or in promotion has not been confirmed.

### 20-5. No warranty and limitation of liability

Under sections 7 and 8 of LICENSE, this work is provided **AS IS,** without warranty, and liability is limited. The following is a plain-language explanation, and the original text prevails. There is no warranty of fitness for a particular purpose, freedom from errors, preservation of data or continued operation. This does not apply to liability that cannot be limited or excluded under applicable law. Back up important settings files yourself before use.

### 20-6. Professional review status and remaining checks

| Item | Status (2026-11-30) |
|---|---|
| Source and distribution conditions of the `atom-one-dark` color material | **No professional review** |
| Using `Herdr` in the name | **No confirmation from the rights holder and no professional review** |
| Copyright, source and similarity of AI-assisted parts | **No professional review and no similarity check** |

**Must Have: before selling, delivering or operating a service**

- [ ] Check the three items in the table above
- [ ] Check that the package you pass on includes `LICENSE`, the third-party notices and the copies in `licenses/`
- [ ] If there is a contract, set ownership, warranty and liability scope in writing

**Should Have**

- [ ] Check choosing, applying and restoring a theme by hand in the Herdr settings screen (checked with the command on 2026-12-07)
- [ ] Marketplace and plugin packaging, with install, remove and reinstall tests

**Could Have**

- [ ] Add copyright and license headers to source files
- [ ] Publish a contact point for questions and infringement reports

### 20-7. Public GitHub repository and forks

Under section D.5 of the GitHub Terms of Service (effective 2026-04-27), if a repository is **public,** other GitHub users get the right to **view, display, perform and reproduce by forking** its content through the features of the GitHub service. Apache 2.0 permits wider use, with conditions.

- Section D.3 says these licenses end when you remove your content, **unless other users have already forked it.**
- The text of the Apache License 2.0 makes its copyright license **irrevocable.** Assume that the rights of people who already received it do not disappear if the repository is deleted later.
- The terms can change, so check the latest [GitHub Terms of Service](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service).

[Back to table of contents](#toc)
