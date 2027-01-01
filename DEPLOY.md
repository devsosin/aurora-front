# 배포

화면은 정적 파일입니다. GitHub Actions 가 압축 파일을 GitHub Release 에 올리고, 서버가 받아서 바꿉니다. GitHub 에는 서버 접속 정보가 없고, 저장소가 공개라 서버에도 토큰이 필요 없습니다. `main` 에 병합해도 배포되지 않습니다.

서버의 현재 구성:

| 서버                                       | 컨테이너 `aurora-nginx-1` 안     |
| ------------------------------------------ | -------------------------------- |
| `/home/ubuntu/workspace/frontend` (폴더)   | `/usr/share/nginx/html`          |
| `/home/ubuntu/workspace/nginx.conf` (파일) | `/etc/nginx/conf.d/default.conf` |

**bind mount 는 이름이 아니라 처음 연결한 폴더와 파일(inode)을 계속 봅니다.** 폴더 이름을 바꾸거나 `nginx.conf` 를 새 파일로 갈아 끼우면, 컨테이너를 다시 시작할 때까지 예전 것이 보입니다. 아래 절차는 이 점을 이용합니다.

순서: [1. Release 만들기](#1-release-만들기) → [2. nginx 규칙](#2-nginx-규칙-처음-한-번)(처음 한 번) → [3. 받기](#3-받아서-확인하기) → [4. 바꾸기](#4-바꾸기). 문제가 있으면 [5. 되돌리기](#5-되돌리기). 설치한 앱과 오프라인 화면이 말썽이면 [6. service worker 끄기](#6-service-worker-끄기).

## 1. Release 만들기

`main` 에 있는 커밋만 됩니다. 워크플로가 그 커밋을 `scripts/verify.sh` 로 검사하고, 통과하면 빌드해서 올립니다. Actions → Release → Run workflow 에서 SHA 를 넣어도 같습니다.

```bash
gh workflow run release.yml -R devsosin/aurora-front -f sha=<커밋 SHA 40자>
```

`aurora-front-<SHA>` Release 에 `aurora-front-<SHA>.tar.gz` 와 `.sha256` 이 올라갑니다. 검사가 실패하면 아무것도 올라가지 않습니다. 이미 Release 가 있는 SHA 는 검사하지 않고 바로 실패합니다(올린 파일은 바꾸지 않습니다).

## 2. nginx 규칙 (처음 한 번)

예전 화면도 이 규칙에서 그대로 동작하므로 **화면보다 먼저** 적용합니다. 화면을 되돌려도 규칙은 되돌릴 필요가 없습니다.

먼저 컨테이너가 보는 설정과 서버의 파일이 같은지 확인하고 백업합니다. `diff` 가 무언가를 출력하면 멈추세요. 적용되지 않은 수정이 있다는 뜻이고, 다음에 컨테이너를 시작할 때 갑자기 적용됩니다.

```bash
cd /home/ubuntu/workspace
docker exec aurora-nginx-1 cat /etc/nginx/conf.d/default.conf | diff - nginx.conf && echo 같음
cp nginx.conf nginx.conf.bak-$(date +%Y%m%d-%H%M%S)
cp nginx.conf nginx.conf.new
```

`nginx.conf.new` 를 고칩니다. `listen 443` 이 있는 `server` 블록에서 지금의 `location / { … }` 를 지우고 그 자리에 아래를 넣습니다. **TLS 인증서(`ssl_…`), certbot(`/.well-known/acme-challenge/`), `/v1`, 80번 포트의 redirect 는 건드리지 않습니다.** 지우는 `location /` 안에 다른 설정(`add_header` 등)이 있으면 새 블록 네 개에 옮깁니다.

<!-- nginx-rules -->

```nginx
# 이름에 내용의 hash 가 있는 파일. 바뀌면 이름도 바뀌므로 1년 동안 저장한다. 없으면 404.
location /assets/ {
    root /usr/share/nginx/html;
    try_files $uri =404;
    expires 1y;
}
# 이름이 그대로인 사진
location /photos/ {
    root /usr/share/nginx/html;
    try_files $uri =404;
    expires 1d;
}
# 항상 서버에 새 버전이 있는지 묻는다(no-cache). 아래의 주소들도 여기로 온다.
location = /index.html {
    root /usr/share/nginx/html;
    expires -1;
}
# service worker 와 끄는 파일. 바꾸면 바로 보여야 한다.
location ~ ^/sw(-off)?\.js$ {
    root /usr/share/nginx/html;
    try_files $uri =404;
    expires -1;
}
# 화면의 주소(/city/…, /cities)는 파일이 아니므로 index.html 을 준다.
location / {
    root /usr/share/nginx/html;
    try_files $uri /index.html;
    expires 1h;
}
```

- `add_header Cache-Control` 대신 `expires` 를 쓰는 이유: `location` 에 `add_header` 가 하나라도 있으면 `server` 에 있는 `add_header`(지금의 HSTS)가 그 안에서 사라집니다.
- 예전 규칙은 없는 파일에도 `index.html` 을 200 으로 줬습니다. 새 규칙에서 `/assets/` 와 `/photos/` 의 없는 파일은 404 입니다.
- `sw` 블록은 나중에 더한 것입니다. **없어도 안전합니다.** 브라우저는 `sw.js` 를 확인할 때 저장해 둔 것을 쓰지 않습니다(`updateViaCache: 'none'`). 블록은 `sw.js` 가 없는 release 에서 `index.html` 대신 404 를 주고, 중간에 있는 cache 가 예전 파일을 주지 않게 합니다. 이미 규칙을 적용한 서버에는 이 블록만 같은 방법으로 더하세요.
- `manifest.json` 에는 규칙이 필요 없습니다. 이름이 `.json` 이라 nginx 기본 설정으로도 `application/json` 이고, `location /` 의 1시간이면 됩니다.
- JS 와 CSS 의 gzip 은 지금 서버에 켜져 있습니다. 그 줄이 `location /` 안에 있었다면 함께 옮기세요.

파일을 갈아 끼우지 말고 **내용만 덮어씁니다**(`cat >`). `mv` 나 일부 편집기의 저장은 새 inode 를 만들어서 컨테이너에 보이지 않습니다. 실행 중인 nginx 는 reload 전까지 이전 설정으로 동작합니다.

```bash
diff nginx.conf nginx.conf.new          # 바꾼 곳만 나오는지 확인
cat nginx.conf.new > nginx.conf
docker exec aurora-nginx-1 nginx -t && docker exec aurora-nginx-1 nginx -s reload
```

`nginx -t` 가 실패하면 reload 하지 않고 바로 되돌립니다.

```bash
cat nginx.conf.bak-<시각> > nginx.conf && docker exec aurora-nginx-1 nginx -t
```

reload 뒤 확인합니다.

```bash
curl -sI https://aurora.sosin.biz/ | grep -iE 'HTTP|cache-control|strict'                # 200, no-cache, HSTS 유지
curl -sI https://aurora.sosin.biz/assets/none.js | head -1                               # 404
curl -s -o /dev/null -w '%{http_code}\n' https://aurora.sosin.biz/v1/cities              # 200
curl -sI http://aurora.sosin.biz/ | head -1                                              # 301
```

## 3. 받아서 확인하기

운영 폴더는 아직 바뀌지 않습니다. 새 폴더에 풀기 때문에 예전 파일과 섞이지 않습니다.

```bash
cd /home/ubuntu/workspace
SHA=<커밋 SHA 40자>
NAME=aurora-front-$SHA
mkdir -p releases && cd releases
curl -fLO https://github.com/devsosin/aurora-front/releases/download/$NAME/$NAME.tar.gz
curl -fLO https://github.com/devsosin/aurora-front/releases/download/$NAME/$NAME.tar.gz.sha256
sha256sum -c $NAME.tar.gz.sha256 && tar -xzf $NAME.tar.gz && chmod -R a+rX $NAME && cat $NAME/release.txt
```

`OK` 와 SHA 가 나와야 합니다. 체크섬이 다르면 압축을 풀지 않습니다. 두 파일을 지우고 다시 받으세요.

## 4. 바꾸기

같은 터미널에서 이어서 합니다. 앞의 두 줄이 모두 통과해야 바꿉니다. 재시작하면 nginx 가 설정을 처음부터 다시 읽기 때문입니다.

```bash
cd /home/ubuntu/workspace
docker exec aurora-nginx-1 cat /etc/nginx/conf.d/default.conf | diff - nginx.conf && echo 같음
docker exec aurora-nginx-1 nginx -t

NOW=$(date +%Y%m%d-%H%M%S)
[ -f "releases/$NAME/release.txt" ] &&
  mv frontend frontend-backup-$NOW && mv "releases/$NAME" frontend && docker restart aurora-nginx-1
```

이유: 이름을 바꿔도 컨테이너는 예전 폴더를 온전히 보고 있다가, 재시작할 때 bind mount 를 경로로 다시 연결하면서 새 폴더로 한 번에 넘어갑니다. 그래서 두 버전이 섞이는 순간이 없습니다.

- 재시작하는 몇 초 동안 화면과 `/v1` 이 모두 끊깁니다. 백엔드와 DB 는 그대로 돕니다.
- `docker compose` 대신 `docker restart` 를 쓰는 이유: 폴더 이름은 `workspace` 인데 컨테이너 이름은 `aurora-…` 라서, project 이름 없이 compose 를 실행하면 다른 project 로 보고 nginx 를 하나 더 만들려고 할 수 있습니다. compose 파일의 다른 변경이 함께 적용되는 일도 막습니다.
- 마지막 줄은 앞 단계가 실패하면 멈춥니다. 새 터미널이라 `NAME` 이 비어 있어도 아무것도 옮기지 않습니다.
- 두 번째 `mv` 가 실패하면 재시작하지 않으므로 사이트는 예전 화면 그대로입니다. `mv frontend-backup-$NOW frontend` 로 이름을 돌려 놓으세요. `frontend` 가 없는 채로 두면 다음 시작 때 Docker 가 빈 폴더를 만듭니다.

확인합니다.

```bash
docker exec aurora-nginx-1 cat /usr/share/nginx/html/release.txt    # 컨테이너가 보는 버전
curl -s https://aurora.sosin.biz/release.txt                        # 밖에서 보는 버전
curl -s -o /dev/null -w '%{http_code}\n' https://aurora.sosin.biz/v1/cities
```

컨테이너 안의 값이 새 SHA 가 아니면 폴더가 다시 연결되지 않은 것입니다. 이때는 컨테이너만 새로 만듭니다: `docker compose -p aurora up -d --force-recreate --no-deps nginx` (먼저 `docker compose ls` 로 project 이름이 `aurora` 인지 확인).

브라우저에서 `/city/타이베이/place/73` 을 열고 새로고침도 해 봅니다. 첫 배포 뒤에 예전 화면이 보이면 새로고침하세요. 예전 서버 설정에는 cache 규칙이 없어서 브라우저가 예전 `index.html` 을 한동안 갖고 있을 수 있습니다.

## 로그인 화면

`src/components/install/login.ts` 의 `isAvailable` 이 켜져 있어 로그인 화면이 나옵니다. 배포하기 전에 서버가 준비되어야 합니다.

1. `../aurora-back/DEPLOY.md` 대로 백엔드를 배포합니다. nginx 가 `X-Real-IP` 를 넘기고, 메일 변수가 있고, `send-test-mail` 로 보낸 메일이 와야 합니다.
2. 아래 두 줄을 확인한 뒤 화면을 배포합니다. nginx 규칙은 더 바꾸지 않습니다.

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://aurora.sosin.biz/v1/ad-consent   # 200
curl -s -o /dev/null -w '%{http_code}\n' https://aurora.sosin.biz/v1/me           # 401
```

배포한 뒤에 문제가 있으면 [5. 되돌리기](#5-되돌리기) 대신, 서버에서 메일 변수를 빼 가입을 닫고 스위치를 끈 화면을 새로 배포합니다. 계정 기능이 없는 예전 release 로 되돌리면 로그인한 사람의 계정 일정이 화면에 보이지 않습니다.

## 5. 되돌리기

백업 폴더와 자리를 바꾸고 다시 시작합니다. 같은 이유로 재시작해야 적용됩니다.

```bash
cd /home/ubuntu/workspace
ls -d frontend-backup-*
BACKUP=<되돌릴 폴더 이름>
[ -f "$BACKUP/index.html" ] &&
  mv frontend frontend-failed-$(date +%Y%m%d-%H%M%S) && mv "$BACKUP" frontend && docker restart aurora-nginx-1
```

첫 배포 전의 화면에는 `release.txt` 가 없어서 `/release.txt` 가 `index.html` 을 돌려주면 예전 화면입니다.

되돌린 release 에 `sw.js` 가 없어도 괜찮습니다. 이미 있는 service worker 는 항상 서버의 화면을 먼저 받으므로 되돌린 화면이 바로 나옵니다.

## 6. service worker 끄기

설치한 앱이나 오프라인 화면에 문제가 있을 때, 모든 방문자에게서 service worker 를 없앱니다. 사이트는 그대로 동작하고 오프라인에서만 열리지 않습니다. 서버에서 파일 하나의 내용만 바꾸므로 재시작과 reload 가 필요 없습니다.

```bash
cd /home/ubuntu/workspace/frontend
cp sw.js ../sw.js.bak && cat sw-off.js > sw.js
curl -s https://aurora.sosin.biz/sw.js | head -1    # "Switches the service worker off" 가 나와야 함
```

- 방문자마다 다음에 사이트를 열 때 적용됩니다. 저장해 둔 화면을 모두 지우고 스스로 없어집니다. 열려 있는 탭은 끊기지 않고, 화면이 깨져서 우리 코드가 돌지 않아도 브라우저가 `sw.js` 를 직접 확인하므로 꺼집니다. 내 일정(localStorage)은 건드리지 않습니다.
- 다시 켜기: `cat ../sw.js.bak > sw.js`
- **다음 release 에는 보통의 `sw.js` 가 들어 있어 다시 켜집니다.** 계속 꺼 두려면 저장소의 `public/sw.js` 를 `public/sw-off.js` 의 내용으로 바꿔 release 를 만드세요.
- `sw.js` 를 지우는 것으로는 꺼지지 않습니다. 파일이 없으면 브라우저는 갖고 있던 것을 계속 씁니다.

## 정리

`frontend-backup-*`, `frontend-failed-*`, `releases/` 는 자동으로 지워지지 않습니다. 새 화면이 며칠 문제없으면 가장 최근 백업 하나만 남기고 지우세요. **첫 배포의 백업은 예전 화면의 원본**이니 따로 보관합니다.
