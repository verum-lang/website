---
id: "page:/ko/studio"
slug: "/ko/studio"
title: "Verum Studio"
description: "로컬 및 원격 노드의 Verum 편집, 실시간 LSP 진단, 대화형 VBC 디버깅, Proof Infoview, CBGR(권한 기반 세대 참조) 승격, 체크포인트 및 검토 기반 에이전트 협업을 위한 브라우저 기반 그래픽 워크스페이스입니다."
locale: "ko"
canonicalId: "page:/studio"
canonicalSha256: "283c9e3d59756c0a"
---

# Verum Studio {#verum-studio}

**Verum Studio**는 로컬 워크스테이션과 원격 개발 또는 빌드 노드를 모두 위해 Verum 플랫폼(`verum_workbench`)에 직접 내장된 브라우저 기반 그래픽 워크스페이스입니다. 멀티 탭 소스 편집, 실시간 언어 서버 진단, 프로젝트 전체 검색 및 린팅, 체크포인트, 대화형 VBC(Verum 바이트코드) Tier 0 디버깅, 네이티브 테스트 실행, Proof Infoview 및 CBGR(권한 기반 세대 참조) 승격, 소스 바인딩된 증명 리플레이, ATS-V 아키텍처 검사, 그리고 검토 기반 에이전트 세션을 하나의 일관된 인터페이스로 통합하며, 완전한 **Dark** 및 **Light** 테마를 지원하고 외부 CDN 의존성이 전혀 없습니다.

<StudioGallery hydrate="load" locale="ko" />

## Studio가 존재하는 이유 {#why-studio-exists}

Verum은 시스템 프로그래밍, 점진적 검증, 아키텍처 타입, 로컬 에이전트 워크플로를 아우릅니다. 컴파일러 오류 확인, 스크립트 실행, `verum-source-replay`를 통한 정리 인증서(theorem certificate) 리플레이, 에이전트가 제안한 diff 검토는 모두 정확한 소스 리비전에 의존합니다.

Studio는 편집기 버퍼, 컴파일러 분석, 실행 영수증(execution receipt), 증명 근거를 동일한 SHA-256 소스 다이제스트 및 프로젝트 리비전에 바인딩하여 유지합니다. 한 줄을 편집하면 오래된 검사 결과가 현재 근거인 것처럼 가장하지 않도록 기존 계획을 무효화하고 이전 영수증을 명시적으로 표시합니다.

## 핵심 기능 {#core-capabilities}

