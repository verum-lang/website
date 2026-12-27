---
sidebar_position: 3
title: Cog 패키지
description: "Verum 문서: Cog 패키지."
locale: "ko"
canonicalId: "tooling/cog-packages"
canonicalSha256: "c1f8985cd603dcea"
slug: "/ko/docs/tooling/cog-packages"
---

# Cog 패키지 {#cog-packages}

**cog**는 Verum의 패키지 배포 단위입니다. 패키지 CLI는 구성된 HTTP 레지스트리에
소스 아카이브와 메타데이터를 배포합니다. 컴파일된 `.vbca` 아카이브에는 별도의
[사전 컴파일 워크플로](/ko/docs/reference/cli-commands#verum-cog-precompile)가 있습니다.

참조 레지스트리는 베어러(bearer) 인증, 아카이브 승인 검사 및 불변 릴리스 레코드를
구현합니다. 운영자는 기본 파일시스템 저장소를 사용하거나 PostgreSQL을 선택할 수 있습니다.
로컬에서 cog를 점검하려면 `verum package publish --dry-run`을 실행하십시오.

이전 표준 라이브러리 아카이브로 빌드된 macOS 인터프리터는 TCP 포트를 바인딩하고
연결을 수락하면서도 HTTP 응답을 반환하지 않을 수 있습니다. 자체 호스팅 인스턴스에
패키지를 업로드하기 전에, 인증 없이 `GET /api/v1/cogs/publish`를 전송해 보십시오.
정상 작동하는 배포 라우트는 `Allow: POST` 헤더와 함께 `405 Method Not Allowed`를
반환합니다. 이는 HTTP 라우트를 확인하는 절차입니다. 영속성(persistence)을 확인하려면
테스트 레지스트리에 배포한 뒤 동일한 저장소로 재시작하고, 이름과 버전으로 릴리스를
조회하십시오.

PostgreSQL을 사용하는 경우 두 레지스트리 스키마 마이그레이션을 순서대로 적용하고,
런타임 역할에 `public.verum_publications`에 대한 `SELECT` 및 `INSERT` 권한을 부여한 다음,
`VERUM_REGISTRY_STORAGE=postgres`를 설정하십시오. 프로젝션 마이그레이션은 데이터가 채워진
레거시 테이블을 거부하며, 누락된 릴리스 메타데이터를 임의로 만들어 내지 않습니다.

어댑터는 전체 레코드와 그 이름, 버전 및 인덱스 프로젝션을 단일 INSERT로 저장합니다.
동일한 재시도는 원래 바이트와 프로젝션이 일치해야 하며, 같은 좌표에 다른 콘텐츠를
전송하면 충돌(conflict)이 반환됩니다. PostgreSQL 수준의 검사는 동시 쓰기, 롤백 및
비정상 재시작 후 복구를 테스트합니다. 재구축된 Verum 어댑터와 배포에서 설치까지의
전체 HTTP 워크플로는 여전히 엔드투엔드 검증이 필요합니다. 자세한 내용은
[레지스트리 구성 및 테스트 명령](https://github.com/verum-lang/registry/blob/main/README.md)을 참조하십시오.

## 빠른 시작 {#quick-start}

`Verum.toml`에 선언된 버전 문자열과 일치하는 `core.base.semver.SemVer`를 사용하여
시맨틱 패키지 버전을 파싱하고 검사하세요:

```verum
mount core.base.semver.{SemVer};

fn main() {
    let v = SemVer.parse(&"1.4.2").unwrap();
    assert_eq(v.major, 1);
    assert_eq(v.minor, 4);
    assert_eq(v.patch, 2);
    print(f"cog-packages ok: {v}");
}
```

## 레지스트리 구성 {#configure-a-registry}

프로젝트의 `Verum.toml`에 레지스트리 기본 URL을 명시적으로 설정합니다:

```toml
[registry]
index = "https://registry.example.com"
```

예제 URL을 실제 레지스트리 주소로 바꾸십시오. 필드 이름과 달리 이 값은 기본 URL입니다.
패키지 작업은 여기에 `/api/v1`과 해당 엔드포인트를 덧붙입니다.
`index`에 `/api/v1`을 포함하지 마십시오.

`verum package publish`, `search`, `install`이 이 설정을 사용합니다. 잘못된 프로젝트
매니페스트는 다른 레지스트리를 조용히 선택하는 대신 오류를 발생시킵니다.
명시적 설정이 없으면 매니페스트 기반 작업과 프로젝트 없는 작업 모두 동일한 기본 URL인
`https://vcogs.io`를 사용합니다. 자체 호스팅 레지스트리를 사용할 때는 URL을 구성하십시오.
기본 주소를 선택한다고 해서 서비스 가용성이 보장되는 것은 아닙니다.

[로컬 cog 레지스트리](/ko/docs/tooling/cog-registry)는 자체 `verum cog-registry`
명령어를 가진 별도의 검증 매니페스트 카탈로그입니다.

## 배포 {#publishing}

cog 프로젝트 디렉터리에서 다음 명령을 실행합니다:

```bash
verum package publish --dry-run
verum package publish
```

드라이 런(`--dry-run`)은 매니페스트와 배포 의존성을 검증하고, 소스 아카이브를 생성하며,
SHA-256 다이제스트를 계산하고, 배포 메타데이터 및 크기 제한을 확인합니다. 업로드나
인증 토큰은 필요하지 않으며, 검증 후 임시 아카이브를 삭제합니다.

아카이브 생성은 tar 스트림, gzip 스트림 및 최종 출력 플러시의 완료 여부를 검사합니다.
이 단계 중 하나라도 오류가 발생하면 드라이 런을 포함하여 업로드 전에 명령이 실패합니다.

실제 업로드는 `VERUM_REGISTRY_TOKEN` 또는 자격 증명 파일
(`<config_dir>/verum/credentials`에서 `token = "..."` 줄 탐색)을 읽어
베어러 인증 요청을 전송합니다. 셸이나 CI 시크릿 구성을 통해 토큰을 제공하십시오.
CLI에는 `login` 하위 명령이 없습니다.

커밋되지 않은 변경 사항이 있는 Git 작업 트리에서의 배포는 `--allow-dirty`를 제공하지
않는 한 거부됩니다. 드라이 런은 변경 사항이 있는 트리에서도 허용됩니다. 컴파일, 테스트,
린트 및 이전 릴리스와의 호환성은 별도의 검사이며, `publish` 명령이 이를 수행하지는 않습니다.

클라이언트는 레지스트리가 요청과 이름, 버전 및 아카이브 체크섬이 일치하는 JSON 영수증을
반환할 때만 성공으로 인정합니다. 배포 리디렉션은 거부됩니다. 일치하는 영수증은 해당 바이트와
좌표가 접수되었음을 확인할 뿐, 소스 정확성이나 내구성 있는 저장을 입증하지는 않습니다.

### 승인 및 불변 릴리스 {#admission-and-immutable-releases}

참조 배포 구현은 릴리스를 기록하기 전에 아카이브 다이제스트, 완전한 gzip 및 tar 스트림,
리소스 제한, 안전한 상대 경로, 그리고 루트 `Verum.toml`과 제출된 소스 메타데이터 간의
일치 여부를 검사합니다. 아카이브 경로는 ASCII 대소문자 폴딩 후에도 고유해야 합니다.
예를 들어 `Verum.toml`과 `verum.toml`은 하나의 아카이브에 동시에 나타날 수 없습니다.
일반 파일과 디렉터리는 동일한 경로를 차지할 수 없으며, 하위 항목이 상위 디렉터리를
암시하는 경우에도 마찬가지입니다. 레지스트리는 링크, 불완전한 스트림 및 불일치하는
메타데이터도 거부합니다.

하나의 불변 레코드는 정확한 아카이브, 전체 메타데이터, 인증된 배포자 및 권한 주체,
그리고 서버 타임스탬프를 저장합니다. 성공 영수증은 파일 및 디렉터리 동기화 후에 반환됩니다.
동일한 배포자와 권한 주체에 의한 동일한 재시도는 자격 증명 순환이나 재시작 이후에도
원래 레코드와 타임스탬프를 유지합니다. 동일한 이름과 버전에 대해 다른 메타데이터,
아카이브 바이트, 배포자 또는 권한 주체로 두 번째 유효한 배포를 시도하면 충돌이 발생합니다.
읽을 수 없거나 손상된 저장 레코드는 오류를 발생시키며, 결코 존재하지 않는 릴리스로 취급되지 않습니다.

### 소스 아카이브 {#source-archive}

package 명령은 다음 내용을 포함하는 gzip 압축 tar 아카이브를 생성합니다:

```text
Verum.toml
src/               # files from the source directory, when present
README.md          # first available README variant, when present
LICENSE            # first available LICENSE variant, when present
```

레거시 소문자 파일명을 사용하는 프로젝트를 포함하여 매니페스트 항목은 항상 `Verum.toml`입니다.
`src/` 내부나 아카이브된 루트 항목의 심볼릭 링크 및 일반 파일이 아닌 파일은 거부됩니다.
컴파일된 바이트코드, 생성된 API 문서 및 증명 인증서는 이 명령으로 생성되지 않습니다.

배포 메타데이터에는 식별 정보, 설명 필드, 의존성, 피처 및 정확한 아카이브 바이트의
SHA-256 체크섬이 포함됩니다. 기본 클라이언트 제한은 직렬화된 메타데이터 256 KiB,
아카이브 데이터 64 MiB입니다.

소스 배포는 서명, 증명, 프로파일, IPFS 또는 파생 산출물 주장을 수락하지 않습니다.
package 명령은 여전히 기존 서명 키를 자동으로 탐색하며, 키가 서명을 생성하는 경우
배포와 드라이 런 모두 지원되지 않는 주장(unsupported-claims) 오류로 실패합니다.
서명된 배포를 위해서는 추가 통합이 필요합니다.

## 의존성 {#dependencies}

`[dependencies]` 항목에는 버전 요구 사항이나 상세 선언을 사용할 수 있습니다:

```toml
[dependencies]
codec = "^1.4"
transport = { version = "2.0", features = ["tls"], optional = true, default-features = false }
```

배포 메타데이터는 일반 `[dependencies]` 테이블을 투영하며, 개발 및 빌드 의존성 테이블은
아카이브된 매니페스트에 그대로 남습니다. 이들의 배포 검증 및 소비자 처리는 아직
통합되지 않았습니다. 배포 시에는 명시적 빈 목록과 `false` 값을 포함하여 `features`,
`optional`, `default-features`가 보존됩니다. 매니페스트에서는 `default_features`도 허용됩니다.
배포되는 상세 의존성은 유효한 명시적 버전 요구 사항을 포함해야 합니다. 명시적 `"*"`는
허용되지만 버전이 누락되면 오류가 발생합니다.

[`parse_cargo`](/ko/docs/stdlib/base#version-requirements)로
[배포 요구 사항](/ko/docs/reference/verum-toml#version-requirements)을 확인하십시오.
`parse`의 확장 문법은 추가 표현식을 허용합니다. 파싱만으로는 의존성이 해석되거나 설치되지 않습니다.

개발용으로는 로컬 및 Git 소스를 선언할 수 있습니다:

```toml
[dependencies]
utils = { path = "../utils" }
parser = { git = "https://example.com/team/parser.git", rev = "release-branch" }
```

소스 배포 형식은 `path`, `git`, `branch`, `tag` 또는 `rev`를 표현할 수 없습니다.
버전을 함께 제공하더라도 이들 중 하나가 포함된 의존성은 배포 시 거부됩니다.
배포하기 전에 개발 소스를 레지스트리 의존성으로 명시적으로 교체하십시오.
경로에서 버전으로의 자동 재작성은 지원되지 않습니다.

알 수 없는 상세 의존성 필드는 매니페스트 로딩 중 오류로 처리됩니다.
`ipfs`, `registry`, `package`, `workspace`와 같은 필드는 CLI 의존성 스키마에서
허용되지 않습니다.

배포 메타데이터에 피처 선언을 보존하는 것만으로 소비자 측의 완전한 피처 활성화가
보장되지는 않습니다. 선택적 의존성, 기본 피처 및 전이적 피처 통합은 여전히
엔드투엔드 통합이 필요합니다. 프로젝트 스키마는
[매니페스트 레퍼런스](/ko/docs/reference/verum-toml#dependencies-devdependencies-builddependencies)를 참조하십시오.

## 검색 및 설치 {#search-and-install}

```bash
verum package search codec --limit 10
verum package install codec --version 1.4.2
```

`--version`에는 정확한 버전을 사용하십시오. 인수가 버전 요구 사항으로 파싱되기는 하지만,
이 명령은 전달된 텍스트를 버전 엔드포인트에 그대로 넘기며 범위 내에서 일치하는 릴리스를
선택하지 않습니다. 이 플래그를 생략하면 레지스트리의 최신 버전 엔드포인트가 사용됩니다.

설치 과정에서는 구성된 레지스트리로부터 메타데이터와 아카이브를 가져오고,
아카이브 체크섬을 검사하며, 메타데이터에 서명이 포함된 경우 서명을 검증합니다.
그런 다음 프로젝트 의존성과 락파일을 업데이트합니다. 아카이브 캐시는 운영체제 캐시
디렉터리 아래의 `verum/cogs`에 위치합니다.

요청된 패키지 하나를 설치한다고 해서 전이적 의존성 클로저가 해석되고 검증되는 것은 아닙니다.
의존성을 변경한 후에는 프로젝트의 빌드와 테스트를 실행하십시오. 다운로드 성공만으로
빌드 적합성이 보장되지는 않습니다.

## 신뢰 모델 {#trust-model}

체크섬 비교는 가져온 메타데이터와의 일치를 확인할 뿐, 배포자를 독립적으로
인증하지는 않습니다. 메타데이터에 서명이 포함된 경우 수행되는 서명 검증은,
어떤 배포자 키를 신뢰할지 결정하는 문제와 별개입니다. 신뢰할 수 있는 배포자나
지정된 검증 수준을 요구하는 패키지 옵션은 없습니다.

아카이브를 다운로드하기 전에 설치 명령은 선택한 cog와 버전에 대한 취약점 보고서를
구성된 레지스트리에 요청합니다. HTTP 응답 실패, 전송 실패, 잘못된 형식의 보고서,
또는 다른 cog나 버전을 가리키는 보고서가 반환되면 설치가 중단됩니다. 이러한 실패는
아카이브를 다운로드하거나 캐시하기 전, 그리고 프로젝트 매니페스트나 락파일을
변경하기 전에 발생합니다.

권고 사항(advisory)이 포함된 유효한 보고서는 경고를 출력하고 설치를 계속 진행합니다.
"No known vulnerabilities"는 유효하고 일치하며 비어 있는 보고서가 포함된 성공 응답일 때만
출력됩니다. 이는 레지스트리의 보고 내용을 설명할 뿐, 패키지가 안전함을 입증하지는 않습니다.

보고서 검증에 대해서는 [`check_vulnerabilities`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/client.rs)를,
설치 시퀀스에 대해서는 [`install_from_registry`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/cog.rs)를 참조하십시오.

## 의존성 관리 {#dependency-management}

```bash
verum deps add codec --version 1.4.2
verum deps remove codec
verum deps update
verum deps list --tree
verum tree --duplicates --depth 3
```

`deps add`는 `--version`(생략 시 기본값 `"*"`)과, `[dependencies]` 대신
`[dev_dependencies]` 또는 `[build_dependencies]`를 선택하는 `--dev` 또는 `--build`를
허용합니다. `deps remove`는 `--dev` 또는 `--build`가 주어지면 선택한 테이블에서만 제거하고,
둘 다 지정하지 않으면 세 테이블 모두에서 제거합니다. `deps list`는 `[dependencies]`와
`[dev_dependencies]`를 출력합니다(`[build_dependencies]`는 제외). `deps update`는
`[dependencies]`를 대상으로 동작하며 선택적으로 하나의 패키지 이름을 인수로 받을 수 있습니다.
이 명령들은 `--require-verification` 플래그를 제공하지 않습니다.

`deps update`에는 성공적인 버전 인덱스 응답이 필요합니다. 네트워크 및 HTTP 실패,
잘못된 형식의 응답, 또는 일치하는 미철회(non-yanked) 버전 부재는 의존성이 최신 상태임을
나타내는 것이 아니라 오류로 처리됩니다. 명령이 매니페스트나 락파일을 쓰기 전에
레지스트리 조회와 해석이 완료되므로, 이 단계에서 실패하면 두 파일 모두 변경되지 않습니다.

클라이언트는 구성된 기본 경로 접두사를 유지하고 cog 이름을 단일 경로 세그먼트로
인코딩하여 `GET /api/v1/cogs/{name}/index`를 요청합니다. HTTP `200`, 일치하는 패키지 식별자,
유효한 정확한 버전과 SHA-256 체크섬, 그리고 완전한 `feature` 및 `yank` 필드가 필요합니다.
중복 버전이나 JSON 키, 부분 응답 및 리디렉션은 오류로 처리됩니다. 전체 응답은
1 MiB 및 1024개 버전으로 제한되며, 어느 한쪽이라도 초과하면 잘린 버전 집합을 반환하는 대신 실패합니다.

참조 서버는 아직 `deps update`에 필요한 버전 인덱스 엔드포인트를 제공하지 않습니다.
불변 릴리스를 배포했다고 해서 그 자체로 의존성 업데이트가 가능해지는 것은 아닙니다.

## 워크스페이스 배포 {#workspace-publishing}

```bash
verum workspace list
verum workspace add path/to/member
verum workspace remove member-name
verum workspace exec -- verum package publish --dry-run
```

이 명령들은 워크스페이스 루트에서 실행하십시오. `Verum.toml`을 우선 선택하며,
표준 파일이 없을 때만 레거시 `verum.toml`을 폴백으로 사용합니다. 유효한 레거시 파일이
있더라도 유효하지 않은 표준 매니페스트가 존재하면 오류로 처리됩니다. `workspace add`는
경로를 추가하기 전에 멤버를 검증하며, `workspace remove`는 멤버 경로나 패키지 이름을
인수로 받습니다. 두 명령 모두 멤버십 변경 사항을 선택된 워크스페이스 매니페스트에 저장합니다.

`workspace exec`는 선언된 각 멤버의 디렉터리에서 전달된 명령을 순차적으로 실행합니다.
멤버 매니페스트가 없거나 유효하지 않은 경우, 명령을 시작할 수 없는 경우, 또는
자식 프로세스가 0이 아닌 종료 코드로 종료된 경우 전체 명령이 실패합니다. 다른 멤버들도
계속 시도되므로, 실패한 호출이라도 일부 멤버에서는 작업을 완료했을 수 있습니다.

`package publish`의 각 호출은 자체 매니페스트와 의존성 검사를 적용합니다.
멤버 의존성을 재작성하거나 원자적인 다중 패키지 릴리스를 제공하지는 않습니다.

## 구현 레퍼런스 {#implementation-references}

실행 파일 디스패치는
[`PackageCommands` 및 `WorkspaceCommands`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/main.rs)에 있습니다.
[패키지 핸들러](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/cog.rs)가
아카이브 생성 및 설치를 담당하며,
[배포 의존성 투영](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication_dependencies.rs),
[요청 인코딩](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication.rs)
및 [영수증 검사](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication_receipt.rs)가
클라이언트 승인 경계를 정의합니다.

## 참고 {#see-also}

- [빌드 시스템](/ko/docs/tooling/build-system)
- [매니페스트 레퍼런스](/ko/docs/reference/verum-toml)
- [Cog 라이브러리 API](/ko/docs/stdlib/cog)
- [VBC 바이트코드](/ko/docs/architecture/vbc-bytecode)
