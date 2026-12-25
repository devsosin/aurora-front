# aurora-front

Aurora 의 웹 화면입니다. 여행자가 테마를 고르고, 어디를 왜 가는지 읽고, 빨리 정하도록 돕습니다. 데이터는 모두 `aurora-back` API 에서 옵니다.

## 지금 되는 것

| 주소                      | 화면                                                                                         |
| ------------------------- | -------------------------------------------------------------------------------------------- |
| `/city/타이베이`          | 테마 고르기, 보기 탭(추천, 첫 방문, 부모님과 등 API 가 연 것만), 장소 이름 검색, 목록과 지도 |
| `/city/타이베이/place/73` | 가는 이유, 주의할 점, 누구와 갔는지, 다녀온 글, 가까운 곳, 네이버 검색 링크                  |
| `/cities`                 | 도시 고르기                                                                                  |

고른 것은 URL 에 남아 그대로 공유할 수 있습니다. 예: `/city/타이베이?theme=food,night&view=parents`, `/city/타이베이?q=101`

- `theme`: `sights`, `food`, `night`, `nature`, `cafe`, `shopping`, `culture`, `activity`, `rest`. 여러 개면 **하나라도 맞는 곳**을 많이 맞는 순서로 보여 줍니다(API 규칙). API 이름과의 짝은 `src/lib/themes.ts` 에 있습니다.
- 고른 목록에 그 테마가 없으면 다음 page(글 하나에만 테마가 나온 곳)를 대신 보여 주고 그렇다고 알립니다.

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

서로 상관없는 검사라 동시에 돕니다. CI 는 PR 마다 `scripts/verify.sh` 를 실행합니다. 테스트는 직접 만든 작은 fixture 만 쓰고 네트워크에 나가지 않습니다. jsdom 에는 WebGL 이 없어서 지도 자체는 테스트하지 않습니다. 지도를 고치면 브라우저에서 직접 확인하세요.

## 구조

| 폴더                                   | 내용                                           |
| -------------------------------------- | ---------------------------------------------- |
| `src/app/`                             | 틀(header, panel, 지도 자리), router           |
| `src/features/city/`, `place/`, `map/` | 화면별 기능. 서로 import 하지 않습니다         |
| `src/components/`                      | 함께 쓰는 UI, 목록과 지도를 잇는 `mapStage.ts` |
| `src/lib/`                             | API client 와 타입, 테마, URL 규칙, 문구       |

- 서버 데이터는 TanStack Query, 화면 상태는 URL 에 둡니다.
- 장소 상세 API 는 두 가지입니다. `reasonCount` 가 있으면 `/reasons` 로 나눠 받고, 없으면(배포 전 서버) 이유가 한꺼번에 온 것으로 보고 화면에서 나눕니다.
- API 에 주의 항목이 따로 없어서, 서버가 순서를 정할 때 쓰는 규칙(`비추천`, `추천하지`)에 맞고 동행이 적힌 이유를 주의로 보여 줍니다.

## 지도와 사진

- 지도는 MapLibre GL 과 [OpenFreeMap](https://openfreemap.org) 입니다. 출처 표시를 지우지 마세요. Google Maps 는 비용 때문에 쓰지 않습니다.
- `public/photos/` 는 Wikimedia Commons 의 자유 라이선스 사진이고, 작가·라이선스·원본 주소는 `src/components/photos.json` 에 있습니다. 장소 화면에 함께 보여 줍니다. 블로그, 네이버, Google 사진은 쓰지 않습니다.
- 이 저장소는 공개입니다. 수집한 데이터와 키를 넣지 마세요.
