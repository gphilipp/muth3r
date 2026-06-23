# Deploying MU/TH/UR under `/muthur`

The app is base-path aware. The `<base href>` and all routes are driven by the
`BASE_PATH` env var, so the same build works at the domain root or under a
sub-path. **The one thing you must get right is whether your reverse proxy
strips the `/muthur` prefix before forwarding.**

| Proxy behavior | Set `BASE_PATH` to | App receives |
| --- | --- | --- |
| **Strips** `/muthur` before forwarding | _(leave unset)_ | `/api/...` |
| **Passes** `/muthur` through | `/muthur` | `/muthur/api/...` |

Either way the browser-facing URLs end up under `/muthur` because the proxy
mounts it there; `BASE_PATH` only tells the Node app what path it actually sees.

---

## Option A — Docker (matches a containerized brigade)

```bash
docker build -t muth3r .

# If the proxy STRIPS the prefix:
docker run -d --name muth3r -p 8088:3000 \
  -e ANTHROPIC_API_KEY=sk-ant-... \
  muth3r

# If the proxy PASSES /muthur through:
docker run -d --name muth3r -p 8088:3000 \
  -e ANTHROPIC_API_KEY=sk-ant-... \
  -e BASE_PATH=/muthur \
  muth3r
```

### docker-compose snippet

```yaml
services:
  muthur:
    build: .            # or image: muth3r:latest
    environment:
      ANTHROPIC_API_KEY: ${ANTHROPIC_API_KEY}
      # BASE_PATH: /muthur   # only if the proxy passes the prefix through
    ports:
      - "8088:3000"
    restart: unless-stopped
```

## Option B — Bare Node (systemd)

```ini
# /etc/systemd/system/muthur.service
[Unit]
Description=MU/TH/UR 6000
After=network.target

[Service]
WorkingDirectory=/opt/muth3r
ExecStart=/usr/bin/node server.js
Environment=PORT=8088
Environment=ANTHROPIC_API_KEY=sk-ant-...
# Environment=BASE_PATH=/muthur   # only if the proxy passes the prefix through
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

```bash
npm install --omit=dev
sudo systemctl enable --now muthur
```

---

## Reverse proxy snippets

The app listens on `:3000` in Docker (or whatever `PORT` you set on bare Node).
Point your proxy's `/muthur` location at it.

### nginx — strip the prefix (leave `BASE_PATH` unset)

```nginx
location = /muthur { return 301 /muthur/; }
location /muthur/ {
    proxy_pass http://127.0.0.1:8088/;   # trailing slash strips /muthur/
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

### nginx — pass the prefix through (set `BASE_PATH=/muthur`)

```nginx
location /muthur/ {
    proxy_pass http://127.0.0.1:8088;    # no trailing slash keeps /muthur/
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

### Caddy — strip the prefix (leave `BASE_PATH` unset)

```caddy
handle_path /muthur/* {
    reverse_proxy 127.0.0.1:8088
}
```

### Traefik (labels) — strip the prefix

```yaml
labels:
  - "traefik.http.routers.muthur.rule=PathPrefix(`/muthur`)"
  - "traefik.http.middlewares.muthur-strip.stripprefix.prefixes=/muthur"
  - "traefik.http.routers.muthur.middlewares=muthur-strip"
  - "traefik.http.services.muthur.loadbalancer.server.port=3000"
```

---

## Verify after deploy

```bash
curl -s https://staging.example.com/muthur/api/status   # -> {"online":true,...}
```

Then open `https://staging.example.com/muthur/` in a browser. Voice input needs
HTTPS (it works on the staging domain; it won't over plain HTTP).
