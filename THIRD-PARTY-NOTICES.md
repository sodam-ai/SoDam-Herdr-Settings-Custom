# 제3자 자료 고지 / Third-Party Notices

문서 기준일 / Document date: 2026-11-30

**이 파일은 프로젝트의 라이선스가 아닙니다.** 이 프로젝트의 라이선스는 [LICENSE](LICENSE)(Apache License 2.0, Copyright 2026 SoDam AI Studio)입니다. 아래는 저장소에 들어 있는 제3자 자료와, 함께 쓰는 제3자 소프트웨어의 기록입니다. 제3자 자료는 각자의 조건을 따릅니다. 이 기록과 라이선스 사본을 넣었다는 사실만으로 배포 조건을 모두 충족했다고 판단하지 않습니다. **법무/전문가 검토가 필요합니다.**

**This file is not the license of this project.** The license of this project is [LICENSE](LICENSE) (Apache License 2.0, Copyright 2026 SoDam AI Studio). Below is a record of third-party material in the repository and of third-party software used with it. Third-party material follows its own terms. Including this record and the license copies does not by itself mean that every distribution condition is met. **Legal or professional review is required.**

## 1. 저장소에 들어 있는 제3자 자료 / Third-party material included in the repository

### `tests/fixtures/atom-one-dark.json`

| 항목 / Item | 확인한 내용 / What was confirmed |
|---|---|
| 같은 파일 / Same file | [herdrdev/herdr-app](https://github.com/herdrdev/herdr-app) `defaults/themes/atom-one-dark.json` 과 줄바꿈 방식(CRLF/LF)만 빼고 같음 / Identical to it except for line endings (CRLF/LF). 2026-11-30 확인 / checked |
| 그 저장소의 라이선스 / License of that repository | Apache License 2.0. 사본 / Copy: [licenses/Apache-2.0.txt](licenses/Apache-2.0.txt) |
| 그 저장소의 저작권자 이름 / Copyright holder named there | 라이선스 파일에 이름이 적혀 있지 않음(부록은 빈 양식) / The license file names none (the appendix is a blank template) |
| `NOTICE` 파일 / `NOTICE` file | 저장소 최상위의 `NOTICE`, `NOTICE.md`, `NOTICE.txt` 는 없었음 / None of these three was found at the repository root |
| 이 테마의 별도 출처 표시 / Separate attribution for this theme | 확인한 범위에서 찾지 못함 / Not found within what was checked |
| 사용 목적 / Why it is here | 자동 시험의 입력 자료. 설치하는 모드 폴더에는 없음 / Test input only; not in the installed mod folder |

### One Dark (`one-dark-syntax`)

- 파일 이름의 바탕이 된 Atom 편집기 테마입니다. MIT License, `Copyright (c) 2016 GitHub Inc.` 원문: [licenses/MIT-one-dark-syntax.txt](licenses/MIT-one-dark-syntax.txt) (출처 / Source: [atom/atom](https://raw.githubusercontent.com/atom/atom/master/packages/one-dark-syntax/LICENSE.md))
- The Atom editor theme the file name is based on. MIT License, `Copyright (c) 2016 GitHub Inc.`
- **미확인 / Unconfirmed:** 위 색 값이 One Dark 원본에서 파생됐는지, 어떤 과정이었는지 / Whether and how the color values above were derived from One Dark.

### 색 값이 코드에도 있는 곳 / Color values that also appear in code

`herdr/sodam-herdr-customizer/mods/sodam-herdr-customizer/accent-theme.js` 의 강조색 6개 중 파랑·보라·초록·청록 4개는 위 테마 파일에 있는 색 값과 같고, 주황·분홍 2개는 그 파일에 없습니다. 색 값 몇 개가 보호 대상인지는 판단하지 않았습니다(법무/전문가 검토 필요).

Of the 6 accent colors in `accent-theme.js`, 4 (blue, purple, green, teal) equal color values in the theme file above; 2 (orange, pink) are not in it. Whether a few color values are protected has not been judged (legal review required).

## 2. 저장소에 넣지 않고 함께 쓰는 소프트웨어 / Software used with this project but not included

| 대상 / Item | 라이선스 정보 / License information |
|---|---|
| Herdr 데스크톱 앱, herdr-core / Herdr desktop app, herdr-core | Apache License 2.0. 설치 폴더의 `LICENSE`, `THIRD-PARTY-NOTICES` / see those files in the installation folder |
| `gpui-kit`, `gpui-base`, `herdr` 모듈 / modules | 허더가 실행할 때 제공. 허더의 제3자 고지를 따름 / Provided by Herdr at run time; see Herdr's notices |
| Node.js | 개발용 시험에만 사용. 별도 설치 / Development tests only; installed separately |

npm 패키지 의존성은 없습니다(`package.json` 에 의존성 항목 0개, 잠금 파일 없음). / There are no npm package dependencies (no dependency fields in `package.json`, no lock file).

이미지, 아이콘 파일, 글꼴 파일, 영상, 음원은 저장소와 확인한 커밋 이력에서 찾지 못했습니다. / No image, icon, font, video or audio files were found in the repository or its commit history.

## 3. 상표 / Trademarks

Herdr, Atom, GitHub 등의 이름은 각 권리자의 것입니다. Apache License 2.0 6항은 상표 사용 권한을 부여하지 않습니다. 허더의 별도 상표 사용 지침은 확인한 범위에서 찾지 못했습니다. / Names such as Herdr, Atom and GitHub belong to their owners. Section 6 of the Apache License 2.0 grants no trademark rights. No separate Herdr trademark guideline was found within what was checked.
