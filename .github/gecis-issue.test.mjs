import { test } from "node:test";
import assert from "node:assert/strict";
import { reconcile } from "./gecis-issue.mjs";

function fixture() {
  const rows = [], writes = [];
  const api = async (path, method, data) => {
    if (!method) {
      const offset = (Number(path.split("page=").at(-1)) - 1) * 100;
      return rows.slice(offset, offset + 100);
    }
    writes.push(method);
    if (method === "POST") {
      assert.equal(path, "/issues");
      rows.push({ number: rows.length + 1, user: { login: "github-actions[bot]" }, state: "open", ...data });
    } else {
      assert.equal(method, "PATCH");
      Object.assign(rows.find(i => "/issues/" + i.number === path), data);
    }
  };
  return { rows, writes, run: status => reconcile(status, "https://example.org/run", api) };
}

test("ilk başarı, hata, tekrar, düzelme ve nüks aynı kaydı kullanır", async () => {
  const { rows, writes, run } = fixture();
  for (const result of ["success","failure","failure","cancelled","skipped"]) await run(result);
  assert.deepEqual(writes, ["POST"]);
  assert.equal(rows[0].state, "open");
  await run("success");
  await run("success");
  assert.equal(rows[0].state, "closed");
  await run("failure");
  assert.equal(rows[0].state, "open");
  assert.deepEqual(writes, ["POST","PATCH","PATCH"]);
  assert.equal(rows.length, 1);
});

test("elle kapatılan ikinci sayfadaki kayıt bulunur, silinirse tek kayıt açılır", async () => {
  const { rows, run } = fixture();
  await run("failure");
  const original = rows[0];
  original.state = "closed";
  rows.unshift(...Array.from({length:100}, (_,i) => ({...original, number:i+2,
    ...(i ? {user:{login:"other"}} : {pull_request:{}})})));
  await run("failure");
  assert.equal(original.state, "open");
  assert.equal(rows.filter(i => i.state === "open").length, 1);
  rows.pop();
  await run("failure");
  await run("failure");
  assert.equal(rows.length, 101);
  assert.equal(rows.at(-1).state, "open");
});

test("fazladan açık kayıt kapatılır, listeleme hatasında yeni kayıt açılmaz", async () => {
  const { rows, run } = fixture();
  await run("failure");
  rows.push({...rows[0], number:2});
  await run("failure");
  assert.deepEqual(rows.map(i => i.state), ["open","closed"]);
  const methods = [];
  await assert.rejects(reconcile("failure", "", async (_, method = "GET") => {
    methods.push(method);
    throw Error("API");
  }), /API/);
  assert.deepEqual(methods, ["GET"]);
});
