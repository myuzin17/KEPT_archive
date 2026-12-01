# KEPT

KEPT는 유튜브, 인스타그램, 웹 링크를 붙여 넣으면 바로 보관하고, Gemini가 뒤에서 요약, 핵심 구간, 태그를 만들어 주는 개인 기록 보관소.
선반에 꽂힌 문서 폴더(File), 콜라주(Visual), 갤러리(Gallery), 장부(Index) 네 가지 방식으로 같은 기록을 탐색한다.

- 화면: HTML, CSS, 순수 JavaScript (프레임워크 없음)
- 서버: Vercel 서버 함수 (`api/`, Node.js)
- 데이터와 로그인: Supabase (Postgres, Auth, 행 단위 보안)
- AI: Gemini API (유튜브 주소를 직접 분석, 웹은 본문 텍스트를 분석)

로그인 화면은 없다. 링크를 처음 연 브라우저마다 Supabase 익명 사용자가 만들어지고, 그 브라우저에 연결된 **개인 보관함**이 생긴다. 다른 사람에게 링크를 보내면 각자 자기 보관함을 쓰고, 서로의 기록은 보이지 않는다.
푸터의 **예시 보관함 구경하기**를 누르면 예시 기록 36건으로 모든 기능을 써 볼 수 있다. 예시 보관함은 Gemini를 부르지 않고, 바꾼 내용은 그 브라우저에만 남는다.

## 설정 (처음 한 번)

