// herdr-io.js — 허더의 파일 읽기·쓰기·"검사 중인가" 함수를 한곳에서 감싼다.
// 모드 코드 중 writeTextFile 을 가져오는 파일은 이 파일 하나뿐이다(tests/mod-check.test.mjs 가 확인).
// 이 파일은 시작할 때(init)나 그리는 중에는 쓰이지 않는다. write-check.js 의 performWriteCheck 에 넘겨져, 사용자가 버튼을 누른 뒤에만 쓰인다.
import { readTextFile, writeTextFile, checking } from "herdr";

export const realIo = {
  read: (path) => readTextFile(path),
  write: (path, text, expected) => writeTextFile(path, text, expected),
};
export const herdrChecking = () => checking();
