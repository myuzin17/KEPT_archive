<div align="center">
  <img src="docs/assets/kept-banner.svg" alt="KEPT — Personal Digital Archive" width="100%" />
  <h3>흩어진 정보와 취향을, 나만의 기록으로.</h3>
  <p>링크 하나로 수집하고, AI로 정리하고, 필요할 때 다시 꺼내 보는 개인 디지털 아카이브</p>
  <p><a href="#프로젝트-소개">프로젝트 소개</a> · <a href="#서비스-미리보기">디자인</a> · <a href="#기술적-도전">기술적 도전</a> · <a href="#개발-현황">개발 현황</a></p>
  <img alt="Vanilla JavaScript" src="https://img.shields.io/badge/Vanilla%20JS-F7DF1E?style=flat-square&logo=javascript&logoColor=black" />
  <img alt="Gemini" src="https://img.shields.io/badge/Gemini-AI-8E75B2?style=flat-square&logo=googlegemini&logoColor=white" />
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-PostgreSQL-3ECF8E?style=flat-square&logo=supabase&logoColor=white" />
  <img alt="Vercel" src="https://img.shields.io/badge/Vercel-000000?style=flat-square&logo=vercel&logoColor=white" />
  <p><sub>KEPT의 목표 기술 구성 · 최신 운영 코드 검증 전</sub></p>
</div>

---

## 목차

