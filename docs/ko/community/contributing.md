---
sidebar_position: 1
title: 기여 안내
description: 변경 사항 제안, 이슈 등록 및 풀 리퀘스트 제출 방법을 안내합니다.
locale: "ko"
canonicalId: "community/contributing"
canonicalSha256: "3b6f45d07563e925"
slug: "/ko/docs/community/contributing"
---

# Verum에 기여하기 {#contributing-to-verum}

기여에 관심을 가져 주셔서 감사합니다. Verum 프로젝트는 문서 수정,
버그 리포트, 적합성 테스트, 컴파일러 및 표준 라이브러리 구현,
연구용 프로토타입 등 모든 규모의 기여를 통해 성장합니다.

## 시작하기 {#where-to-start}

### Verum 사용 중 버그를 발견한 경우 {#using-verum-and-found-a-bug}

다음 정보를 포함하여 프로젝트 저장소에 이슈를 등록해 주십시오:

- `verum --version` 출력 결과.
- 최소 재현 코드(가능하면 20줄 이내).
- 예상한 동작과 실제 발생한 동작.
- 빌드 명령, OS, CPU 아키텍처.

**컴파일러 자체가 비정상 종료(패닉 또는 `segmentation fault`)된 경우**,
툴체인은 이미 `~/.verum/crashes/` 경로에 구조화된 리포트를
기록해 두었습니다. 다음 명령으로 리포트를 첨부하십시오:

```bash
verum diagnose bundle --scrub-paths     # 공유해도 안전한 tar.gz 생성
# 또는 `gh` CLI가 설정되어 있는 경우:
verum diagnose submit --dry-run         # 미리보기 후 --dry-run 옵션을 제거하고 실행
```

이 리포트에는 컴파일러가 실행 중이던 단계, 백트레이스, 정확한 명령어,
필터링된 환경 정보(비밀정보로 보이는 환경 변수는 자동으로 마스킹되며,
`--scrub-paths`는 `$HOME`을 `~`로, 사용자 이름을 `<user>`로 치환합니다)가
포함됩니다. 전체 워크플로는
**[도구 → 충돌 진단](/ko/docs/tooling/diagnostics)**을 참고하십시오.

### 기능을 제안하려는 경우 {#want-to-suggest-a-feature}

작은 추가 사항은 사용 사례를 설명하는 이슈를 등록해 주십시오.

언어 표면 문법, 타입 시스템, 검증 모델 또는 표준 라이브러리 ABI에
영향을 미치는 모든 변경은 동기, 문법 영향, 타입 시스템 규칙 및 대안을
설명하는 설계 이슈나 풀 리퀘스트 형태로 먼저 **RFC를 제안**해야 합니다.

RFC는 병합 전 **2주간의 의견 수렴 기간**을 거칩니다. 더 큰 제안(타입
시스템 변경, 검증 모델)은 더 오랜 시간이 걸릴 수 있습니다.

### 직접 구현에 참여하려는 경우 {#want-to-implement-something}

