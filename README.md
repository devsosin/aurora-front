# aurora-front

오로라(Aurora)의 웹 화면입니다. 여행자가 테마를 고르고, 어디를 왜 가는지 읽고, 빨리 정하도록 돕습니다. 데이터는 모두 `aurora-back` API 에서 옵니다.

## 지금 되는 것

| 주소                      | 화면                                                                                         |
| ------------------------- | -------------------------------------------------------------------------------------------- |
| `/city/타이베이`          | 테마 고르기, 보기 탭(추천, 첫 방문, 부모님과 등 API 가 연 것만), 장소 이름 검색, 목록과 지도 |
| `/city/타이베이/place/73` | 가는 이유, 주의할 점, 누구와 갔는지, 다녀온 글, 가까운 곳, 네이버 검색 링크                  |
| `/city/타이베이/my-route` | 내 경로. 폭 1180px 부터는 모든 화면의 지도 위에 카드로 떠 있습니다                           |
| `/city/타이베이/routes`   | 다녀온 사람의 경로: 동행, 테마, 기간으로 거르기, 지도에서 보기, 이 경로로 시작               |
| `/city/타이베이/saved`    | 저장한 장소와 경로                                                                           |
| `/city/타이베이/check`    | AI 로 확인하기: 질문 만들기와 복사, 받은 답을 장소별 메모로 남기기                           |
| `/cities`                 | 도시 고르기                                                                                  |

고른 것은 URL 에 남아 그대로 공유할 수 있습니다. 예: `/city/타이베이?theme=food,night&view=parents`, `/city/타이베이?q=101`

- `theme`: `sights`, `food`, `night`, `nature`, `cafe`, `shopping`, `culture`, `activity`, `rest`. 여러 개면 **하나라도 맞는 곳**을, 많이 맞는 곳과 그 테마를 말한 사람이 많은 곳부터 보여 줍니다(API 규칙). API 이름과의 짝은 `src/lib/themes.ts` 에 있습니다.
- 고른 도시와 보기에 장소가 없는 테마는 숨깁니다(`picks` 의 `themes[].placeCount`). 이미 고른 테마는 보기를 바꿔 0곳이 되어도 남깁니다. `themes` 가 비었거나 없으면(배포 전 서버) 수를 모르는 것이라 모두 보여 주고, 목록의 순서도 말하지 않습니다.
- 고른 목록에 그 테마가 없으면 다음 page(글 하나에만 테마가 나온 곳)를 대신 보여 주고 그렇다고 알립니다.
- `with`, `topic`, `duration`: 다녀온 경로의 동행, 테마(하나), 기간. API 에 기간 조건이 없어서 기간은 받은 경로 안에서 거릅니다.

## 내 경로와 저장

로그인이 없으므로 모두 이 브라우저의 localStorage(`aurora-trips`)에 있습니다. 경로는 도시마다 하나입니다.

- 읽고 쓰는 곳은 `src/lib/trip/storage.ts` 하나입니다. 계정을 붙일 때는 이 파일의 세 함수(`loadTrips`, `saveTrips`, `watchTrips`)를 바꿉니다.
- 저장 형식에는 `version` 이 있습니다. 필드의 뜻을 바꾸면 버전을 올리고 이전 버전을 옮기는 코드를 `loadTrips` 에 넣으세요.
- 깨진 항목은 그것만 버립니다. 전체를 읽을 수 없으면 원본을 `aurora-trips-unread` 에 옮겨 두고 빈 상태로 시작합니다.
- 하루가 6곳을 넘거나 직선거리로 40km 를 넘으면 날을 나눠 보라고 알립니다(`src/lib/trip/days.ts`).
- 메모 번호는 질문을 복사할 때의 순서를 따릅니다. 복사한 뒤 순서를 바꿔도 답이 맞는 장소에 붙습니다.
- 앱이 AI 를 부르지 않습니다. 사용자가 질문을 복사해 자기 AI 에 붙여 넣습니다.

## 배포

Release 워크플로가 정적 파일을 GitHub Release 에 올리고, 서버가 받아서 바꿉니다. 절차, nginx 규칙, 되돌리기는 [DEPLOY.md](DEPLOY.md) 에 있습니다.

## 실행

Node 22.12 이상과 pnpm 이 필요합니다. 환경 변수는 없습니다.

```bash
pnpm install
pnpm dev      # http://localhost:5173
```

개발 서버는 `/v1` 을 운영 API(`https://aurora.sosin.biz`)로 넘기며 **GET 만** 통과합니다. 스크립트로 부를 때는 초당 1건을 넘기지 마세요.

## 검사

```bash
scripts/verify.sh --quick   # PR 마다: format, lint, type, origin/main 이후 바뀐 테스트
scripts/verify.sh           # 병합 전: 전체 테스트와 build 까지
```

서로 상관없는 검사라 동시에 돕니다. CI 는 PR 마다, 그리고 `main` 에 병합할 때 `scripts/verify.sh` 를 실행합니다. 테스트는 직접 만든 작은 fixture 만 쓰고 네트워크에 나가지 않습니다. jsdom 에는 WebGL 이 없어서 지도 자체는 테스트하지 않습니다. 지도를 고치면 브라우저에서 직접 확인하세요.

