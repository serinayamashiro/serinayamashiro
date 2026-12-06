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
    return new Response("GitHub authentication failed", {
      status: 401
    });
  }

  const payload = JSON.stringify(
    "authorization:github:success:" +
    JSON.stringify({
      token: data.access_token,
      provider: "github"
    })
  ).replace(/</g, "\\u003c");

  return new Response(`
    <!doctype html>
    <html lang="ja">
    <meta charset="utf-8">
    <title>GitHub認証</title>
    <body>
    <h2 id="status">GitHub認証成功・接続中...</h2>
    <script>
      const origin = ${JSON.stringify(origin)};
      const status = document.getElementById("status");

      if (!window.opener) {
        status.textContent = "元の管理画面との接続が切れています";
      } else {
        let timer;

        window.addEventListener("message", function(e) {
          if (e.origin !== origin ||
              e.source !== window.opener) return;

          clearInterval(timer);
          window.opener.postMessage(${payload}, origin);
          status.textContent = "認証情報を送信しました";
        });

        const notify = () => {
  window.opener.postMessage("authorizing:github", origin);
  window.opener.postMessage(${payload}, origin);
};

        timer = setInterval(notify, 500);
        notify();

        setTimeout(() => {
          clearInterval(timer);
          if (status.textContent.includes("接続中")) {
            status.textContent = "管理画面から応答がありません";
          }
        }, 10000);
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
