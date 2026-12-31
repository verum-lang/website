---
sidebar_position: 5
title: "아카이브 (archive)"
description: "USTAR/GNU/PAX tar 아카이브를 생성 및 검증하고(core.archive.tar), ArchiveEntry 및 TarEntry 뷰를 검사하며, 유계 엄격 읽기를 적용하고 core.compress와 조합합니다."
status: partial
status_detail: "USTAR/GNU/PAX tar 쓰기, 엄격한 유계 읽기, 범용 Archive/TarFormat 왕복 및 gzip 파이프라인 조합은 core-tests/archive/{tar,mod} 전반에서 인터프리터 커버리지를 갖추고 있습니다. 네이티브 AOT 동등성 및 zip/ar/cpio 형식은 계속 추적 중입니다."
locale: "ko"
canonicalId: "stdlib/archive"
canonicalSha256: "8e784b7f56b96964"
slug: "/ko/docs/stdlib/archive"
---

# `core.archive` — 파일 아카이브 패키징 {#core-archive-file-archive-packaging}

`core.archive`는 **Ring 4(language-services)** 수준에서 다중 파일 아카이브
패키징을 제공합니다. 패키징(`List<Entry> -> List<Byte>`)을 바이트 스트림
압축([`core.compress`](/ko/docs/stdlib/compress))과 분리하여, `core.archive.tar`가
비압축 tar 스트림을 읽고 쓰며 호출자가 gzip 또는 zstd 계층을 명시적으로 감싸거나
풀도록 설계되었습니다.

신뢰할 수 없는 아카이브를 읽을 때는 항상 명시적 `TarReadLimits`와 함께
`core.archive.tar.read_archive_strict`를 사용하십시오. 이 함수는 엔트리를
반환하기 전에 전체 프레이밍, 숫자 범위, 확장 헤더 및 0 패딩을 검증합니다.

## 모듈 구조 {#module-layout}

| 모듈 | 내보내기 |
| --- | --- |
| `core.archive` | `public module tar`, `Archive` 프로토콜, `ArchiveEntry`(및 게터), `ArchiveEntryKind`, `ArchiveAlgorithm`, `ArchiveError`, `TarFormat`, `tar_format`, `adapter_for`, `tar_entry_to_universal`, `universal_to_tar_entry`, `archive_algorithm_tag`, `archive_algorithm_extensions`, 범용 생성자(`entry_for_file`, `entry_for_directory`, `entry_for_symlink`), 접두사 없는 `TarEntry`/`EntryType`/`TarError`/`TarReadLimits`/`TarReadLimit`/`TarReadError` 재내보내기, 및 `core.archive.tar`의 `tar_` 접두사 함수 재내보내기(`tar_read_archive`, `tar_read_archive_strict`, `tar_write_archive` 및 엔트리 빌더). |
| `core.archive.tar` | `TarEntry`(및 게터), `EntryType`, `entry_type_byte`, `TarError`, `TarReadLimits`, `TarReadLimit`, `TarReadError`, `read_archive_strict`, `read_archive`, `write_archive`, `entry_for_file`, `entry_for_directory`, `entry_for_symlink`, `entry_for_symlink_with_mode`, `entry_for_hardlink`. |

## 아카이브 API 선택하기 {#choosing-an-archive-api}

| 요구 사항 | API | 안전성 / 경계 참고 사항 |
| --- | --- | --- |
| 신뢰할 수 없거나 외부에서 제공된 tar 아카이브 읽기 | `read_archive_strict(bytes, &limits)` | 엔트리를 반환하기 전에 명시적 `TarReadLimits`(입력 바이트, 엔트리 수, 콘텐츠, PAX 확장, 후행 패딩)를 강제함 |
| 신뢰할 수 있는 내부 tar 버퍼 읽기 | `read_archive(bytes)` | 사용자 지정 리소스 예산 조정 없이 사용하는 편의 디코더 |
| 이식 가능한 tar 아카이브 쓰기(긴 경로 포함) | `write_archive(&entries)` | 종료용 0 블록 두 개를 포함한 USTAR 헤더 출력; 경로가 155 + 100바이트를 초과하면 PAX 헤더를 자동으로 앞에 추가 |
| `.tar.gz` / `.tar.zst` 번들 생성 또는 풀기 | `core.archive.tar` + [`core.compress`](/ko/docs/stdlib/compress) (`Gzip` / `Zstd`) | 항상 압축 해제 출력을 먼저 제한한 뒤(`Gzip.decode_single` / `Zstd.decode`) 압축 해제된 바이트를 `read_archive_strict`로 전달 |
| 형식에 독립적인 아카이브 파이프라인 작성 | `Archive` 프로토콜 + `TarFormat` / `adapter_for` | 범용 `ArchiveEntry`, `ArchiveEntryKind` 및 `ArchiveAlgorithm` 추상화 사용 |

