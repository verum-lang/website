---
sidebar_position: 4
title: 렌더링
description: "셀, 버퍼, diff, 동기화 출력 — 프레임이 터미널 바이트로 변환되는 과정입니다."
locale: "ko"
canonicalId: "stdlib/term/concepts/rendering"
canonicalSha256: "995e73b8c6d65679"
slug: "/ko/docs/stdlib/term/concepts/rendering"
status: partial
status_detail: "core.term.render 개념 가이드입니다. core-tests/term/render/viewport 및 헤드리스 Buffer 위젯 렌더링이 인터프리터에서 통과하며(partial), core-tests/term/render/{diff, graphics}는 여전히 unverified 상태입니다."
---

# 렌더링 {#rendering}

`Frame`은 `Buffer`에 대한 쓰기 전용 뷰입니다. `Buffer`는 `y * width + x`로
인덱싱되는 평탄한 `List<RenderCell>`입니다(`core.term.render`는 `RenderCell`을
`Cell`로도 다시 내보냅니다). 각 셀은 확장 자소 클러스터(UTF-8 텍스트)와
해당 `Style`을 저장합니다.

```verum
public type RenderCell is {
    grapheme: Text,    // UAX #29 확장 클러스터, 예: "a", "ñ", "漢"
    style:    Style,
    skip:     Bool,    // 넓은 클러스터의 두 번째 셀
};
```

## 빠른 시작 {#quick-start}

헤드리스 `Buffer`를 할당하고, 셀 좌표에 스타일이 적용된 텍스트를 쓴 뒤, 경계를 검증합니다:

```verum
mount core.term.render.{Buffer};
mount core.term.style.{Style};

fn main() {
    let mut buf = Buffer.new(20, 4);
    buf.set_string(2, 1, &"Verum TUI", Style.new());
    assert_eq(buf.width(), 20);
    assert_eq(buf.height(), 4);
    assert(buf.in_bounds(2, 1));
    print(f"term render ok: {buf.width()}x{buf.height()}");
}
```

## 이중 버퍼링 {#double-buffering}

`Terminal`은 두 개의 버퍼를 소유합니다:

```mermaid
flowchart LR
    V[model.view] -->|쓰기| Next[next: Buffer]
    Flush["flush_diff(prev, next)"]
    Next --> Flush --> T["터미널 바이트"]
    Flush --> Swap["swap(prev, next)"]
    Swap --> Prev[prev: Buffer]
```

* `model.view(frame)`이 `next` 버퍼를 채웁니다.
* `flush_diff`는 `prev`와 `next`를 셀 단위로 순회하며 실제 터미널을
  `prev → next` 상태로 전이시키는 데 필요한 최소한의 이스케이프 시퀀스를 출력합니다.
* 두 버퍼를 교체하여 이전 `next`가 새로운 `prev`가 됩니다.

직접 그리는 모델의 경우, `terminal.begin_frame()?`를 호출하여 그리기 버퍼를
지우고 터미널 크기 변경을 반영하십시오. `terminal.frame_mut()`를 뷰에 전달한 뒤
`terminal.present()?`를 호출하면 변경 사항을 기록하고 요청된 커서 위치를 적용합니다.
`terminal.draw(callback)`은 이 세 단계를 한 번에 수행합니다.

`terminal.init()?` 이후에는 `terminal.restore()`를 호출하여 커서를 복원하고,
대체 화면을 빠져나오며, 원래 입력 설정을 복구하십시오. 복원은 획득한 각 단계를
순서대로 시도하고 첫 번째 I/O 오류를 반환합니다. 오류가 발생하면 다시 시도할 수
있으며, 이미 성공한 복원을 반복 호출해도 터미널 출력은 발생하지 않습니다.

## diff 알고리즘 {#diff-algorithm}

`flush_diff`에는 세 가지 빠른 경로가 있습니다:

| 빠른 경로 | 발동 조건 | 출력 바이트 |
|---|---|---|
| **행 건너뛰기** | `prev`와 `next`에서 전체 행이 동일함 | 0 |
| **자연 전진** | 다음 셀이 `(cursor_x + 1, cursor_y)`임 | 0 (셀 자체만 출력) |
| **단일 CUF/CUB** | 같은 행 내에서의 수평 이동임 | `ESC [ n C` 또는 `ESC [ n D` |
| 폴백 | 그 외의 모든 이동 | 절대 좌표 `CUP (y;x)` |

스타일 전이는 병합됩니다. 동일한 스타일을 가진 연속 셀들은 하나의 SGR 시퀀스를
공유합니다. 예를 들어 굵게(bold)에서 비굵게로 전환하는 것처럼 속성이 *해제*될
때는 `CSI 0 m`을 출력해 초기화한 다음 대상 스타일을 다시 설정합니다. 대부분의
터미널에는 1바이트짜리 "굵게 해제" SGR이 없기 때문입니다.

