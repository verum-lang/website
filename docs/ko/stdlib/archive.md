---
sidebar_position: 5
title: "아카이브 (archive)"
description: "tar 아카이브를 생성하고, 차용된 엔트리 뷰를 검사하며, 완전하고 유계인 아카이브 스트림을 검증합니다."
status: regression-only
locale: "ko"
canonicalId: "stdlib/archive"
canonicalSha256: "d864643dbbf15478"
slug: "/ko/docs/stdlib/archive"
---

# `core.archive` — 파일 아카이브 패키징 {#core-archive-file-archive-packaging}

아카이브는 이름 붙은 엔트리들을 하나의 바이트 스트림으로 묶습니다. 압축은 별개입니다. `core.archive.tar`는 tar 바이트를 읽고 쓰며, `core.compress.mod_gzip.Gzip`은 바이트가 tar 리더에 도달하기 전에 gzip 바이트를 디코딩합니다.

완전한 입력 검증을 위해서는 `read_archive_strict`를 사용하십시오. 이 함수는 엔트리를 반환하기 전에 프레이밍과 리소스 제한을 검사합니다. 호출자는 여전히 신뢰할 수 없는 아카이브를 사용하기 전에 경로, 엔트리 종류 및 애플리케이션 메타데이터를 검증해야 합니다.

## tar 아카이브 생성 및 검사 {#create-and-inspect-a-tar-archive}

이 완전한 프로그램은 이진 파일 엔트리를 기록하고 명시적 제한과 함께 다시 읽어 들입니다. 프로젝트에서 `verum run --tier interpret`로 실행하십시오.

```verum
mount core.archive.tar.{
    TarEntry, TarReadLimits, entry_for_file, write_archive, read_archive_strict,
};

fn main() {
    let content: List<Byte> = [0_u8, 65_u8, 255_u8];
    let entries: List<TarEntry> = [entry_for_file("payload.bin", content, 0o644, 0)];
    let bytes = write_archive(&entries).unwrap();
    let limits = TarReadLimits {
        max_input_bytes: 4096, max_entries: 1, max_entry_bytes: 3,
        max_total_content_bytes: 3, max_extensions: 0,
        max_extension_bytes: 0, max_text_bytes: 64,
        max_trailing_padding_bytes: 0,
    };
    let decoded = read_archive_strict(bytes.as_slice(), &limits).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].path(), "payload.bin");
    assert_eq(decoded[0].content()[2], 255_u8);
    print("archive verified");
}
```

이 예제는 인터프리터 실행을 연습합니다. 모든 아카이브 연산에 대한 네이티브 AOT 지원을 입증하는 것은 아닙니다.

## 차용된 엔트리 뷰 {#borrowed-entry-views}

`TarEntry`는 필드를 비공개로 저장합니다. 접근자는 저장된 값을 차용하므로 경로, 종류 또는 페이로드를 읽을 때 엔트리 전체를 복사할 필요가 없습니다.

| 메서드 | 반환 타입 | 의미 |
|---|---|---|
| `path()` | `&Text` | `/` 구분자를 사용하는 아카이브 경로. |
| `entry_type()` | `&EntryType` | 일반 파일, 디렉터리, 링크 또는 다른 tar 종류. |
| `content()` | `&List<Byte>` | 정확한 이진 페이로드. |
| `mode()` | `Int` | POSIX 모드 비트. |
| `mtime()` | `Int` | Unix 초 단위의 수정 시각. |

차용된 뷰는 해당 엔트리의 수명 내에 유지하십시오. 값이 그 소유자보다 오래 살아야 한다면 명시적으로 복사본을 만드십시오. 링크 대상을 읽으려면 `EntryType.Symlink(target)` 및 `EntryType.Hardlink(target)`을 검사하십시오. 링크는 일반 파일이 아닙니다.

## 생성자 및 쓰기 {#constructors-and-writing}

다음 함수들은 `core.archive.tar`에 있으며 `TarEntry`를 반환합니다.

| 생성자 | 인자 |
|---|---|
| `entry_for_file` | `path: Text`, `content: List<Byte>`, `mode: Int`, `mtime: Int` |
| `entry_for_directory` | `path: Text`, `mode: Int`, `mtime: Int` |
| `entry_for_symlink` | `path: Text`, `target: Text`, `mtime: Int`; 모드의 기본값은 `0o777`입니다. |
| `entry_for_symlink_with_mode` | `path: Text`, `target: Text`, `mode: Int`, `mtime: Int` |
| `entry_for_hardlink` | `path: Text`, `target: Text`, `mode: Int`, `mtime: Int` |