## 빠른 시작: tar 아카이브 생성 및 엄격 검증 {#quick-start}

이 완전한 프로그램은 하나의 바이너리 엔트리를 포함하는 tar 아카이브를 생성하고
명시적 `TarReadLimits`로 검증합니다(`verum run --tier interpret`로 실행):

```verum
mount core.archive.tar.{
    TarEntry, TarReadLimits, entry_for_file, read_archive_strict, write_archive,
};

fn main() {
    let content: List<Byte> = [0_u8, 65_u8, 255_u8];
    let entries: List<TarEntry> = [entry_for_file("payload.bin", content, 0o644, 0)];
    let bytes = write_archive(&entries).unwrap();

    let limits = TarReadLimits {
        max_input_bytes: 4096,
        max_entries: 1,
        max_entry_bytes: 3,
        max_total_content_bytes: 3,
        max_extensions: 0,
        max_extension_bytes: 0,
        max_text_bytes: 64,
        max_trailing_padding_bytes: 0,
    };
    let decoded = read_archive_strict(bytes.as_slice(), &limits).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].path(), "payload.bin");
    assert_eq(decoded[0].content()[2], 255_u8);
    print("archive verified");
}
```

## `core.archive`와 `core.compress` 조합 (`.tar.gz` / `.tar.zst`) {#composing-core-archive-with-core-compress-tar-gz-tar-zst}

`core.archive`는 의도적으로 압축을 직교적으로 유지합니다. `.tar.gz` 번들을
생성하고 안전하게 풀려면, 쓸 때는 `core.compress.mod_gzip.Gzip.encode`로 tar
바이트를 인코딩하고, 읽을 때는 유계 `Gzip.decode_single`로 디코딩한 뒤 압축이
풀린 바이트를 `read_archive_strict`로 전달하십시오:

```verum
mount core.archive.tar.{
    TarEntry, TarReadError, TarReadLimits, entry_for_file,
    read_archive_strict, write_archive,
};
mount core.compress.mod_gzip.Gzip;

fn pack_tar_gz(entries: &List<TarEntry>) -> List<Byte> {
    let tar_bytes = write_archive(entries).unwrap();
    let mut gz_out: List<Byte> = List.new();
    let _ = Gzip.encode(tar_bytes.as_slice(), 6, &mut gz_out).unwrap();
    gz_out
}

fn unpack_tar_gz(
    gz_bytes: &[Byte],
    max_uncompressed: Int,
    limits: &TarReadLimits,
) -> Result<List<TarEntry>, TarReadError> {
    let mut tar_bytes: List<Byte> = List.new();
    let _ = Gzip.decode_single(gz_bytes, max_uncompressed, &mut tar_bytes).unwrap();
    read_archive_strict(tar_bytes.as_slice(), limits)
}
```

동일한 2단계 제한 규율로 `.tar.zst` 번들을 생성하고 검증하려면
`Gzip.encode` / `Gzip.decode_single`을 `core.compress.mod_zstd.Zstd.encode` /
`Zstd.decode`로 교체하십시오.

## `core.archive.tar` — Tar 엔트리, 타입 및 쓰기 {#core-archive-tar-tar-entries-types-and-writing}

### `TarEntry` 필드 및 차용 뷰 {#tarentry-borrowed-views}

