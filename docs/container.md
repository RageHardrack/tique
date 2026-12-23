# Container runtime

Tique is served by `nginxinc/nginx-unprivileged` (`1.30-alpine`, digest-pinned) as a non-root container.

- **UID/GID:** `101:101` (the built-in `nginx` user of `nginx-unprivileged`).
- **Port:** `8080` (`listen 8080` in `nginx.conf`, `EXPOSE 8080` in `Dockerfile`).
- **Lascar compose:** the `financiapp` service must route to the new port with `VIRTUAL_PORT=8080`
  and declare `expose: ['8080']` so `nginx-proxy` reaches the container. A mapping or `expose` on
  port `80` will no longer reach nginx.