### 1. Supabase
1. [supabase.com](https://supabase.com)에서 새 프로젝트를 만든다.
2. **SQL Editor**에 `schema.sql` 내용을 통째로 붙여 넣고 Run. (예전 schema.sql을 이미 실행했다면 `migrations/002_covers.sql`만 실행)
3. **Authentication → Sign In / Providers**: *Allow new users to sign up*과 *Allow anonymous sign-ins*를 켠다. 이메일 로그인 링크는 쓰지 않으므로 URL 설정은 필요 없다.
4. **Project Settings → API Keys**에서 Project URL, anon(publishable) 키, service_role(secret) 키를 확인한다.

### 2. Gemini
[Google AI Studio](https://aistudio.google.com/apikey)에서 API 키를 만든다. 기본 모델은 `gemini-3.6-flash`이고 `GEMINI_MODEL`로 바꿀 수 있다.

### 3. Vercel 배포
1. 이 폴더를 GitHub 저장소에 올린다. `.env`는 `.gitignore`에 있어 올라가지 않는다.
2. Vercel에서 **Add New → Project**로 저장소를 가져온다. Framework Preset은 **Other**, 나머지는 기본값.
3. **Environment Variables**에 아래 값을 넣고 Deploy.

| 이름 | 값 |
|---|---|
| `SUPABASE_URL` | Supabase Project URL |
| `SUPABASE_ANON_KEY` | anon(publishable) 키 |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role(secret) 키. 서버에서만 쓰인다 |
| `GEMINI_API_KEY` | Gemini API 키 |
| `CRON_SECRET` | 아무 긴 문자열 (하루 한 번 남은 작업을 확인하는 크론용) |
| `GEMINI_MODEL` | 선택 |

배포 주소로 들어가면 바로 빈 보관함이 열린다. 다른 사람에게는 Vercel **Domains**에 나오는 기본 주소(예: `kept-archive.vercel.app`)를 보낸다. 배포마다 생기는 긴 주소는 Vercel 로그인을 요구할 수 있다.

### 로컬에서 실행
```bash
npm install
npm i -g vercel
vercel link            # 처음 한 번
vercel env pull .env   # Vercel에 넣은 환경변수를 받아 온다 (또는 .env.example을 복사해 채운다)
vercel dev             # http://localhost:3000
```
`index.html`을 파일로 바로 열면 서버가 없어서 둘러보기 모드로만 동작한다.

### 테스트
```bash
npm test   # 링크 정규화, HTML 본문 추출, Gemini 응답 검증, 내부망 주소 차단
```

## 동작 방식

1. **링크 저장** `POST /api/contents`: 링크를 정규화해 중복을 확인하고(같은 영상의 다른 주소도 같은 기록), 제목과 썸네일을 가져와 바로 저장한다. 메타데이터를 못 가져와도 임시 제목으로 저장한다. 아카이브면 `analysis_jobs`에 작업을 남긴다.
2. **분석 실행** `/api/worker`: 화면이 저장 직후 부르고, 하루 한 번 크론도 부른다. 작업은 `claim_analysis_job()`으로 하나씩 잠그고 가져가서 중복 실행되지 않는다. 실행이 중간에 끊기면 임대 시간이 지난 뒤 다시 잡힌다.
3. **결과 반영**: 완전 분석은 `COMPLETED`(ARCHIVED 도장), 일부만 분석하면 `PARTIAL`과 분석 범위, 실패하면 `FAILED`와 사유. 일시적 오류(한도 초과 등)는 최대 3번까지 간격을 두고 다시 시도한다.
4. **보호 규칙**: 사용자가 직접 고친 제목, 요약, 태그는 재분석이 덮어쓰지 않는다. 재분석이 실패하면 기존 요약을 그대로 둔다. 화면은 분석 중인 기록만 4초마다 확인한다.
5. **읽기와 편집**: 브라우저가 Supabase에 직접 한다. 행 단위 보안 때문에 각 브라우저(익명 사용자)는 자기 기록만 보고 바꾼다. Gemini 키와 service_role 키는 서버에만 있다.

## 표지 이미지
기록의 표지는 다음 순서로 정해진다.
1. 직접 올린 이미지: 상세 화면의 **표지 이미지 올리기**, 캡처한 이미지 붙여 넣기(Ctrl+V), 왼쪽 면에 끌어 놓기
2. 원본 썸네일: 유튜브 썸네일, 웹 페이지의 대표 이미지
3. 기본 표지: 기록 번호로 만든 도형 그림

올린 이미지는 1280px 안으로 줄여 Supabase Storage의 `covers` 버킷에 저장한다. 버킷은 공개라 이미지 주소를 아는 사람은 이미지를 볼 수 있다. 올리기와 지우기는 본인 폴더만 가능하다. **원래 썸네일로**를 누르면 올린 이미지를 지우고 원래 표지로 돌아간다.

## 플랫폼별 분석 범위

| 출처 | 저장 | 분석 |
|---|---|---|
| YouTube, Shorts | 제목, 채널, 썸네일 | 공개 영상 전체를 Gemini가 직접 본다. 구간별 시작 시각을 누르면 그 시점부터 재생 |
| 웹 | 제목, 대표 이미지 | 공개된 본문 텍스트. 로그인이나 결제가 필요한 페이지는 우회하지 않고 실패로 안내 |
| Instagram | 링크, 가능한 공개 메타데이터 | 공개 캡션까지만 (`PARTIAL`). 영상 내용은 분석하지 않는다 |

## 알려진 한계
- 보관함은 브라우저에 연결된다. 브라우저 기록을 지우거나 다른 기기에서 열면 새 보관함이 생기니, 중요한 기록은 JSON으로 내보내 둔다.
- 분석 횟수 제한이 없어서, 링크를 받은 모든 사람의 분석이 소유자의 Gemini 키 한도를 함께 쓴다.
- Vercel 무료 플랜의 크론은 하루 한 번이라, 화면을 닫은 뒤 실패한 작업의 재시도는 다음 크론이나 다음 접속 때 이어진다.
- Gemini 무료 등급은 유튜브 영상 분석 시간이 하루 8시간으로 제한된다.
- 태그는 별도 표 대신 `contents.tags` 배열에 저장한다 (PRD의 tags 표는 다음 단계).
- 첨부 파일, 일괄 등록, 의미 검색은 PRD의 P1, P2 범위라 아직 없다.

## 폴더 구조
```
index.html, css/, js/          화면
  js/app.js                    보기 4종, 상세, 링크 추가, 필터
  js/store-demo.js             예시 보관함 (localStorage)
  js/store-live.js             내 보관함 (Supabase 익명 사용자, /api)
  js/data.js, js/covers.js     예시 기록, 썸네일이 없을 때의 기본 표지
api/                           Vercel 서버 함수 (config, contents, analyze, worker)
lib/                           서버 공용 코드 (링크, 메타데이터, SSRF 방지, Gemini, 작업 실행기)
schema.sql                     Supabase 표, 작업 큐, 행 단위 보안
tests/                         단위 테스트
```