`TarEntry`의 열 개 필드(`public path: Text`, `public mode: Int`, `public uid: Maybe<Int>`, `public gid: Maybe<Int>`, `public uname: Text`, `public gname: Text`, `public mtime: Int`, `public entry_type: EntryType`, `public content: List<Byte>`, `public size: Int`)는 모두 `public`이며, 호출자가 복사 없이 참조로 경로, 종류 및 바이너리 페이로드를 검사할 수 있도록 `TarEntry`는 차용 뷰 메서드도 제공합니다:

| 메서드 | 반환 타입 | 의미 |
| --- | --- | --- |
| `path()` | `&Text` | `/` 구분자를 사용하는 아카이브 경로 (검증되지 않음; 호출자가 디스크 추출 전 정규화/선별해야 함). |
| `entry_type()` | `&EntryType` | 일반 파일, 디렉터리, 심볼릭 링크/하드 링크(대상 `&Text` 포함) 또는 특수 tar 타입. |
| `content()` | `&List<Byte>` | 정확한 바이너리 페이로드 (일반 파일에 대해서만 비어 있지 않음). |
| `mode()` | `Int` | POSIX 모드 비트 (예: `0o644` 또는 `0o755`). |
| `mtime()` | `Int` | Unix 초 단위의 수정 시각. |

### `EntryType` 및 생성자 {#entrytype-and-constructors}

`EntryType`은 9가지 배리언트(`RegularFile`, `Directory`, `Symlink(Text)`,
`Hardlink(Text)`, `CharDevice`, `BlockDevice`, `Fifo`, `PaxExtendedHeader`,
`PaxGlobalHeader`)를 가지며 `entry_type_byte(&EntryType) -> Byte`를 통해 정규
USTAR typeflag ASCII 바이트(`'0'`, `'5'`, `'2'`, `'1'`, `'3'`, `'4'`, `'6'`,
`'x'`, `'g'`)로 매핑됩니다.

| 생성자 (`core.archive.tar`) | 시그니처 | 비고 |
| --- | --- | --- |
| `entry_for_file` | `(path: Text, content: List<Byte>, mode: Int, mtime: Int) -> TarEntry` | 일반 파일; `size = content.len()`, `uid/gid = Some(0)`을 설정합니다. |
| `entry_for_directory` | `(path: Text, mode: Int, mtime: Int) -> TarEntry` | 빈 콘텐츠를 가진 디렉터리 엔트리입니다. |
| `entry_for_symlink` | `(path: Text, target: Text, mtime: Int) -> TarEntry` | 관례적인 `0o777` 모드를 사용하는 심볼릭 링크입니다. |
| `entry_for_symlink_with_mode` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | 명시적 POSIX 모드를 보존하는 심볼릭 링크입니다. |
| `entry_for_hardlink` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | 파일시스템 접근 없이 `target`을 저장하는 하드 링크입니다. |

`write_archive(entries: &List<TarEntry>) -> Result<List<Byte>, TarError>`는
두 개의 512바이트 종단 0 블록과 함께 USTAR 헤더를 방출합니다. `/` 경계에서
155바이트 prefix와 100바이트 name으로 분할할 수 없는 경로에는 `path`를 담은
선행 로컬 PAX 확장 헤더가 자동으로 추가됩니다.

`TarError`(`Display`, `Debug`, `Clone`, `PartialEq`, `Eq`를 구현하는 9개 배리언트): `TruncatedArchive`,
`BadMagic`, `InvalidNumeric(Text)`, `InvalidChecksum`, `UnsupportedTypeflag(Byte)`,
`NameTooLong`, `PaxParseError(Text)`, `InvalidUtf8`, `UnexpectedEof`.

## 엄격한 전체 스트림 읽기 {#strict-complete-stream-reading}

`read_archive_strict(bytes: &[Byte], limits: &TarReadLimits) -> Result<List<TarEntry>, TarReadError>`는
엔트리를 반환하기 전에 명시적 프로필과 리소스 예산에 대해 전체 비압축 tar 버퍼를
검증합니다.

**허용되는 프로필:**

