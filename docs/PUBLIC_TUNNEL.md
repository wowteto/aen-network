# Public tunnel (ephemeral demo)

This is how the current machine is exposed without a domain or Cloudflare account. It is a **demo
access path**, not a production deployment.

## Run

AEN web runs on **3100** (port 3000 may belong to another local project).

```powershell
# from apps/web
node ..\..\node_modules\next\dist\bin\next start -p 3100

# public tunnel (Cloudflare quick tunnel, or tunnelmole fallback)
.\release\cloudflared.exe tunnel --url http://localhost:3100 --no-autoupdate --protocol quic
npx -y tunnelmole 3100
```

Cloudflare prints a `https://<random>.trycloudflare.com` URL; tunnelmole prints a
`https://<name>.tunnelmole.net` URL. Keep the process alive; the URL dies when it stops.
The API must allow the tunnel origin:

```powershell
$env:AEN_PUBLIC_TUNNEL="true"
$env:AEN_ALLOW_TUNNEL_ORIGIN="true"
```

`AEN_PUBLIC_TUNNEL=true` hides the demo `ops` admin persona and blocks its login. Tunnel domains
(`*.trycloudflare.com`, `*.lhr.life`, `*.localhost.run`, `*.tunnelmole.net`) are accepted by the
origin allowlist. Browser smoke checks can also 502 on a tunnel edge while `curl` returns 200; that
is a tunnel edge issue, not the app.

## Verify

```powershell
$u = "https://<random>.trycloudflare.com"
curl.exe -s -o NUL -w "%{http_code}`n" "$u/"
curl.exe -s -o NUL -w "%{http_code}`n" "$u/m"
curl.exe -s "$u/api/health"
curl.exe -s -o NUL -w "%{http_code}`n" -X POST "$u/api/demo/login" `
  -H "content-type: application/json" --data-binary '{"persona":"ops"}'
```

Expected: `200` for `/`, `/m`, `/api/health`; admin persona login is rejected.

## Boundaries

- Quick tunnels are rate-limited and can return `429 Tunnelstore request failed`; retry later or use a
  named tunnel with a Cloudflare account.
- The tunnel exposes the web app, not the chain P2P/RPC ports. A remote node needs separately
  reachable chain peer endpoints, or it should run its own local network.
- Every public page carries the testnet/sandbox label. No funds, no custody, no production settlement.