- [프로젝트 소개](#프로젝트-소개)
- [서비스 미리보기](#서비스-미리보기)
- [핵심 기능](#핵심-기능)
- [페이지별 기능](#페이지별-기능)
- [기술적 도전](#기술적-도전)
- [시스템 아키텍처](#시스템-아키텍처)
- [기술 스택](#기술-스택)
- [데이터 구조 및 보안](#데이터-구조-및-보안)
- [개발 현황](#개발-현황)
- [실행 및 배포](#실행-및-배포)
- [개발 로드맵](#개발-로드맵)

## 프로젝트 소개

> 저장한 링크가 늘어날수록, 다시 찾는 일은 더 어려워집니다.
>
> **KEPT는 저장하는 데서 끝나지 않고, 정보와 취향을 다시 발견할 수 있도록 돕는 개인 기록 보관소입니다.**

YouTube, Instagram, 블로그 등에서 유용한 콘텐츠를 발견해 저장해도 플랫폼마다 기록이 흩어지고, 저장한 이유를 잊거나 영상을 다시 봐야 하는 불편이 생깁니다. 원본에 더 이상 접근할 수 없을 때는 그 내용마저 잃을 수 있습니다.

KEPT는 링크를 한 곳에 모으고, 가능한 원본 정보를 Gemini로 분석하여 요약·태그·기록으로 정리하는 경험을 목표로 합니다. 단순한 북마크 목록 대신 실제 문서 보관소와 이미지 아카이브를 결합하여 수집과 열람 과정 자체에 즐거움을 더하고자 합니다.

| 기존의 불편 | KEPT가 지향하는 경험 |
| --- | --- |
| 여러 플랫폼에 분산된 저장 목록 | 하나의 개인 보관함에서 통합 탐색 |
| 원본을 다시 읽거나 재생해야 내용을 알 수 있음 | AI 요약과 핵심 정보, 영상 구간별 정리 |
| 링크 등록 때마다 제목·분류 입력 | 링크 먼저 저장, 필요한 정보는 이후 분석 |
| 저장 이유나 개인적 맥락을 잊음 | 개인 메모, 태그, 컬렉션, 즐겨찾기 |
| 원본 삭제 또는 분석 실패로 정보 유실 | 이미 보존한 요약과 메모 및 링크 유지 |

초기 대상은 개인 사용자 1명이며, PC와 모바일에서 동일한 보관함을 이용하는 것을 목표로 합니다. 공개 SNS, 다중 사용자 협업 및 무단 원본 다운로드는 초기 범위가 아닙니다.

## 서비스 미리보기

<div align="center">
  <img src="docs/assets/archive-concept.jpg" width="100%" alt="문서 선반, 기록물 상세 및 ARCHIVED 도장으로 구성한 초기 디자인 시안" />
  <p><sub>초기 UI 디자인 시안 · Personal Archive(가칭) 단계의 화면으로, 현재 운영 화면은 아닙니다.</sub></p>
</div>

### Digital Filing Archive × Interactive Visual Archive

실제 기록 보관소의 세로 문서 파일, 고유 번호, 종이, 라벨, 도장을 현대적인 에디토리얼 UI로 재해석합니다. 콘텐츠 자체가 화면의 주인공이 되도록 하고 과도한 대시보드 장식은 덜어냅니다.

| View | 디자인 및 사용 목적 | 인터랙션 설계 |
| --- | --- | --- |
| **File** | 세로 문서 파일이 선반에 꽂힌 기본 화면 | 호버 시 파일이 앞으로 나오고 클릭 시 기록 열람 |
| **Visual** | 썸네일 중심 자유로운 콜라주 | 이미지 강조·확대, 검색 결과 재배치 |
| **Gallery** | 정돈된 이미지 그리드 | 제목·출처·상태 중심으로 빠르게 탐색 |
| **Index** | 메타데이터 중심 기록 목록 | 번호·제목·출처·태그·날짜 확인 및 정렬 |

네 가지 View는 별개의 저장소가 아니라 같은 데이터의 표현 방식입니다. 보기 방식을 바꿔도 검색 및 필터 조건을 유지하는 것을 목표로 합니다.

## 핵심 기능

### 01. 링크 하나로 수집 — Bookmark / AI Archive

- **Bookmark:** AI 호출 없이 링크를 저장하고 나중에 분석을 요청합니다.
- **AI Archive:** 링크 저장 후 요약·핵심 정보·태그 등의 AI 분석을 요청합니다.
- 북마크를 아카이브로 전환할 때 새 기록을 만들지 않고 기존 기록 ID, 저장일, 메모, 즐겨찾기, 컬렉션을 유지하는 설계입니다.

### 02. Gemini 기반 콘텐츠 분석

YouTube 영상과 Shorts의 요약, 핵심 내용, 구간별 정리 및 원본 시간 이동을 우선 지원 대상으로 합니다. Instagram 및 일반 웹은 링크 저장을 기본으로 하고, 자동 분석은 실제로 확보 가능한 공개 정보와 플랫폼 정책을 검증한 후 확장합니다.

AI 생성 요약과 사용자의 개인 메모를 구분하며, 접근 불가하거나 일부 정보만 분석한 경우 분석 범위를 명확히 표시합니다.

### 03. 통합 검색과 컬렉션

제목, 요약, 태그, 메모, 작성자, 컬렉션을 검색 대상으로 설계합니다. 플랫폼·저장 유형·분석 상태·즐겨찾기 등의 필터 및 정렬을 활용해 필요한 기록을 빠르게 찾습니다.

### 04. 기록물 열람과 재발견

원본 링크, 미리보기, 요약, 핵심 정보, 영상 구간, 키워드와 개인 메모를 한 기록물에서 열람합니다. 원본이 삭제되거나 접근이 막혀도 이미 저장한 기록은 유지합니다. 원본 영상이나 게시물 전체를 영구 보관하는 서비스는 아닙니다.

## 페이지별 기능

아래는 KEPT 기획서의 목표 화면 구성입니다.

| 화면 | 주요 기능 |
| --- | --- |
| Home / All records | 전체 보관함, 통합 검색, 네 가지 View, 필터 및 최근 기록 |
| Bookmarks | 링크 중심 기록, AI 아카이브 전환 |
| Archive | AI 분석 요청·진행·완료·실패 상태, 요약 및 태그 |
| Collections | 주제별 컬렉션 관리 및 기록 열람 |
| Favorites / Inbox | 즐겨찾기와 미분류 기록 확인 |
| Record Detail | 원본, 요약, 영상 구간, 태그, 메모, 편집, 재분석 |
| Settings | 계정, 보기 설정, AI 사용량, 백업·복원 |

## 기술적 도전

> 아래는 기존 유튜브 보관함 코드에서 확인한 접근과 KEPT 확장 설계를 구분하여 작성했습니다. 실제 운영 환경에서의 성능 및 안정성 검증 결과는 아직 확인되지 않았습니다.

### 01. AI 응답을 기다리지 않는 링크 저장

**Problem** — 분석 후에만 저장하는 방식은 긴 영상 분석이나 API 오류가 발생할 때 링크 자체를 잃거나 사용자를 기다리게 할 수 있습니다.

**Approach (KEPT 설계)** — 콘텐츠 레코드와 분석 작업을 먼저 영구 저장하고, AI 분석은 별도 작업 실행기로 분리합니다. 브라우저 종료나 작업 중단 이후에도 작업 상태와 재시도 정보가 유지되어야 합니다. 구체적인 실행기와 재시도 정책은 기술 검증 후 확정합니다.

```mermaid
flowchart LR
    A[링크 입력] --> B[검증 및 중복 확인]
    B --> C[콘텐츠 저장]
    C --> D{저장 유형}
    D -->|북마크| E[저장 완료]
    D -->|AI 아카이브| F[영구 분석 작업]
    F --> G[Gemini 분석]
    G -->|성공| H[요약 및 태그 저장]
    G -->|실패 또는 부분 분석| I[링크 유지 및 재시도 안내]
```

### 02. 중복 기록 없이 저장 유형 전환

**Problem** — 동일 영상의 URL 형식이 다르거나 북마크를 AI 아카이브로 전환할 때 같은 기록이 여러 개 생길 수 있습니다.

**Approach** — 초기 코드의 YouTube 링크 파싱과 중복 검사 방식을 활용할 수 있습니다. KEPT에서는 플랫폼별 정규화 URL 또는 콘텐츠 ID를 사용하고 사용자별 고유 제약으로 중복을 방지하도록 설계합니다. 기존 기록의 ID와 사용자 입력을 유지한 채 저장 유형만 전환합니다.

### 03. 네 가지 View와 하나의 검색 결과

**Problem** — 보관함을 표현하는 방식마다 상태를 따로 관리하면 보기 전환 시 검색어와 필터가 초기화되거나 결과가 달라질 수 있습니다.

**Approach (KEPT 설계)** — 공통 검색·필터 결과를 기준으로 File, Visual, Gallery, Index를 렌더링합니다. 애니메이션은 표현 계층에만 적용하고 데이터 저장 성공이나 검색 동작과 분리합니다. 대량 기록에서는 지연 로딩 및 페이지 단위 조회를 검토합니다.

### 04. 플랫폼별 AI 분석 한계와 기록 보존

**Problem** — 영상 임베드 가능 여부와 AI가 실제 원본 내용을 확보할 수 있는지는 다르며, 비공개 콘텐츠·API 한도·삭제 등의 제약이 존재합니다.

**Approach** — 초기 버전은 YouTube 링크 파싱, Gemini 구조화 요약, 원본 열기 기능을 분리합니다. 확장 설계에서는 분석 범위 및 상태를 저장하고, 실패하거나 재분석하더라도 기존 정상 요약과 사용자 메모를 보존합니다. Instagram 및 웹 분석은 허용된 접근 방식만 이용합니다.

### 05. 화면과 핵심 로직 분리

**Problem** — UI를 변경할 때 링크 파싱, 분석, DB 처리까지 다시 작성하면 유지보수 부담이 커집니다.

**Approach (초기 코드)** — `yt-archive`는 Streamlit 화면을 `app/`에, YouTube·Gemini·DB·저장소 로직을 `core/`에 분리합니다. `core`의 Streamlit 의존성을 제한하는 테스트 파일도 포함되어 있습니다. KEPT 전환 시에는 이 구조를 재사용할 수 있는지 검토합니다.

## 시스템 아키텍처

### KEPT 목표 아키텍처

```mermaid
flowchart TD
    U[PC · 모바일] --> V[Vercel / HTML CSS Vanilla JS]
    G[GitHub] --> V
    V --> A[인증 계층 / Supabase Auth 제안]
    V --> B[API / FastAPI 제안]
    A --> B
    B --> DB[(Supabase PostgreSQL)]
    B --> Q[영구 분석 작업]
    Q --> W[분석 실행기 / 선정 예정]
    W --> S[YouTube 및 허용된 공개 원본]
    W --> AI[Gemini API]
    W --> DB
```

링크 저장과 장시간 분석 실행을 분리하는 목표 구조입니다. FastAPI, 인증 방식, 실행기 및 실제 배포 경계는 검증 후 확정하며 Vercel 요청 하나가 장시간 분석을 계속 실행한다고 가정하지 않습니다.

## 기술 스택

| 구분 | 초기 유튜브 보관함 코드 | KEPT 목표 구성 |
| --- | --- | --- |
| Frontend | Streamlit | HTML · CSS · Vanilla JavaScript |
| AI | Gemini API | Gemini API |
| Database | Neon PostgreSQL / SQLAlchemy | Supabase PostgreSQL |
| Backend | Python `core/` | Python · FastAPI 검토 |
| Authentication | 앱 비밀번호 게이트 | Supabase Auth 검토 |
| Deployment | Streamlit Community Cloud (초기 안내) | GitHub · Vercel |
| Storage | 초기 스키마 기반 기록 저장 | Supabase Storage 검토 (첨부 확장) |

## 데이터 구조 및 보안

KEPT의 논리 데이터 모델은 콘텐츠, 분석 이력, 분석 작업, 컬렉션, 태그 및 연결 관계를 구분합니다. 이는 신규 설계이며 실제 운영 스키마 검증 결과는 아닙니다.

```mermaid
erDiagram
    CONTENTS ||--o{ ANALYSES : has
    CONTENTS ||--o{ ANALYSIS_JOBS : requests
    CONTENTS ||--o{ CONTENT_COLLECTIONS : belongs
    COLLECTIONS ||--o{ CONTENT_COLLECTIONS : groups
    CONTENTS ||--o{ CONTENT_TAGS : tagged
    TAGS ||--o{ CONTENT_TAGS : labels
```

- AI API 키와 서버 자격 증명은 서버 환경변수로 관리하며 클라이언트·README·Git에 포함하지 않습니다.
- 사용자 인증과 RLS, 서버 요청 검증으로 개인 기록에 대한 접근을 제한하도록 설계합니다.
- 외부 URL 처리 시 접근 제한 우회 금지, SSRF 및 XSS 방지, AI 호출 제한을 고려합니다.
- 링크 저장 실패와 AI 분석 실패를 구분하고 기존 기록을 보호합니다.
- 데이터 이전 및 스키마 변경 전 백업, JSON 내보내기 및 복원 검증을 계획합니다.

## 개발 현황

| 기능 | 확인한 상태 |
| --- | --- |
| YouTube 링크 파싱·중복 확인 | 초기 코드 포함 |
| Gemini 구조화 요약 및 구간별 내용 | 초기 코드 포함 |
| 영상 보기·메모·카테고리·검색·내보내기 | 초기 Streamlit 코드 포함 |
| 화면과 핵심 로직 분리·테스트 코드 | 초기 ZIP에서 확인 |
| 링크 선저장 및 영구 비동기 분석 | KEPT 기획 확정 방향, 운영 구현 미확인 |
| 북마크 / AI 아카이브 통합 관리 | KEPT 기획 확정 방향, 운영 구현 미확인 |
| File / Visual / Gallery / Index | KEPT 기획 및 디자인, 운영 구현 미확인 |
| Supabase · Vercel 전환 | 목표 스택 확정, 최신 운영 코드 및 배포 미확인 |
| Instagram · 웹 자동 분석 | 플랫폼별 기술 검증 예정 |

**작성 기준:** `personal_archive_PRD_v1.0.md`(2026-12-01), 초기 `yt-archive.zip`(2026-11-30), 초기 문서 보관소 디자인 시안. 최신 KEPT 저장소와 실제 운영 URL은 이 자료에서 확인할 수 없으므로 배포 링크·최신 실행 명령 및 테스트 통과 여부를 임의로 기재하지 않았습니다.

## 실행 및 배포

<details>
<summary><b>초기 유튜브 보관함(Streamlit) 실행 방법</b></summary>

아래는 초기 `yt-archive` 코드에 해당하는 실행 방법입니다. 현재 KEPT의 최종 Vanilla JS 프로젝트 실행 방법은 아닙니다.

```bash
python -m pip install -r requirements.txt
```

Windows PowerShell:

```powershell
Copy-Item .streamlit/secrets.toml.example .streamlit/secrets.toml
```

macOS / Linux:

```bash
cp .streamlit/secrets.toml.example .streamlit/secrets.toml
```

예제 파일을 참고하여 Gemini API 키, 이용 가능한 모델, Neon 연결 문자열 및 앱 비밀번호를 설정한 뒤 실행합니다. 실제 `secrets.toml`은 Git에 올리지 않습니다.

```bash
streamlit run streamlit_app.py
pytest
```

`pytest`는 초기 테스트 실행 명령이며 이 README 작성 과정에서 실제 테스트를 실행한 결과는 아닙니다.

</details>

### KEPT 배포 방향

GitHub와 Vercel을 연결하고 Supabase 데이터베이스를 사용하는 방향입니다. 최신 프로젝트의 파일 구조, 환경변수 이름, SQL 마이그레이션 및 AI 작업 실행 방식이 확인된 후 실제 실행 및 배포 절차를 업데이트합니다.

## 개발 로드맵

- [ ] **기술 검증:** 기존 로직 재사용, Supabase 인증·스키마, Vercel 및 영구 작업 실행기 확인
- [ ] **MVP:** 링크 선저장, 북마크·아카이브, YouTube AI, 통합 검색, 상세, 컬렉션, File/Index
- [ ] **첫 정식 버전:** Visual/Gallery, 네 가지 View, 파일 삽입·펼침·도장, 반응형, JSON 내보내기
- [ ] **플랫폼 확장:** 검증된 Instagram·웹 분석, 맞춤 요약, 첨부, 일괄 등록 및 복원
- [ ] **지식 활용:** 의미 기반 검색, 기록 기반 질문·답변, 관련 콘텐츠 추천, 재발견

체크박스는 기획서의 검증 목표이며 최신 운영 구현 여부를 확인한 결과가 아닙니다.

---

<div align="center">
  <strong>KEPT.</strong><br/>
  <sub>Collect what matters. Keep it close.</sub>
</div>