- 검증된 체크섬과 음이 아닌 8진수 또는 GNU 바이너리 숫자 필드를 갖춘 정확한 USTAR (`"ustar\000"`) 및 GNU (`"ustar  \0"`) 512바이트 헤더.
- 일반 파일(`'0'` / NUL), 디렉터리(`'5'`), 하드 링크(`'1'`) 및 심볼릭 링크(`'2'`).
- GNU 긴 경로(`'L'`) 및 긴 링크(`'K'`) 확장 (단일 NUL로 끝나야 하며 내부에 NUL을 포함할 수 없음).
- 엔트리당 최대 하나의 로컬 PAX 헤더(`'x'`), `path`, `linkpath`, `size`, `uid`, `gid`, `uname`, `gname` 및 정수 `mtime`으로 제한됨. PAX `size`는 확장 헤더 자체 본문이 아니라 엔트리의 페이로드 및 패딩을 제어합니다.

**거부되는 입력:**

- 전역 PAX(`'g'`), 희소(sparse) 파일, 문자/블록 장치, FIFO, 알 수 없는 typeflag 및 알 수 없는 PAX 키.
- 유효하지 않은 UTF-8 텍스트, 확장 내부의 임베딩된 NUL, 중복되거나 충돌하는 GNU/PAX 재정의, 고아 확장, 0이 아닌 페이로드를 가진 비-파일 엔트리, 음수 또는 소수점 숫자, 부호 비트가 설정된 GNU 바이너리 필드.
- 0이 아닌 페이로드 패딩, 누락되거나 고립된 0 종결자 블록, 0이 아니거나 블록 정렬되지 않은 후행 데이터.

### `TarReadLimits`, `TarReadLimit` 및 `TarReadError` {#tarreadlimits-tarreadlimit-and-tarreaderror}

`TarReadLimits`의 모든 필드는 공개이며 음이 아니어야 합니다(`0`은 해당 리소스를
금지하며, 빈 유효 아카이브조차 두 개의 0 종결자 블록을 위해 `max_input_bytes >= 1024`가
필요합니다). `TarReadLimits`는 `Default`(입력/총 콘텐츠 64 MiB, 엔트리/확장 10,000개,
단일 엔트리 16 MiB, 확장 바이트 1 MiB, 텍스트 4 KiB, 후행 패딩 10 KiB), `Clone`,
`PartialEq`, `Eq`, `Debug`를 구현합니다:

| `TarReadLimits` 필드 | 대응하는 `TarReadLimit` 배리언트 | 제어되는 예산 |
| --- | --- | --- |
| `max_input_bytes` | `InputBytes` | 전체 비압축 입력 버퍼 길이. |
| `max_entries` | `EntryCount` | 반환되는 엔트리 수 (확장 헤더 제외). |
| `max_entry_bytes` | `EntryBytes` | 반환되는 단일 엔트리의 페이로드 크기. |
| `max_total_content_bytes` | `TotalContentBytes` | 반환되는 모든 엔트리에 걸친 총 페이로드 바이트. |
| `max_extensions` | `ExtensionCount` | PAX / GNU 확장 헤더 수. |
| `max_extension_bytes` | `ExtensionBytes` | 모든 확장 헤더에 걸친 총 페이로드 바이트. |
| `max_text_bytes` | `TextBytes` | 디코딩된 경로, 링크 대상 또는 소유자 문자열의 바이트 길이. |
| `max_trailing_padding_bytes` | `TrailingPaddingBytes` | 필수 종료 블록 두 개 뒤에 허용되는 전체 0 블록의 바이트 수. |

`TarReadLimit`은 `Clone`, `PartialEq`, `Eq`를 구현합니다. `TarReadError`(`Display`,
`Debug`, `Clone`, `PartialEq`, `Eq`를 구현하는 11개 배리언트): `Format(TarError)`,
`InvalidLimits`, `LimitExceeded(TarReadLimit)`, `InvalidPadding`, `MissingTerminator`,
`InvalidTerminator`, `TrailingData`, `InvalidExtension(Text)`, `ConflictingExtension(Text)`,
`OrphanExtension`, `UnsupportedPaxKey(Text)`.

### 애플리케이션 수락 및 관대한 리더 {#application-admission-and-the-permissive-reader}

