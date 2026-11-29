// accent-view.js — 강조색 고르기와 미리보기 "그리기"만 한다(파일을 읽거나 쓰지 않음). 누르면 main.js 가 넘긴 함수만 부른다.
import { div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { ACCENTS } from "./accent-theme.js";

// 색 버튼 6개: 색 네모 + 이름
export function accentChooser(t, onPick) {
  return h_flex().gap(8).flex_wrap().children(ACCENTS.map((a) => h_flex().id(`sc-accent-${a.id}`).flex_none().h(30).px(12).gap(8).items_center().rounded(7)
    .text_size(14).text_color(t.foreground).bg(t.raised).border_1().border_color(t.border)
    .hover((st) => st.bg(t.hover))
    .on_click((_e, cx) => onPick(a.id, cx))
    .child(div().flex_none().w(14).h(14).rounded(4).bg(a.color))
    .child(a.label)));
}

// 만들 테마의 모양 예시(원본 테마의 배경·글자색 + 고른 강조색). 실제 허더 화면과 똑같지는 않다.
export function accentSample(sum) {
  return v_flex().gap(8).p(12).rounded(8).bg(sum.background).border_1().border_color(sum.accent)
    .child(div().text_size(14).text_color(sum.foreground).child("바탕 위의 보통 글자 (원본 테마 색 그대로)"))
    .child(h_flex().gap(10).items_center()
      .child(h_flex().flex_none().h(28).px(14).items_center().rounded(7).text_size(14).bg(sum.accent).text_color(sum.accentForeground).child("강조색 위의 글자"))
      .child(div().text_size(14).text_color(sum.accent).child("강조색 글자와 테두리")));
}

// 허더 설정 화면에 보이는 이름(붙임표가 띄어쓰기로 보임, 11-27 사용자 화면에서 확인)
export const shownName = (name) => String(name).replace(/-/g, " ");

// 만든 뒤(또는 이미 있을 때) 적용·되돌리기 안내. "원래 테마"의 이름은 표시하지 않는다: 화면을 그릴 때의 설정 값은 이미 바뀐 뒤일 수 있다.
export function applyGuide(sum) {
  return [
    `적용하려면 허더 설정(Look)의 어두운 테마(Dark) 목록에서 ${sum.name} 을 직접 고르세요(화면에는 '${shownName(sum.name)}' 처럼 보일 수 있습니다). 이 도구는 테마를 바꾸지 않습니다.`,
    "① 고르기 전에 지금 체크된 테마 이름을 적어 두세요. 되돌릴 때 같은 목록에서 그 이름을 고릅니다. 선택은 지금 레이아웃에 저장되고, 화면이 어두운 모드일 때 보입니다.",
    "② 화면이 안 읽히면 PowerShell 에 herdr-app do app.theme --name graphite 를 입력한 뒤, 적어 둔 테마를 다시 고르세요. graphite 는 허더 기본 어두운 테마이고, 이 명령을 이 도구에서 실행해 본 것은 아닙니다.",
  ];
}