## 동기화 출력 (Mode 2026) {#synchronized-output-mode-2026}

전체 프레임은 다음과 같이 감싸집니다:

```
ESC [ ? 2026 h   (동기화 갱신 시작)
 … 모든 diff …
ESC [ ? 2026 l   (종료)
```

이를 지원하는 터미널은 전체 시퀀스를 버퍼링한 뒤 원자적으로 커밋하거나 이전
프레임을 유지하므로 화면 찢어짐이 발생하지 않습니다. 지원하지 않는 터미널은
DECSET/DECRST 사설 모드 시퀀스(`?2026h` / `?2026l`)를 무시하고 해당 시퀀스가
없는 것처럼 렌더링합니다.

## 셀 너비 (유니코드) {#cell-widths-unicode}

`RenderCell.width()`(`Cell.width()`로도 접근 가능)는 UAX #11 + UTS #51을
근사하는 `grapheme_width()`로 계산됩니다:

* **0열** — 결합 분음 부호(Mn/Me, 다수 스크립트), ZWJ, 이형 선택자(variation selector), 양방향 서식 문자, 소프트 하이픈.
* **2열** — 동아시아 전각/넓은 문자(East Asian Wide / Fullwidth), CJK 통합 한자, 한글 음절, Extended_Pictographic.
* **이모지 표시 재정의** — 그림 문자(pictographic) 기본 문자 + `U+FE0F`(VS16)는 2열로 강제되며, 그림 문자 + `U+FE0E`(VS15)는 1열로 줄어듭니다.
* **국기** — 클러스터 내에 인접한 두 개의 지역 표시 기호(Regional Indicator Symbol)는 함께 2열로 렌더링됩니다.

넓은 클러스터는 인접한 두 셀을 차지하며, diff 렌더러가 반쪽 글리프를 잘못
출력하지 않도록 두 번째 셀에는 `skip` 표시가 붙습니다.

## 뷰포트 모드 {#viewport-modes}

```verum
// `core.term.render`에서 `Viewport`로 다시 내보냄 (`RenderViewport`의 별칭)
public type Viewport is
    | Fullscreen                       // 전체 터미널 점유
    | Inline { public height: Int }    // 마지막 `height`개 행 사용, 위쪽은 스크롤백 유지
    | Fixed { public area: Rect };     // 임베딩을 위한 명시적 사각형 영역
```

`core.term.render.viewport`는 전체 화면(fullscreen), 인라인(inline), 고정 영역
렌더링 지오메트리를 모델링하기 위해 `Viewport`(`RenderViewport`)를 정의합니다.
현재 `Terminal.new()`는 항상 `Fullscreen`으로 초기화하고 `Terminal.enter()`는
무조건 대체 화면에 진입하므로, 인라인 및 고정 영역 세션은 `RawTerminal`과
`Buffer` / `flush_diff` 위에서 직접 관리해야 합니다.

## 그래픽 프로토콜 {#graphics-protocols}

모듈: `core.term.render.graphics`

```verum
public type GraphicsRenderer is protocol {
    fn render_image(&mut self, @noescape data: &[Byte], format: ImageFormat, area: Rect) -> IoResult<()>;
    fn clear_images(&mut self, area: Rect) -> IoResult<()>;
};

public fn create_graphics_renderer(
    caps: &TermCapabilities,
    w: &mut (dyn EscapeWriter),
) -> Heap<dyn GraphicsRenderer>;
```

`create_graphics_renderer`는 다음 순서로 자동 선택합니다:

1. **Kitty 그래픽 프로토콜** (base64 APC, 우선 선택)
2. **Sixel**은 RGB24 픽셀을 받습니다. 다른 형식은 렌더러가 제어 시퀀스를 쓰기 전에 `IoErrorKind.Unsupported`를 반환합니다.
3. **iTerm2 인라인 이미지** (OSC 1337)
4. **점자(Braille) 폴백** (U+2800..U+28FF, 모든 터미널에서 동작)

## 성능 조절 요소 {#performance-knobs}

* **할당.** `Buffer.new(w, h)`는 크기 `w * h`의 `List<RenderCell>` 하나만 할당하며 크기 재조정은 드물게 일어납니다. 프레임마다 일회용 `Buffer`를 새로 만들지 말고 프레임의 버퍼를 제자리에서(in place) 수정하십시오.
* **스타일 패치 순서.** `buf.set_style(rect, style)`은 모든 셀을 순회하며 패치합니다. 두 번째 패스를 건너뛰려면 `Buffer.set_string`과 `RenderCell.set_char`에 대상 스타일을 직접 전달하는 편이 좋습니다.
* **행 건너뛰기 민감도.** 앱이 매 프레임 동일하게 전체를 다시 그리더라도, 행 단위 빠른 경로 덕분에 바이트가 전혀 출력되지 않으며 루프는 남은 프레임 예산 동안 `poll`에서 대기합니다.