## 구조

| 폴더              | 내용                                                       |
| ----------------- | ---------------------------------------------------------- |
| `src/app/`        | 틀(header, panel, 지도 자리), router                       |
| `src/features/`   | 화면별 기능. 서로 import 하지 않습니다                     |
| `src/components/` | 함께 쓰는 UI, 목록과 지도를 잇는 `mapStage.ts`             |
| `src/lib/`        | API client 와 타입, 테마, URL 규칙, 문구, 내 경로(`trip/`) |

- 서버 데이터는 TanStack Query, 화면 상태는 URL 에 둡니다.
- 장소 상세 API 는 두 가지입니다. `reasonCount` 가 있으면 `/reasons` 로 나눠 받고, 없으면(배포 전 서버) 이유가 한꺼번에 온 것으로 보고 화면에서 나눕니다.
- API 에 주의 항목이 따로 없어서, 서버가 순서를 정할 때 쓰는 규칙(`비추천`, `추천하지`)에 맞고 동행이 적힌 이유를 주의로 보여 줍니다.

## 지도와 사진

- 지도는 MapLibre GL 과 [OpenFreeMap](https://openfreemap.org) 입니다. 출처 표시를 지우지 마세요. Google Maps 는 비용 때문에 쓰지 않습니다.
- 지도는 첫 목록을 받은 뒤에 불러옵니다(`src/app/useAfterList.ts`). WebGL 이 없거나 지도 파일을 못 받으면 지도 자리에 안내를 보여 주고 나머지는 그대로 동작합니다.
- 첫 화면은 도시 안의 장소에 맞춥니다. 멀리 떨어진 몇 곳(파리의 베르사유, 디즈니랜드)은 지도에 그대로 있지만 화면 밖에서 시작합니다. 기준은 `src/features/map/pins.ts` 의 `inFirstView` 에 있습니다.
- 사진은 `public/photos/<장소 ID>.webp`(800×600 을 덮는 크기, 장소 화면)와 `public/photos/small/<장소 ID>.webp`(짧은 변 240px, 목록과 핀)입니다.
- Wikimedia Commons 와 Flickr 의 CC0, public domain, CC BY, CC BY-SA 사진만 씁니다. 블로그, 네이버, Google, 공식 사이트, AI 사진은 쓰지 않습니다. 맞는 사진이 없으면 아이콘을 둡니다. 틀린 사진은 없는 것보다 나쁩니다.
- 작가, 라이선스, 원본 주소, 바꾼 내용은 `src/components/photoCredits.json` 에 있고 장소 화면을 열 때만 받습니다. 첫 화면은 사진이 있는 장소의 ID(`photoIds.json`)만 압니다. 두 파일은 아래 스크립트가 씁니다.
- 이 저장소는 공개입니다. 수집한 데이터와 키를 넣지 마세요.

### 사진 더하기

```bash
node scripts/photos.mjs places          # 먼저 보이는 장소를 운영 API 에서 모음(초당 1건)
# photos.local/queries.json 에 {"장소 ID": "Commons 카테고리 / ?검색어"} 를 적음
node scripts/photos.mjs search 방콕     # 후보 찾기. 도시를 빼면 전부
node scripts/photos.mjs sheet 방콕      # photos.local/sheets/ 에 후보를 모은 그림
# 보고 고른 번호를 photos.local/choices.json 에 {"장소 ID": 3} 으로 적음
node scripts/photos.mjs add             # 사진 두 크기와 출처를 저장
node scripts/photos.mjs done 방콕       # photos.local/done/ 에 쓰는 사진을 모은 그림
```

- `photos.local/` 은 git 에 올라가지 않습니다.
- 고를 때는 이름, 도시, 거리를 확인하고 Commons 파일 페이지의 설명과 저작물 안내(freedom of panorama)를 읽으세요. 한눈에 그곳의 분위기와 가는 이유가 보이는 사진을 고르세요. 북적이는 사람들은 좋고, 건물이나 간판만 깔끔하게 나온 사진은 피합니다. 야경이나 밤 분위기를 보러 가는 곳은 밤 사진, 낮에 보기 좋은 곳은 낮 사진을 씁니다. 사진이 예쁜 쪽이 아니라 방문한 사람들이 말한 이유(`/places/{id}/mentions`)로 정하세요. 알아볼 수 있는 사람의 얼굴을 크게 찍은 사진, 캐릭터나 작품이 주인공인 사진은 쓰지 않습니다.
- 후보에 없는 사진이나 일부만 쓸 사진은 `{"file": "File:….jpg", "crop": [왼쪽, 위, 폭, 높이]}` 로 적습니다. crop 은 전체를 1 로 본 비율입니다. Flickr 사진은 `file` 에 사진 페이지 주소를 적습니다. 맞는 사진이 없으면 `null` 로 적습니다.
