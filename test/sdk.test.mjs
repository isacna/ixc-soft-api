import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import { inspect } from "node:util";
import IXC, {
  IxcApiError,
  IxcConfigError,
  IxcError,
  IxcHttpError,
  IxcTimeoutError,
} from "../dist/index.js";

const SECRET = "41837b8eb82f1e60e148823a-segredo";
const TOKEN = `123:${SECRET}`;
const BASIC = `Basic ${Buffer.from(TOKEN).toString("base64")}`;

/** Cliente com fetch falso que grava as chamadas e devolve `reply`. */
function client(reply = { registros: [], total: 0 }, options = {}) {
  const calls = [];
  const fetchStub = async (url, init) => {
    calls.push({ url, ...init, json: init.body === undefined ? undefined : JSON.parse(init.body) });
    const r = typeof reply === "function" ? await reply(url, init) : reply;
    return r instanceof Response ? r : new Response(JSON.stringify(r), { status: 200 });
  };
  const ixc = new IXC({
    url: "https://ixc.exemplo.com.br",
    credentials: { token: TOKEN },
    fetch: fetchStub,
    ...options,
  });
  return { ixc, calls };
}

// ---- configuração ------------------------------------------------------------

test("recusa http:// por padrão e aceita com allowInsecureHttp", () => {
  const cfg = { url: "http://10.0.0.5", credentials: { token: TOKEN } };
  assert.throws(() => new IXC(cfg), IxcConfigError);
  assert.equal(new IXC({ ...cfg, allowInsecureHttp: true }).url, "http://10.0.0.5/webservice/v1");
});

test("recusa URL malformada, com credenciais, query ou outro protocolo", () => {
  for (const url of ["", "ixc.exemplo.com.br", "ftp://x.com", "https://u:p@x.com", "https://x.com/?a=1", "file:///etc/passwd"]) {
    assert.throws(() => new IXC({ url, credentials: { token: TOKEN } }), IxcConfigError, url);
  }
});

test("normaliza barra final e sufixo /webservice/v1", () => {
  for (const url of ["https://x.com", "https://x.com/", "https://x.com/webservice/v1", "https://x.com/webservice/v1/"]) {
    assert.equal(new IXC({ url, credentials: { token: TOKEN } }).url, "https://x.com/webservice/v1");
  }
  assert.equal(new IXC({ url: "https://x.com/ixc/", credentials: { token: TOKEN } }).url, "https://x.com/ixc/webservice/v1");
});

test("exige credenciais e aceita os três formatos", async () => {
  const url = "https://x.com";
  assert.throws(() => new IXC({ url, credentials: {} }), IxcConfigError);
  assert.throws(() => new IXC({ url, credentials: { token: "  " } }), IxcConfigError);
  assert.throws(() => new IXC({ url, credentials: { token: "Basic abc\r\nX-Evil: 1" } }), IxcConfigError);

  for (const credentials of [{ token: TOKEN }, { token: BASIC }, { username: "123", password: SECRET }]) {
    const { ixc, calls } = client(undefined, { credentials });
    await ixc.list("cliente", { qtype: "cliente.id", query: "1", oper: "=" });
    assert.equal(calls[0].headers.Authorization, BASIC);
  }
});

test("o token não vaza por inspect, JSON, chaves nem mensagens de erro", async () => {
  const { ixc } = client(() => new Response("nope", { status: 401 }));
  const dump = inspect(ixc, { depth: 10, showHidden: true }) + JSON.stringify(ixc) + Object.keys(ixc).join();
  for (const secret of [SECRET, BASIC.slice(6)]) assert.ok(!dump.includes(secret));
  assert.equal(ixc.authenticate, undefined);

  const error = await ixc.cliente.get({ id: 1 }).catch((e) => e);
  assert.ok(error instanceof IxcHttpError);
  assert.equal(error.status, 401);
  assert.ok(!inspect(error, { depth: 10 }).includes(SECRET));
  assert.ok(!inspect(error, { depth: 10 }).includes(BASIC.slice(6)));
});

// ---- transporte ----------------------------------------------------------------

test("toda chamada desabilita redirect e leva timeout", async () => {
  const { ixc, calls } = client();
  await ixc.cliente.list({});
  assert.equal(calls[0].redirect, "error");
  assert.ok(calls[0].signal instanceof AbortSignal);
  assert.equal(calls[0].url, "https://ixc.exemplo.com.br/webservice/v1/cliente");
});