`write_archive(&List<TarEntry>)`는 압축되지 않은 tar 바이트를 담은 `Result<List<Byte>, TarError>`를 반환합니다. 이 함수는 파일을 기록하거나 결과를 압축하거나 엔트리 추출 권한을 부여하지 않습니다. tar 바이트를 gzip으로 감싸려면 압축 수준 및 출력 버퍼와 함께 [`Gzip.encode`](/ko/docs/stdlib/compress)로 전달하십시오.

## 엄격한 전체 스트림 읽기 {#strict-complete-stream-reading}

`read_archive_strict(bytes: &[Byte], limits: &TarReadLimits)`는 `Result<List<TarEntry>, TarReadError>`를 반환합니다. 지원하는 프로파일은 다음과 같습니다.

- 검사된 음이 아닌 8진수 및 GNU 이진 숫자를 포함한 정확한 USTAR 및 GNU 헤더.
- 일반 파일, 디렉터리, 심볼릭 링크 및 하드 링크.
- GNU 긴 경로(long-path) 및 긴 링크(long-link) 확장.
- `path`, `linkpath`, `size`, `uid`, `gid`, `uname`, `gname` 및 정수 `mtime` 필드를 가진 엔트리당 하나의 로컬 PAX 헤더. PAX `size`는 후속 엔트리의 물리적 페이로드와 패딩을 제어합니다.

경로와 텍스트 메타데이터는 UTF-8이어야 합니다. 리더는 확장 값 내장 NUL, 중복되거나 경합하는 확장, 고아 확장, 전역 PAX, 희소(sparse) 파일, 장치, FIFO, 알 수 없는 PAX 키 및 지원되지 않는 타입 플래그를 거부합니다. 음수이거나 소수점을 포함한 수치 메타데이터는 거부됩니다. 부호 비트가 설정된 모호한 GNU 이진 숫자 역시 거부됩니다.

모든 페이로드에는 완전한 0 패딩이 필요합니다. 아카이브는 두 개의 0 블록으로 끝나야 하며, 남은 입력은 전적으로 유계인 온전한 0 블록들로만 구성되어야 합니다. 이후 엔트리나 후행 바이트가 실패할 경우 부분 엔트리 리스트는 반환되지 않습니다.

### 리소스 제한 {#resource-limits}

`TarReadLimits`의 모든 필드는 공개이며 필수입니다. 모든 제한값은 음이 아닌 정수이며, 0은 해당 리소스를 금지합니다. 유효한 빈 아카이브라도 두 개의 종료 블록을 위해 최소 1024바이트의 입력이 필요합니다.

| 필드 | 예산 |
|---|---|
| `max_input_bytes` | 압축되지 않은 전체 tar 입력. |
| `max_entries` | 확장 헤더를 제외한 반환 엔트리 수. |
| `max_entry_bytes` | 반환된 단일 엔트리의 페이로드 바이트. |
| `max_total_content_bytes` | 반환된 엔트리들의 총 페이로드 바이트. |
| `max_extensions` | 확장 헤더 개수. |
| `max_extension_bytes` | 총 확장 페이로드 바이트. |
| `max_text_bytes` | 디코딩된 텍스트 필드의 길이. |
| `max_trailing_padding_bytes` | 필수 종료 블록 이후의 0 패딩. |

제한 초과 실패는 해당 예산을 식별하는 `TarReadError.LimitExceeded(TarReadLimit)`를 반환합니다. 다른 오류들은 잘못된 헤더, 패딩, 종료자, 후행 데이터 및 확장 레코드를 구분합니다. `TarReadError.Format(TarError)`는 기저의 헤더 또는 수치 오류를 유지하며, `TarReadError.InvalidLimits`는 음수 예산을 거부합니다.

### 애플리케이션 수락 검증 {#application-admission}

