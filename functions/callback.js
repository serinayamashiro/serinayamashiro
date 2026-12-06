export async function onRequestGet({ request, env }) {
  const origin = "https://serinayamashiro.pages.dev";
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");

  const savedState = (request.headers.get("Cookie") || "")
    .match(/(?:^|;\s*)oauth_state=([^;]+)/)?.[1];

  if (!code || !state || state !== savedState) {
    return new Response("Invalid OAuth state", {
      status: 400
    });
  }

  const response = await fetch(
    "https://github.com/login/oauth/access_token",
    {
      method: "POST",
      headers: {
        "Accept": "application/json",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        client_id: env.GITHUB_CLIENT_ID,
        client_secret: env.GITHUB_CLIENT_SECRET,
        code,
        redirect_uri: origin + "/callback"
      })
    }
  );

  const data = await response.json();

  if (!response.ok || !data.access_token) {
    return new Response("Authentication failed", {
      status: 401
    });
  }

  const message = JSON.stringify({
    token: data.access_token,
    provider: "github"
  });

  const payload = JSON.stringify(
    "authorization:github:success:" + message
  ).replace(/</g, "\\u003c");

  return new Response(`
    <!doctype html>
    <html>
    <body>
    <script>
      const origin = ${JSON.stringify(origin)};
      window.addEventListener("message", function(e) {
        if (e.origin !== origin || e.source !== window.opener) return;
        window.opener.postMessage(${payload}, origin);
      });
      if (window.opener) {
        window.opener.postMessage("authorizing:github", origin);
      }
    </script>
    </body>
    </html>
  `, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Set-Cookie": "oauth_state=; Path=/callback; HttpOnly; Secure; SameSite=Lax; Max-Age=0"
    }
  });
}