test("nome de tabela/endpoint não pode mudar o destino do request", async () => {
  const { ixc, calls } = client();
  const bad = ["../admin", "cliente/../x", "cliente?x=1", "cliente#x", "//evil.com/x", "https://evil.com", "cliente\n", "", " cliente", "a.b", "%2e%2e"];
  for (const name of bad) {
    await assert.rejects(ixc.list(name, { qtype: "x.id", oper: "=" }), IxcConfigError, name);
    await assert.rejects(ixc.create(name, {}), IxcConfigError, name);
    await assert.rejects(ixc.action(name), IxcConfigError, name);
  }
  for (const id of ["1/../2", "1?x", "abc", "", "-1", "1 ", null, undefined, {}]) {
    await assert.rejects(ixc.update("cliente", { id }), IxcConfigError, String(id));
    await assert.rejects(ixc.delete("cliente", { id }), IxcConfigError, String(id));
  }
  assert.equal(calls.length, 0, "nenhuma chamada inválida pode chegar à rede");
});

test("fetch real: redirect é recusado e o Authorization não chega ao destino", async () => {
  const seen = [];
  const server = createServer((req, res) => {
    seen.push({ url: req.url, auth: req.headers.authorization });
    if (req.url.endsWith("/cliente")) {
      res.writeHead(307, { Location: "/roubo" }).end();
    } else {
      res.writeHead(200, { "Content-Type": "application/json" }).end('{"registros":[],"total":0}');
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try {
    const ixc = new IXC({
      url: `http://127.0.0.1:${server.address().port}`,
      credentials: { token: TOKEN },
      allowInsecureHttp: true,
    });
    await assert.rejects(ixc.cliente.list({}), IxcError);
    assert.deepEqual(seen.map((s) => s.url), ["/webservice/v1/cliente"]);

    assert.deepEqual(await ixc.filial.list({}), { status: "error", total: 0, registros: [] });
    assert.equal(seen[1].auth, BASIC);
  } finally {
    server.close();
  }
});

test("timeout vira IxcTimeoutError", async () => {
  const { ixc } = client(
    (_url, init) =>
      new Promise((_res, rej) => {
        // Um socket real mantém o event loop vivo; o timer faz esse papel aqui,
        // já que o temporizador de AbortSignal.timeout não segura o processo.
        const keepAlive = setTimeout(() => rej(new Error("o timeout não disparou")), 5000);
        init.signal.addEventListener("abort", () => {
          clearTimeout(keepAlive);
          rej(init.signal.reason);
        });
      }),
    { timeoutMs: 20 }
  );
  await assert.rejects(ixc.cliente.get({ id: 1 }), IxcTimeoutError);
});

test("falha de rede não expõe a causa na mensagem", async () => {
  const { ixc } = client(() => {
    throw new TypeError(`fetch failed for ${BASIC}`);
  });
  const error = await ixc.cliente.get({ id: 1 }).catch((e) => e);
  assert.ok(error instanceof IxcError);
  assert.ok(!error.message.includes(SECRET) && !error.message.includes("Basic"));
});

test("resposta acima de maxResponseBytes é recusada", async () => {
  const big = JSON.stringify({ registros: [{ x: "a".repeat(5000) }], total: 1 });
  const { ixc } = client(() => new Response(big), { maxResponseBytes: 1000 });
  await assert.rejects(ixc.cliente.list({}), /excede o limite/);
});

test("resposta não-JSON e type:error viram erros sem despejar o corpo", async () => {
  const html = client(() => new Response("<html>CPF 123.456.789-00</html>"));
  const e1 = await html.ixc.cliente.list({}).catch((e) => e);
  assert.ok(e1 instanceof IxcError);
  assert.ok(!e1.message.includes("123.456"));

  const api = client({ type: "error", message: "Token inválido" });
  const e2 = await api.ixc.cliente.list({}).catch((e) => e);
  assert.ok(e2 instanceof IxcApiError);
  assert.match(e2.message, /Token inválido/);
});

// ---- CRUD conforme a documentação do IXC -----------------------------------------

test("list/listFilter/read usam POST + ixcsoft: listar", async () => {
  const { ixc, calls } = client({ registros: [{ id: "7" }], total: "1" });

  const list = await ixc.list("cliente", { qtype: "cliente.id", query: "7", oper: "=" });
  assert.deepEqual(list, { status: "success", total: 1, registros: [{ id: "7" }] });

  await ixc.listFilter("su_oss_chamado", [{ TB: "su_oss_chamado.status", OP: "=", P: "F", C: "AND", G: "s" }], { rp: 20 });
  const read = await ixc.read("cliente", { id: 7 });
  assert.deepEqual(read, { status: "success", registro: { id: "7" } });

  for (const c of calls) {
    assert.equal(c.method, "POST");
    assert.equal(c.headers.ixcsoft, "listar");
  }
  assert.equal(calls[1].json.rp, "20");
  assert.equal(JSON.parse(calls[1].json.grid_param)[0].TB, "su_oss_chamado.status");
  assert.deepEqual(calls[2].json, { qtype: "cliente.id", query: "7", oper: "=", page: "1", rp: "1" });
});

test("lista vazia devolve status error sem lançar", async () => {
  const { ixc } = client({ registros: [], total: 0 });
  assert.deepEqual(await ixc.list("cliente", { qtype: "cliente.id", oper: "=" }), { status: "error", total: 0, registros: [] });
  assert.deepEqual(await ixc.read("cliente", { id: 9 }), { status: "error", registro: null });
});

test("create = POST sem header; update = PUT /id; delete = DELETE /id", async () => {
  const { ixc, calls } = client({ type: "success", message: "ok", id: 55 });

  const created = await ixc.create("cliente", { razao: "Teste" });
  assert.equal(created.id, "55");
  await ixc.update("cliente", { id: 55, razao: "Novo" });
  await ixc.delete("cliente", { id: "55" });

  const [c, u, d] = calls;
  assert.deepEqual([c.method, c.url.split("/v1/")[1], c.headers.ixcsoft], ["POST", "cliente", undefined]);
  assert.deepEqual(c.json, { razao: "Teste" });
  assert.deepEqual([u.method, u.url.split("/v1/")[1], u.headers.ixcsoft], ["PUT", "cliente/55", undefined]);
  assert.deepEqual(u.json, { razao: "Novo" });
  assert.deepEqual([d.method, d.url.split("/v1/")[1], d.body], ["DELETE", "cliente/55", undefined]);
});

// ---- entidades e ações ------------------------------------------------------------

test("validação de entrada das entidades", async () => {
  const { ixc, calls } = client();
  await assert.rejects(ixc.cliente.get({}), /obrigatório/);
  await assert.rejects(ixc.cliente.get({ id: "abc" }), /número/);
  await assert.rejects(ixc.contrato.bloquear({ id: "1; drop" }), /número/);
  assert.equal(calls.length, 0);
});

test("ações enviam o payload documentado", async () => {
  const { ixc, calls } = client({ type: "success" });
  await ixc.contrato.desbloqueioConfianca({ id: 10 });
  await ixc.contrato.ativar({ id: 10 });
  await ixc.contrato.liberarTemporariamente({ id: 10 });
  await ixc.contrato.bloquear({ id: 10 });
  await ixc.login.desconectar({ id: 3 });
  await ixc.login.limparMac({ id: 3 });
  await ixc.onu.reiniciar({ id: 4 });
  await ixc.action("cancelar_financeiro", { id: "9" });
  await ixc.action("fn_areceber_altera", { valor: "10" }, { method: "PUT", id: 9 });

  assert.deepEqual(
    calls.map((c) => [c.method, c.url.split("/v1/")[1], c.json]),
    [
      ["POST", "desbloqueio_confianca", { id: "10" }],
      ["POST", "cliente_contrato_ativar_cliente", { id_contrato: "10" }],
      ["POST", "liberar_temporario_24722", { get_id: "10" }],
      ["POST", "cliente_contrato_15300", { id_contrato: "10" }],
      ["POST", "desconectar_clientes", { id: "3" }],
      ["POST", "radusuarios_25452", { get_id: "3" }],
      ["POST", "radpop_radio_cliente_fibra_26379", { id: "4" }],
      ["POST", "cancelar_financeiro", { id: "9" }],
      ["PUT", "fn_areceber_altera/9", { valor: "10" }],
    ]
  );
  assert.ok(calls.every((c) => c.headers.ixcsoft === undefined));
});

test("boleto.getPix extrai copia e cola e txid", async () => {
  const { ixc, calls } = client({
    type: "success",
    pix: { dadosPix: { txid: "TX1", pixCopiaECola: "000201..." }, qrCode: { qrcode: "", imagemQrcode: "", imagemSrc: "https://x/qr" } },
  });
  const pix = await ixc.boleto.getPix({ id: 2233 });
  assert.deepEqual(calls[0].json, { id_areceber: "2233" });
  assert.equal(pix.qrCode, "000201...");
  assert.equal(pix.txid, "TX1");
  assert.equal(pix.qrCodeImagem, "https://x/qr");
});

test("novas entidades montam o filtro e expõem __meta", async () => {
  const { ixc, calls } = client({ registros: [{ id: "1" }], total: 1 });
  await ixc.atendimento.list({ idCliente: 5 });
  await ixc.plano.list({ ativo: "S" });
  assert.equal(calls[0].url.split("/v1/")[1], "su_ticket");
  assert.equal(JSON.parse(calls[0].json.grid_param)[0].TB, "su_ticket.id_cliente");
  assert.equal(calls[1].url.split("/v1/")[1], "vd_contratos");

  const names = ixc.contrato.__meta.operations.map((o) => o.name);
  assert.ok(names.includes("list") && names.includes("desbloqueioConfianca"));
});