엄격한 형식 검증만으로는 아카이브 경로가 추출에 안전함을 보장하지 않습니다. 애플리케이션은 절대 경로, 경로 순회(traversal), 중복 이름 및 충돌하는 파일/디렉터리 경로를 독립적으로 거부해야 하며 링크 허용 여부를 선택해야 합니다. 압축된 입력은 파싱 전에 별도의 확장 제한이 필요합니다. Cog 배포에는 체크섬과 매니페스트 일치도 필요합니다. [소스 아카이브](/ko/docs/tooling/cog-packages#source-archive)를 참고하십시오.

### 허용적 리더 {#permissive-reader}

`read_archive(bytes: &[Byte]) -> Result<List<TarEntry>, TarError>`는 레거시 허용적(permissive) 동작을 유지합니다. 이는 수락 검증기(admission validator)가 아니므로 엄격한 전체 입력 프레이밍을 요구하지 않으며 엄격한 GNU 프로파일도 구현하지 않습니다. `TarFormat.unpack`은 이 리더를 사용합니다. 엄격한 계약이 필요할 때는 `read_archive_strict`를 직접 사용하십시오.

## 범용 아카이브 프로토콜 {#universal-archive-protocol}

`core.archive.Archive`는 `algorithm()`, `pack(&List<ArchiveEntry>)` 및 `unpack(&[Byte])`를 정의합니다. 패킹은 아카이브 바이트를 반환하고 언패킹은 엔트리를 반환하며, 두 연산 모두 `Result<…, ArchiveError>`를 반환합니다.

`ArchiveEntry`는 경로, POSIX 모드, 수정 시각, 종류 및 이진 페이로드를 비공개로 저장합니다. `ArchiveEntryKind`는 일반 파일, 디렉터리, 심볼릭 링크 및 하드 링크를 나타냅니다. 상위 모듈의 `entry_for_file`, `entry_for_directory` 및 `entry_for_symlink`는 범용 엔트리를 생성합니다. `core.archive.tar`의 대응 함수들은 형식별 엔트리를 생성하며, 상위 모듈은 이러한 생성자들을 `tar_` 접두사를 붙여 다시 내보내기도 합니다.

### TarEntry ↔ ArchiveEntry 어댑터 {#tarentry-archiveentry-adapters}

| 함수 | 결과 |
|---|---|
| `tar_entry_to_universal(&TarEntry)` | `Result<ArchiveEntry, ArchiveError>` |
| `universal_to_tar_entry(&ArchiveEntry)` | `TarEntry` |

변환은 공개 차용 뷰와 생성자를 사용합니다. 경로, 모드, 수정 시각, 이진 콘텐츠 및 지원되는 링크 대상을 보존합니다. 지원되지 않는 tar 종류는 `ArchiveError.InvalidEntry`를 반환하며 일반 파일로 재라벨링되지 않습니다. `TarFormat.unpack`은 부분 범용 엔트리 리스트를 반환하지 않고 해당 실패를 전파합니다.

범용 모델에는 UID, GID 또는 소유자 이름 필드가 없습니다. 이 필드들은 변환 시 손실되며, 다시 변환할 때는 tar 생성자의 기본 소유자 값이 사용됩니다. 형식별 소유권 메타데이터가 중요할 때는 `TarEntry`를 직접 사용하십시오.

### 알고리즘 디스패치 {#algorithm-dispatch}

`tar_format() -> TarFormat`은 구체 tar 어댑터를 생성합니다. 선언된 `adapter_for(ArchiveAlgorithm)`는 `Result<Heap<dyn Archive>, ArchiveError>`를 반환하지만, 제네릭 힙-프로토콜 강제 변환(coercion)은 구체 어댑터 예제를 통해 확립되지 않았으며 엄격한 소스 검사에서 실패할 수 있습니다. 해당 팩토리가 거부되면 구체 어댑터를 사용하십시오.

| 알고리즘 | 태그 | 확장자 | 어댑터 |
|---|---|---|---|
| `Tar` | `tar` | `tar` | `TarFormat` |
| `Zip` | `zip` | `zip`, `jar` | 미구현. |
| `Ar` | `ar` | `a`, `ar` | 미구현. |
| `Cpio` | `cpio` | `cpio` | 미구현. |

`archive_algorithm_tag`와 `archive_algorithm_extensions`는 `&ArchiveAlgorithm`을 받으며 바이트를 검사하지 않고 선택된 형식을 식별합니다. 사용할 수 없는 어댑터는 `ArchiveError.UnsupportedAlgorithm(ArchiveAlgorithm)`를 반환합니다. 형식 오류는 `ArchiveError.Format(Text)`를, 지원되지 않는 엔트리는 `ArchiveError.InvalidEntry(Text)`를 사용합니다.

## 구현 참조 {#implementation-references}

- [Tar 소스 및 공개 API](https://github.com/verum-lang/verum/blob/main/core/archive/tar.vr)
- [범용 아카이브 어댑터](https://github.com/verum-lang/verum/blob/main/core/archive/mod.vr)
- [실행 가능한 아카이브 제어 테스트](https://github.com/verum-lang/verum/tree/main/core-tests/archive/tar)
