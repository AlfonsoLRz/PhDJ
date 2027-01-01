const assert = require("node:assert/strict");
const http = require("node:http");
function send(path, code, cookie = "", local = false) {
  const host = local ? "127.0.0.1:5180" : "deck.test";
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port: local ? 5180 : 5182,
        path,
        method: code ? "POST" : "GET",
        headers: {
          Host: host,
          Origin: (local ? "http" : "https") + "://" + host,
          Cookie: cookie,
          "Content-Type": "application/json",
        },
      },
      (res) => {
        let data = "";
        res.on("data", (d) => (data += d));
        res.on("end", () =>
          resolve({
            status: res.statusCode,
            data,
            token: res.headers["set-cookie"]?.[0].split(";")[0],
          }),
        );
      },
    );
    req.on("error", reject);
    req.end(code ? JSON.stringify({ code }) : undefined);
  });
}
(async () => {
  assert.equal((await send("/api/apps")).status, 401);
  const issue = async () => {
    const info = JSON.parse((await send("/admin/code", "a", "", true)).data);
    assert.equal(info.remote, "deck.test");
    return info.code;
  };
  await issue();
  for (let n = 0; n < 5; n++)
    assert.equal((await send("/api/pair", "invalid")).status, 401);
  const code = await issue();
  const { token, data } = await send("/api/pair", code);
  assert(token);
  assert.equal((await send("/api/state", null, token)).status,401);
  const {number}=JSON.parse(data);
  assert.equal((await send("/admin/approve",number,token)).status,401);
  assert.equal((await send("/admin/approve","wrong","",true)).status,400);
  assert.equal((await send("/admin/approve",number,"",true)).status,200);
  assert.equal((await send("/api/pair", code)).status, 401);
  assert.equal((await send("/api/state", null, token)).status, 200);
  assert.equal((await send("/admin/code", "a", token)).status, 401);
  await send("/admin/revoke", "a", "", true);
  assert.equal((await send("/api/state", null, token)).status, 401);
  console.log("Pairing passed");
})();