1. **[이슈 트래커](https://github.com/verum-lang/verum/issues)**에서 진행 중인 작업을 확인하고 메인테이너와 우선순위를 논의하십시오.
2. 작업을 시작하기 전에 **이슈에서 담당을 신청(claim)**하십시오 — 중복 작업을 방지합니다.
3. **초기 단계에 Draft PR을 올리십시오** — 제목에 "WIP"를 표시하고 초기 작업 내용을 푸시하여 완성도를 다듬기 전에 피드백을 받으십시오.
4. 사소하지 않은 모든 변경에는 **테스트와 문서**가 필수입니다.

## 개발 환경 설정 {#development-setup}

사전 요구 사항:

- **Rust 툴체인**: `rust-toolchain.toml`에 버전이 고정되어 있습니다(Rust 에디션 2024; `cargo`를 실행하면 `rustup`이 고정된 nightly 채널을 자동으로 설치합니다).
- **LLVM 23.1.8**: `./llvm/build.sh`를 통해 `llvm/install/` 아래에 로컬로 빌드합니다(`verum_llvm_sys`와 `verum_codegen`이 이를 링크합니다).
- 기본 빌드는 `vendor/z3`에서 Z3 5.5.0을 컴파일합니다. 선택적 cvc5 백엔드는 cvc5 1.5.0을 사용합니다.
- **호스트 OS**: macOS 또는 Linux 네이티브 지원; Windows는 MSVC 또는 WSL2를 통해 지원됩니다.

```bash
git clone https://github.com/verum-lang/verum.git
cd verum
git submodule update --init --depth 1 -- vendor/z3
# 선택 사항: cvc5 백엔드에서 작업하는 경우 해당 서브모듈도 초기화하십시오:
# git submodule update --init --depth 1 -- crates/cvc5-sys/cvc
./llvm/build.sh                  # llvm/install/ 아래에 로컬 LLVM 23.1.8 빌드
cargo build --release -p verum_cli
./target/release/verum --version
```

LLVM 소스, 빌드 파일 및 설치 경로를 저장소 외부에 두려면 빌드를 실행하기
전에 `VERUM_LLVM_BUILD_ROOT`를 절대 경로 디렉터리로 설정하십시오.
SDK 버전을 변경할 때는 새 디렉터리를 사용하십시오.

### 컴파일러 작업 {#working-on-the-compiler}

```bash
cargo build --workspace
cargo test --workspace --lib --bins
cargo test -p verum_compiler
cargo bench -p verum_compiler --bench compilation_regression
```

핵심 크레이트에는 `verum_common`, `verum_lexer`, `verum_fast_parser`,
`verum_parser`, `verum_ast`, `verum_types`, `verum_cbgr`, `verum_smt`,
`verum_kernel`, `verum_vbc`, `verum_codegen`, `verum_verification`,
`verum_modules`, `verum_compiler`, `verum_cli`, `verum_lsp`, `verum_dap`,
`verum_workbench`가 포함됩니다.

전체 워크스페이스 구성도와 각 크레이트가 담당하는 영역은
[아키텍처 → 크레이트 구성도](/ko/docs/architecture/crate-map)를 참고하십시오.

### 표준 라이브러리 및 적합성 스위트 작업 {#working-on-the-stdlib-and-conformance-suite}

표준 라이브러리 소스는 `core/` 아래에 있으며, 적합성 스위트는
`core-tests/` 및 `vcs/specs/` 아래에 있습니다:

```bash
# 컴파일러 테스트 스위트에서 core/ 표준 라이브러리 계약 검증
cargo test -p verum_compiler --test core_stdlib_validation_test

# Verum 적합성 스위트(VCS) 실행
cd vcs
make test-l0 test-l1
```

### 문서 사이트 작업 {#working-on-the-docs-site}

공개 문서는 별도의 `website` 저장소에 있으며, Node 24와 `pnpm`을
사용하여 **Omnitron Lumen** 및 **Prism**으로 빌드합니다:

```bash
cd website
pnpm install --frozen-lockfile
pnpm start           # 실시간 리로드를 지원하는 Lumen 개발 서버
pnpm check           # Lumen 코퍼스, 번역 및 적합성 게이트 검사
pnpm build           # 전체 검증이 포함된 프로덕션 빌드
```

레지스트리 설정 및 릴리스 검증 게이트는 `website` 저장소의
`README.md`를 참고하십시오.

## 코드 표준 {#code-standards}

### Rust(컴파일러 코드) {#rust-compiler-code}

- **포매팅**: 커밋 전 `cargo fmt --all`을 실행하십시오.
- **경고 및 린트**: `RUSTFLAGS="-D warnings" cargo build --workspace --locked`와 `cargo clippy --workspace --all-targets`가 오류 없이 통과해야 합니다.
- **테스트**: 테스트는 인라인 `#[cfg(test)]` 블록이 아닌 `tests/` 디렉터리에 배치하십시오. 새로 추가하는 모든 `pub fn`에는 rustdoc 주석이 필요합니다.
- **시맨틱 타입**: Verum과 맞닿는 경계에서는 원시 Rust 표준 컬렉션 대신 `verum_common::{List, Text, Map, Set, Maybe, Shared}`를 사용하십시오.
- **유계 순회(Bounded traversal)**: 깊은 재귀를 우회하기 위해 스택 확장 라이브러리나 스레드 스택 크기 증가를 사용하지 마십시오. 명시적인 유계 작업 큐와 구조적으로 유계인 연산을 사용하십시오.
- **VBC(Verum 바이트코드) 인트린직**: 언어 및 표준 라이브러리 기본 연산은 프로젝트에서 직접 작성한 C/C++ 심(shim)을 통하지 말고, 인터프리터와 네이티브 백엔드에서 직접 로어링되는 VBC 인트린직으로 구현하십시오.
- **패닉 정책**: 라이브러리 크레이트는 사용자 입력에 대해 **절대로** 패닉을 일으켜서는 안 됩니다(`Result`를 전파하십시오). 바이너리 크레이트(`verum_cli`)는 복구 불가능한 시스템 오류를 명확한 메시지와 함께 보고할 수 있습니다.
- **Unsafe**: 모든 `unsafe` 블록에는 불변식을 정당화하는 `// SAFETY:` 주석을 반드시 포함해야 합니다.

### Verum(표준 라이브러리 + 테스트) {#verum-stdlib-tests}

- **문법**: `grammar/verum.ebnf`를 엄격히 따르십시오(`type Name is ...`, `implement`, `mount`, `Heap`, `List`, `Text`, `f"..."`, `@macro(...)` 사용, Rust 스타일의 `!` 매크로 문법 금지).
- 커밋 전 **`verum fmt`**를 실행하십시오.
- **`verum lint --deny-warnings`**를 통과해야 합니다.
- 불변식이 핵심적인 역할을 하는 곳에는 어디든 **정제 타입**을 사용하십시오.
- **검증 애너테이션**: 프로젝트 프로파일은 기본값으로 `runtime`(`application` 및 `systems`) 또는 `formal` / `certified`(`research`)를 사용하며, `[verify].default_strategy`의 기본값은 `"formal"`입니다. 안전 필수 표준 라이브러리 함수에는 `@verify(formal)`(또는 그 이상)을 명시적으로 붙이십시오.

### 커밋 메시지 {#commit-messages}

```
type(scope): <subject>

<body>

<footer>
```

유형(type): `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `build`,
`chore`, `ci`. 예시:

```
feat(verification): route synthesis obligations for @verify(synthesize)

Dispatch synthesis obligations to the synthesis-capable verification
adapter based on obligation classification instead of falling back to
the default refutation path.
```

### 풀 리퀘스트 흐름 {#pull-request-flow}

1. 저장소를 포크(fork)하십시오.
2. 브랜치를 생성하십시오: `feat/short-description` 또는 `fix/short-description`.
3. 초기에 푸시하고 Draft로 표시하십시오.
4. 리뷰 피드백은 추가 커밋으로 반영하여 리뷰어가 진행 과정을 확인할 수 있게 하십시오.
5. 장기적인 저장소 이력을 위해 커밋 메시지를 명확하고 자기 완결적으로 작성하십시오.

리뷰 도중에는 PR 브랜치에 강제 푸시(force-push)하지 **마십시오** — 토론 문맥이 손실됩니다.

### 리뷰 체크리스트 {#review-checklist}

리뷰를 요청하기 전에 확인하십시오:

- [ ] `cargo fmt --all -- --check`가 깨끗하게 통과합니다.
- [ ] `RUSTFLAGS="-D warnings" cargo build --workspace --locked`가 깨끗하게 통과합니다.
- [ ] `cargo clippy --workspace --all-targets`가 깨끗하게 통과합니다.
- [ ] `cargo test --workspace --lib --bins`가 통과합니다.
- [ ] 언어나 표준 라이브러리 변경의 경우 `cd vcs && make test-l0 test-l1`이 통과합니다.
- [ ] 커밋 메시지가 형식을 따릅니다.
- [ ] 새로운 동작에 대한 테스트가 포함되어 있습니다.
- [ ] 공개 API 변경 사항이 문서화되어 있습니다(rustdoc 및 웹사이트 문서).

## 라이선스 {#licensing}

Verum은 오픈 소스입니다(MIT / Apache-2.0 라이선스 조건은 저장소의
`LICENSE` 파일 및 워크스페이스 `Cargo.toml`을 참고하십시오). PR을
제출함으로써 귀하는 Developer Certificate of Origin 준수를 인증하고,
귀하의 기여를 프로젝트의 라이선스 아래 배포하는 데 동의하게 됩니다.

## 커뮤니케이션 {#communication}

- **GitHub**: 이슈, 풀 리퀘스트 및 자유로운 질문을 위한 Discussions.
- **Zulip**: 일상적인 기술 토론 및 오피스 아워를 위한 `verum-lang.zulipchat.com`.
- **보안**: 취약점은 공개 이슈를 열지 말고 `security@verum-lang.org`로 비공개 보고해 주십시오.

## 하위 호환성 {#backwards-compatibility}

### 1.0 이전 {#before-1-0}

Verum은 아직 1.0 이전 단계입니다. **호환성이 깨지는 변경이 발생할 수 있습니다.**
이를 최소화하고 릴리스 노트에 공지하기 위해 노력하지만, 1.0 이전 기간에는
semver에 의존할 수 없습니다.

### 1.0 이후 {#after-1-0}

안정적인 semver를 따릅니다. `1.x`는 최소 1회 이상의 마이너 릴리스에
걸친 지원 중단(deprecation) 경로 없이 `1.x-1` API 계약을 깨뜨리지 않습니다.

## 핵심 팀 의사결정 절차 {#core-team-decision-process}

- 논쟁의 여지가 없는 변경에는 **지연 합의(Lazy consensus)**를 적용합니다. PR을 48시간 동안 열어 두고 이의가 없으면 병합합니다.
- 언어 및 표준 라이브러리 ABI 변경에는 핵심 메인테이너 간의 **다수결 투표**를 적용합니다.
- 문법, 타입 시스템, 검증 모델 또는 VBC(Verum 바이트코드) 옵코드 집합을 변경하는 모든 사항에는 **RFC 승인**이 필요합니다.

## 기대 사항 {#expectations}

- **리뷰 응답**: 변경 사항이 활발히 리뷰 중이라면 일주일 이내에 응답해 주십시오.
- **등록한 이슈 관리**: 문제가 해결되면 이슈를 신속히 닫고, 다른 작업으로 넘어간 경우 상태를 업데이트해 주십시오.
- **신규 참여자 환영**: 모든 Verum 엔지니어에게도 첫 기여의 순간이 있었습니다.

## 기여 인정 {#recognition}

기여 내역은 커밋 이력과 릴리스 노트에 기록됩니다. 주목할 만한 기여 —
특히 표준 라이브러리 모듈이나 검증 인프라에 대한 지속적인 기여 — 는
릴리스 블로그 게시물에서 감사를 표합니다.

## 관련 문서 {#related}

- **[행동 강령](/ko/docs/community/code-of-conduct)** — 서로가 지키기로 약속한 기준입니다.
- **[아키텍처 → 크레이트 구성도](/ko/docs/architecture/crate-map)** — 각 크레이트가 수행하는 역할을 설명합니다.