:::caution{title="엄격한 형식 검증이 곧 추출 안전성을 의미하지는 않습니다"}
`read_archive_strict`는 와이어 프레이밍과 리소스 상한만 검증합니다. 신뢰할 수
없는 아카이브를 디스크에 추출하기 전에, 애플리케이션은 독립적으로 절대 경로,
`..` 순회 구성 요소, 중복되거나 충돌하는 파일/디렉터리 경로, 원치 않는 심볼릭
링크 또는 하드 링크를 거부해야 하며, tar 파싱 전에 압축 해제 크기를 제한해야
합니다. Cog 배포 검사는 [소스 아카이브](/ko/docs/tooling/cog-packages#source-archive)를 참고하십시오.
:::

`read_archive(bytes: &[Byte]) -> Result<List<TarEntry>, TarError>`는 레거시의
관대한 프레이밍 동작(리소스 상한 없이 누락된 종료 블록과 전역 PAX 헤더 허용)을
유지합니다. `TarFormat.unpack`은 `read_archive`에 위임하므로, 엄격한 수락
검증이 필요할 때마다 `read_archive_strict`를 직접 호출하십시오.

## 범용 `Archive` 프로토콜 및 `ArchiveEntry` {#universal-archive-protocol-and-archiveentry}

`core.archive`는 `ArchiveEntry`와 `Archive` 프로토콜 위에 형식 중립 계층을
정의합니다:

```verum
public type Archive is protocol {
    fn algorithm(&self) -> ArchiveAlgorithm;
    fn pack(&self, entries: &List<ArchiveEntry>) -> Result<List<Byte>, ArchiveError>;
    fn unpack(&self, bytes: &[Byte]) -> Result<List<ArchiveEntry>, ArchiveError>;
};
```

### `ArchiveEntry` 접근자 및 생성자 {#archiveentry-accessors-and-constructors}

`ArchiveEntry`는 필드를 비공개로 저장하고 다섯 가지 읽기 전용 접근자를 노출합니다:

| 메서드 | 반환 타입 | 의미 |
| --- | --- | --- |
| `path()` | `&Text` | 아카이브 내부의 엔트리 경로. |
| `mode()` | `Int` | POSIX 모드 비트 (예: `0o644`). |
| `mtime()` | `Int` | Unix 초 단위의 수정 시각 (미설정 시 `0`). |
| `kind()` | `&ArchiveEntryKind` | `ArchiveRegularFile`, `ArchiveDirectory`, `ArchiveSymlink(Text)` 또는 `ArchiveHardlink(Text)`. |
| `content()` | `&List<Byte>` | 파일 페이로드 바이트 (일반 파일에 대해서만 비어 있지 않음). |

`core.archive.{entry_for_file, entry_for_directory, entry_for_symlink}`로 범용
엔트리를 생성하십시오(루트는 tar 전용 생성자도 `tar_entry_for_file`,
`tar_entry_for_directory`, `tar_entry_for_symlink`, `tar_entry_for_symlink_with_mode`,
`tar_entry_for_hardlink`, `tar_read_archive` 및 `tar_write_archive`로 재내보내기합니다).

### 범용 `Archive` 활용 예제 {#universal-archive-worked-example}

```verum
mount core.archive.{
    Archive, ArchiveEntry, ArchiveEntryKind, ArchiveError,
    entry_for_directory, entry_for_file, tar_format,
};

fn roundtrip_universal() -> Result<(), ArchiveError> {
    let entries: List<ArchiveEntry> = [
        entry_for_directory("src", 0o755, 0),
        entry_for_file("src/main.vr", "fn main() {}".as_bytes().to_list(), 0o644, 0),
    ];

    let fmt = tar_format();
    let archive_bytes = fmt.pack(&entries)?;
    let decoded = fmt.unpack(archive_bytes.as_slice())?;

    assert_eq(decoded.len(), 2);
    assert_eq(*decoded[0].path(), "src");
    assert_eq(decoded[0].mode(), 0o755);
    assert(decoded[0].kind() is ArchiveEntryKind.ArchiveDirectory);
    assert_eq(*decoded[1].path(), "src/main.vr");
    assert_eq(decoded[1].mtime(), 0);
    assert(!decoded[1].content().is_empty());
    Result.Ok(())
}
```

### `TarEntry` ↔ `ArchiveEntry` 변환 {#tarentry-archiveentry-conversion}

| 함수 | 시그니처 | 비고 |
| --- | --- | --- |
| `tar_entry_to_universal` | `fn tar_entry_to_universal(t: &TarEntry) -> Result<ArchiveEntry, ArchiveError>` | 경로, 모드, mtime, 콘텐츠 및 지원되는 링크 대상을 보존합니다. 장치, FIFO 및 PAX 종류는 `ArchiveError.InvalidEntry`로 거부합니다. `uid`, `gid`, `uname` 및 `gname`은 버립니다. |
| `universal_to_tar_entry` | `fn universal_to_tar_entry(e: &ArchiveEntry) -> TarEntry` | 기본 소유자 메타데이터(`uid/gid = Some(0)`, 빈 `uname`/`gname`)로 `TarEntry`를 재구성합니다. |

### 알고리즘 디스패치 {#algorithm-dispatch}

`tar_format() -> TarFormat`은 `Archive`를 구현하는 구체 tar 어댑터를 생성합니다.
`adapter_for(a: ArchiveAlgorithm) -> Result<Heap<dyn Archive>, ArchiveError>`는
미구현 형식에 대해 `ArchiveError.UnsupportedAlgorithm`을 반환합니다. 동적
`Heap<dyn Archive>` 강제 변환은 엄격한 소스 검사에 실패할 수 있으므로
`tar_format()`을 직접 사용하는 것을 권장합니다.

| `ArchiveAlgorithm` | `archive_algorithm_tag` | `archive_algorithm_extensions` | 구체 어댑터 |
| --- | --- | --- | --- |
| `Tar` | `"tar"` | `["tar"]` | `TarFormat` |
| `Zip` | `"zip"` | `["zip", "jar"]` | 미구현 (`UnsupportedAlgorithm`) |
| `Ar` | `"ar"` | `["a", "ar"]` | 미구현 (`UnsupportedAlgorithm`) |
| `Cpio` | `"cpio"` | `["cpio"]` | 미구현 (`UnsupportedAlgorithm`) |

`ArchiveEntry`, `ArchiveEntryKind`, `ArchiveAlgorithm`, `ArchiveError`는 모두
`Clone`, `PartialEq`, `Eq`를 구현하며, `TarFormat`은 `Default`, `Clone`, `Debug`를
구현합니다. `ArchiveError`는 또한 `Display` 및 `Debug`를 구현합니다: `Format(Text)`,
`UnsupportedAlgorithm(ArchiveAlgorithm)`, `InvalidEntry(Text)`.

## 상태 {#status}

| 파일 | 상태 | 비고 |
| --- | --- | --- |
| `mod.vr` | **partial** | [core-tests/archive/mod](https://github.com/verum-lang/verum/tree/main/core-tests/archive/mod) — 범용 `Archive` 프로토콜, `TarFormat`, `ArchiveEntry`, 변환, `TarReadLimits.default()` 및 `.tar.gz` 조합이 인터프리터에서 커버됨. |
| `tar.vr` | **partial** | [core-tests/archive/tar](https://github.com/verum-lang/verum/tree/main/core-tests/archive/tar) — USTAR/GNU/PAX 라이터, 엄격한 유계 리더, 엔트리 뷰 및 오류 분류 체계가 인터프리터에서 커버됨. |

## 참고 항목 {#see-also}

- [`core.compress`](/ko/docs/stdlib/compress) — 아카이브 스트림과 조합하는 gzip, Brotli, Zstd 및 LZ4 코덱.
- [`core.encoding`](/ko/docs/stdlib/encoding) — 구조화된 데이터 직렬화 형식.
- [`core.io`](/ko/docs/stdlib/io) — 바이트 스트림 I/O 프리미티브.
- [Cog 소스 아카이브](/ko/docs/tooling/cog-packages#source-archive) — 패키지 아카이브 레이아웃 및 매니페스트 검사.