| 워크스페이스 영역 | 검사 및 실행 대상 | 참고 |
| --- | --- | --- |
| **탐색기, 검색 및 Git** | 파일 CRUD, 경로 필터(`Cmd/Ctrl+P`), 도킹 가능한 워크스페이스 검색(`Cmd/Ctrl+Shift+F`, 정규식/전체 단어/대소문자/경로 필터), Git 배지(`M`, `A`, `D`, `R`, `??`), diff 검토, 스테이징, 스테이징 해제 및 커밋을 지원하는 지연 로딩 디렉터리 트리 | [프로젝트 탐색](/ko/docs/tooling/studio#navigate-a-project-and-review-changes) |
| **공유 LSP 편집기** | 우선순위 기반 fast/slow 큐, 시맨틱 하이라이팅(`&checked`/`&unsafe`/`deprecated`/`async`), 코드 폴딩, 인레이 힌트, 시그니처 도움말, 호출/타입 계층 구조, 심볼, 참조, 빠른 수정(`Cmd/Ctrl+.`), 원자적 다중 파일 이름 변경(`F2`)을 제공하는 `verum lsp` 기반 멀티 탭 편집기 | [언어 분석](/ko/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **체크포인트 및 실시간 푸시** | diff 미리보기, 멀티 탭 복원, 적용 전 자동 스냅샷을 지원하는 워크스페이스 체크포인트(`.verum-studio/checkpoints/`) 및 인증된 SSE(`GET /events`) 실시간 업데이트 | [체크포인트 및 워크스페이스 검색](/ko/docs/tooling/studio#checkpoints-and-workspace-search) |
| **프로젝트 린트 및 네이티브 테스트** | 구문 검색, 심각도 필터, 단일 실행 취소 가능한 편집 미리보기를 지원하는 워크스페이스 전체 린터 및 통합 네이티브 테스트 러너 | [프로젝트 린트 검토](/ko/docs/tooling/studio#review-project-lint) |
| **Proof Infoview 및 CBGR 히트맵** | 솔버 비의존적 전술 제안, 인라인 전술 REPL, 공리/의존성 경고를 제공하는 대화형 Proof Infoview(`Alt+Shift+P`)와 원클릭 안전 승격(`&T → &checked T`, `Alt+Shift+C`)을 지원하는 CBGR(권한 기반 세대 참조) 참조 히트맵(`Alt+Shift+E`) | [Proof Infoview 및 CBGR 히트맵](/ko/docs/tooling/studio#proof-infoview-and-cbgr-heatmap) |
| **대화형 VBC 디버거** | 거터 중단점(`F9`), 단계별 실행(`F5`/`F10`/`F11`/`Shift+F11`), 실시간 호출 스택, CBGR 참조 배지가 표시되는 변수 및 레지스터, 표현식 평가기, 캡처된 콘솔 및 CBGR 텔레메트리를 갖춘 Tier 0 디버거 | [대화형 VBC 디버거](/ko/docs/tooling/studio#interactive-vbc-debugger) |
| **소스 바인딩 증명 리플레이** | 논리 정리(`verum-source-pi-id/1`)와 유한 함수 계약에 대해 `verum-source-replay`를 실행하고, 검증 의무 범위 및 검사기 번들을 표시 | [증명 근거 검사](/ko/docs/tooling/studio#inspect-proof-evidence) |
| **구조 및 ATS-V** | `using` 컨텍스트, `requires`/`ensures` 절, `@arch_module` 커널 해석 및 기본값, 동기 검증 게이트, 기계 판독 가능 문서 근거 패킷을 포함한 AST 선언 트리 | [프로젝트 구조](/ko/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **실행 및 런타임 진단** | 구성 가능한 실행 시간 예산, 권한 모드, `verum.runtime-report/2` 메서드 디스패치/CBGR/태스크 스냅샷, 영구 저장되는 `.verum-studio/runs/` 영수증과 함께 CLI를 통해 스크립트와 모듈 실행 | [런타임 진단](/ko/docs/tooling/studio#inspect-runtime-diagnostics) |
| **검토 기반 에이전트 협업기** | 분리된 Author/Reviewer 역할, 동기 제안 검증, 디스패치 전 명시적 계획 검사, 메일박스 핸드오프, 검증된 작업 순서 추적을 통해 Codex 또는 Antigravity(`agy acp`) 제공자와 연동 | [에이전트와 협업하기](/ko/docs/tooling/studio#work-with-an-agent) |
| **로컬 및 원격 노드 호스팅** | SSH 터널링을 지원하는 안전한 `127.0.0.1` 루프백 기본값, 직접 LAN/Tailscale/WireGuard 바인딩(`--host`, `--port`), HTTPS 리버스 프록시 오리진 고정(`--public-origin`), 필수 상수 시간(constant-time) Bearer 토큰 인증(`--token`) | [로컬 및 원격 노드 호스팅](/ko/docs/tooling/studio#local-and-remote-node-hosting) |
| **키보드 중심 조작 및 이중 테마** | 명령 팔레트(`Cmd/Ctrl+Shift+P`), 재매핑 가능한 단축키 레지스트리(`F1`), 글꼴 크기 및 합자(ligature) 제어, System / Light / Dark 테마, 초안을 버리지 않는 실시간 영어/러시아어 인터페이스 전환 | [키보드 명령](/ko/docs/tooling/studio#keyboard-commands) |

## 빠른 시작 {#quick-start}

Verum 저장소에서 독립 실행형 Studio 호스트와 네이티브 소스 증명 워커를 빌드합니다:

```bash
cargo build --release -p verum_workbench -p verum_source_proof
mkdir -p experiments
target/release/verum-studio \
  --workspace ./experiments \
  --verum /path/to/verum \
  --proof ./target/release/verum-source-replay
```

출력된 URL을 브라우저에서 엽니다. 기본적으로 Studio는 `127.0.0.1`에 바인딩되며, 모든 `/api` 및 `/events` 요청마다 검증되는 새로운 256비트 CSPRNG 세션 자격 증명을 사용합니다. Studio가 포함된 CLI 빌드에서는 `verum studio [WORKSPACE]`(별칭 `verum playground`)도 제공합니다.

`verum studio`와 독립 실행형 `verum-studio` 모두 `--host`(`VERUM_STUDIO_HOST`), `--port`, `--public-origin`(`VERUM_STUDIO_PUBLIC_ORIGIN`), `--token`(`VERUM_STUDIO_TOKEN`, 최소 24자)을 통해 원격 개발, 빌드 또는 GPU 노드 호스팅을 지원합니다:

```bash
# Behind an HTTPS reverse proxy on a remote node
verum studio ./project \
  --host 127.0.0.1 \
  --port 7788 \
  --public-origin https://studio.node1.example.com
```

SSH 포트 포워딩, WireGuard/Tailscale 직접 바인딩 및 리버스 프록시 설정은 [로컬 및 원격 노드 호스팅](/ko/docs/tooling/studio#local-and-remote-node-hosting)을 참조하십시오.

:::note{title="보안 및 실행 경계"}
Verum Studio는 기본적으로 엄격한 DNS 리바인딩 보호와 함께 `127.0.0.1`에 바인딩되며, 모든 `/api` 및 `/events` 요청에 대해 상수 시간(constant-time) Bearer 토큰 인증을 요구하여 교차 출처 CSRF를 거부합니다. 원격 노드에서 호스팅할 때는 HTTPS 리버스 프록시, WireGuard, Tailscale 또는 SSH 터널을 통해 TLS를 종단하십시오. 제출된 Verum 프로그램은 호스트 OS 계정의 권한으로 실행되며, 실행 시간 및 스트림 예산은 운영 체제 샌드박스가 아닌 리소스 제한입니다. 신뢰하는 코드만 열고 실행하십시오.
:::

## Light 및 Dark 테마 일관성 {#light-and-dark-theme-parity}

Verum Studio의 모든 패널(탐색기, CodeMirror 편집기, 진단, 증명 근거, 구조, Diff 검토, 명령 팔레트, 설정)은 **System**, **Light**, **Dark** 모드를 지원하는 단일 시맨틱 CSS 토큰 테이블을 기반으로 설계되었습니다. 위 라이브 캡처 갤러리의 **Compare both** 버튼을 사용하여 Light 및 Dark 테마의 일관성을 나란히 비교하거나, 임의의 캡처를 클릭하여 전체 화면으로 살펴보십시오.

## 더 읽어보기 {#continue-reading}

- [Verum Studio 전체 레퍼런스 매뉴얼](/ko/docs/tooling/studio) — 단축키, 증명 리플레이 계약, 런타임 진단, 에이전트 역할 및 표준 라이브러리 빌드 비교
- [네이티브 증명 리플레이(`verum-native/1`)](/ko/docs/tooling/native-proof-replay) — 증명 워커가 사용하는 정확한 이중 치환(dual substitution) + NbE 커널 규칙
- [Language Server Protocol(`verum lsp`)](/ko/docs/tooling/lsp) — 공유 컴파일러 분석 서비스
- [CLI 및 도구](/ko/docs/tooling/cli) — 명령줄 빌드, 검사, 검증 및 티어 동등성 워크플로
