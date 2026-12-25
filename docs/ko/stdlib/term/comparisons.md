---
sidebar_position: 6
title: 비교
description: "core.term이 Ratatui, Textual, Ink, Bubble Tea와 비교해 어떤 특징을 가지는지 설명합니다."
locale: "ko"
canonicalId: "stdlib/term/comparisons"
canonicalSha256: "496676282783c349"
slug: "/ko/docs/stdlib/term/comparisons"
---

# 다른 TUI 프레임워크와의 비교 {#comparison-with-other-tui-frameworks}

Verum의 TUI 스택은 이미 성숙한 선택지들이 자리 잡은 분야의 후발 주자입니다.
기존 프레임워크들에서 장점을 자유롭게 차용하면서도, 몇 가지 분명한 설계 관점에서 차이를 보입니다.

## 한눈에 보기 {#at-a-glance}

| 항목 | Verum `core.term` | Ratatui (Rust) | Textual (Python) | Ink (Node) | Bubble Tea (Go) |
|---|---|---|---|---|---|
| 아키텍처 | TEA — Elm | 즉시 모드(Immediate) | 반응형 / CSS | React + 훅 | TEA — Elm |
| 렌더링 | 이중 버퍼 + diff + 행 건너뛰기 + 동기화 출력 | 이중 버퍼 + diff | diff + 더티 영역 | VDOM diff | 이중 버퍼 + diff |
| 레이아웃 | Constraint + **Flex** + **Grid** | Constraint 전용 | CSS Grid / Flex | Yoga flex | Lip Gloss 수동 |
| 위젯 | 내장 20종 | ~20종 | ~40종 | Ink UI 기반 ~15종 | Bubbles 세트 (~15종) |
| 비동기 | `task(future)` 네이티브 지원 | `tokio` 직접 연결 필요 | `async def`, 네이티브 | async/await | `tea.Cmd` = `func() Msg` |
| 구독(Subscription) | 일급 `Subscription` | 수동 | CSS 감시자, 반응형 | `useEffect` | `tea.Sub` (`Cmd`로 대체됨) |
| 취소 | 구조화됨, 자동 | 수동 | 자동 | 수동 | 수동 |
| 유니코드 | 자소(Grapheme) 인식; ZWJ 이모지, 국기 | `unicode-width` 기반 | 완전 지원 | 완전 지원 | `runewidth` |
| 마우스 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 |
| 그래픽 | Kitty + Sixel + iTerm2 + 점자(Braille) 폴백 | 서드파티 기반 | 제한적 | 미지원 | 미지원 |
| 클립보드 | OSC 52 내장 | 서드파티 기반 | `pyperclip` 기반 | `clipboardy` | `clipboard-go` |
| 접근성 | OSC 133 영역 | 미지원 | 부분 지원 | 미지원 | 미지원 |
| 색상 프로필 | 자동 감지 + CIELAB 다운샘플링 | 자동 감지(단순) | CSS 변수 | 트루컬러(Truecolor) 전용 | 자동 감지 |
| 테스트 | 순수 `update`, 스냅샷 `Buffer` | 모의 터미널 | `pytest` 스냅샷 | `ink-testing-library` | 모델 테스트 |

## Verum의 강점 {#what-verum-does-better}

* **기본 내장 그래픽.** Kitty + Sixel + iTerm + 점자(Braille) 폴백을
  함수 호출 한 번(`create_graphics_renderer(caps, writer)`)으로 제공합니다.
* **구조화된 비동기.** `task(future)`는 `core.async`를 지원하는 동일한
  런타임에서 실행되며, 취소가 자동으로 연결됩니다.
* **지각 기반 색상 적응.** CIELAB 색차 계산으로 16색 셸에서도 올바른
  폴백 색상을 선택합니다. 단순 RGB 거리 계산(Ratatui, Bubble Tea)은
  이를 정확히 처리하지 못합니다.
* **완전한 Flex + Grid.** Ratatui는 `Constraint`만 제공하지만, Verum은
  CSS Flex Level 1과 `fr` 단위 및 `minmax()`를 지원하는 CSS Grid Level 1을 함께 제공합니다.
* **종단 간 강한 타입 지정.** Verum의 `Command<Msg>`는 타입 매개변수화되어 있지만,
  Bubble Tea의 `func() tea.Msg`는 `interface{}` 페이로드를 사용합니다.

## Textual이 더 뛰어난 점 {#what-textual-does-better-today}

* **선언적 CSS.** Textual의 TCSS는 터미널 전용 스타일링 언어입니다.
  Verum의 `Theme` + `Style` 빌더도 동일한 표현력을 갖추고 있으나, 정적 스킨을
  작성할 때는 더 명시적인 코드를 요구합니다 — [테마 가이드](./guides/styling-theming.md)를 참고하십시오.
* **40종 이상의 위젯.** Textual의 위젯 라이브러리는 업계에서 가장 큽니다.
  Verum은 프로덕션 수준의 위젯 20종을 기본 제공하며, 빠져 있는 위젯 대부분
  (`DataTable`, `Switch`, `TabbedContent`, `Markdown`, `DirectoryTree`)은
  기존 기본 요소들을 조합해 200줄 미만으로 구현할 수 있습니다.
* **웹 배포.** Textual 앱은 `textual serve`를 통해 브라우저에서 실행할 수 있습니다.
  WASM + xterm.js를 통한 Verum TUI의 브라우저 배포는 아직 구현되지 않았습니다.

## Ink/React 스타일이 더 뛰어난 점 {#what-ink-react-style-does-better}

* **컴포넌트 재사용.** React 훅을 사용하면 위젯별 상태를 컴포넌트 간에 쉽게
  공유할 수 있습니다. Verum의 연관 `State` 타입을 가진 `StatefulWidget`도
  동일한 기능을 제공하지만 보일러플레이트가 더 많습니다.

## 마이그레이션 노트 {#migration-notes}

* **Ratatui에서 이전하는 경우.** 렌더링 계층(`Buffer`, `Frame`, `Widget`)은
  `Cell`, `set_string`, `set_style`, `get_mut` 등 거의 1:1로 대응되므로
  위젯 포팅은 대부분 문법을 옮기는 작업 수준입니다. `app` 계층은 다르지만(TEA vs 즉시 모드),
  기존 Ratatui 앱에서 `tokio`와 상태 머신을 사용했다면 이미 TEA에 절반쯤 다가선 셈입니다.
* **Bubble Tea에서 이전하는 경우.** Elm 아키텍처가 그대로 대응됩니다.
  `tea.Cmd` ↔ `Command`, `tea.Sub` ↔ `Subscription`, `tea.Model.Update` ↔ `Model.update`,
  `tea.Model.View` ↔ `Model.view`로 매핑됩니다. 가장 큰 차이점은
  Verum 명령이 `interface{}`가 아니라 `Msg`로 타입 지정된다는 점입니다.
* **Textual에서 이전하는 경우.** 반응형 속성은 `update`의 명시적인 `Msg`
  전이로 바뀝니다. CSS 규칙은 렌더링 시점의 `Theme` + `Style`이 됩니다.
  타이머 감시자는 `Subscription.interval`로 대체됩니다.
