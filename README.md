# API IXC Soft

SDK em TypeScript para consumir o WebService do IXC Soft (IXC Provedor). Oferece uma
**API de domínio tipada e descobrível** (`ixc.boleto.getPdf(...)`, `ixc.cliente.get(...)`)
por cima da API genérica de tabelas — **sem nenhuma dependência de runtime**.

Feito para qualquer provedor que use o IXC: basta a URL do seu IXC e um token de API.

> **Vindo da 2.x?** A 3.0 tem mudanças incompatíveis. Veja [Migração](#migração-da-2x-para-a-3x).

## Instalação

Requer Node.js 20 ou superior.

```bash
npm install --ignore-scripts api-ixc-soft
```

## Configuração

```ts
import IXC from "api-ixc-soft";

export const ixc = new IXC({
  url: "https://ixc.seuprovedor.com.br", // com ou sem /webservice/v1
  credentials: { token: process.env.IXC_TOKEN! }, // "id:hash" ou "Basic ..."
  // ou: credentials: { username: "123", password: "41837b8e..." }
});
```

| Opção               | Padrão   | Descrição                                                              |
| ------------------- | -------- | ---------------------------------------------------------------------- |
| `url`               | —        | Endereço do IXC. Precisa ser `https://`.                               |
| `credentials`       | —        | `token` (`"id:hash"` ou `"Basic <base64>"`) ou `username` + `password`. |
| `timeoutMs`         | `30000`  | Tempo máximo por requisição.                                           |
| `maxResponseBytes`  | 64 MiB   | Tamanho máximo aceito para a resposta.                                 |
| `allowInsecureHttp` | `false`  | Permite `http://`. Só para rede interna: o token trafega sem TLS.      |
| `fetch`             | global   | `fetch` alternativo (testes, proxy).                                   |

Guarde o token em variável de ambiente ou cofre de segredos e use o SDK apenas no
servidor. Mais recomendações em [SECURITY.md](./SECURITY.md).

---

## API de domínio (tipada)

Cada entidade é um namespace tipado. As entradas usam nomes amigáveis (camelCase) e
são validadas em runtime; as saídas são tipadas mas toleram colunas não declaradas.

| Namespace         | Tabela                       | Métodos                                                                                              |
| ----------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------- |
| `ixc.boleto`      | `fn_areceber`                | `list`, `get`, `getPdf`, `getPix`                                                                    |
| `ixc.cliente`     | `cliente`                    | `list`, `get`                                                                                        |
| `ixc.contrato`    | `cliente_contrato`           | `list`, `get`, `ativar`, `desbloqueioConfianca`, `liberarTemporariamente`, `liberar`, `bloquear`, `avisarAtraso` |
| `ixc.login`       | `radusuarios`                | `list`, `get`, `desconectar`, `limparMac`                                                            |
| `ixc.os`          | `su_oss_chamado`             | `list`, `get`                                                                                        |
| `ixc.atendimento` | `su_ticket`                  | `list`, `get`                                                                                        |
| `ixc.onu`         | `radpop_radio_cliente_fibra` | `list`, `get`, `potencia`, `reiniciar`                                                               |
| `ixc.plano`       | `vd_contratos`               | `list`, `get`                                                                                        |
| `ixc.filial`      | `filial`                     | `list`, `get`                                                                                        |

### `boleto` — títulos a receber + 2ª via + Pix

```ts
// Lista títulos (por padrão, só liberados e em aberto)
const { total, registros } = await ixc.boleto.list({
  idCliente: 24353,   // ou idContrato
  onlyOpen: true,     // padrão true; false traz todos
  rp: 50,
});

const titulo = await ixc.boleto.get({ id: 4445567 });

// 2ª via (get_boleto) → PDF base64 e/ou URL
const { pdfBase64, pdfUrl } = await ixc.boleto.getPdf({
  id: "4445567",      // aceita múltiplos separados por vírgula
  base64: true,
  juros: false,
  multa: false,
});

// Pix do título (get_pix) → copia e cola
const { qrCode, qrCodeImagem, txid } = await ixc.boleto.getPix({ id: 4445567 });
```

### `cliente`

```ts
const { registros } = await ixc.cliente.list({ razao: "MARIA", ativo: "S", rp: 20 });
const cliente = await ixc.cliente.get({ id: 24353 });
```

### `contrato`

```ts
const { registros } = await ixc.contrato.list({ idCliente: 24353, status: "A" });
const contrato = await ixc.contrato.get({ id: 91188 });

await ixc.contrato.desbloqueioConfianca({ id: 91188 });
await ixc.contrato.liberarTemporariamente({ id: 91188 });
await ixc.contrato.bloquear({ id: 91188 });   // bloqueio manual (CM)
await ixc.contrato.liberar({ id: 91188 });    // libera manualmente (A)
await ixc.contrato.avisarAtraso({ id: 91188 }); // financeiro em atraso (FA)
await ixc.contrato.ativar({ id: 91188 });
```

### `login` — acessos radius/PPPoE

```ts
const { registros } = await ixc.login.list({ idCliente: 24353, online: "S" });
const login = await ixc.login.get({ id: 81307 });

await ixc.login.desconectar({ id: 81307 });
await ixc.login.limparMac({ id: 81307 });
```

### `onu` — clientes fibra

```ts
const { registros } = await ixc.onu.list({ idContrato: 91188 });
const sinal = await ixc.onu.potencia({ id: 5521 });
await ixc.onu.reiniciar({ id: 5521 });
```

### `os`, `atendimento`, `plano`, `filial`

```ts
await ixc.os.list({ idCliente: 24353 });
await ixc.atendimento.list({ idCliente: 24353 });
await ixc.plano.list({ ativo: "S" });
await ixc.filial.get({ id: 9 });
```

**Formato das respostas**

- `list` → `{ status, total, registros: T[] }`
- `get` → `T | null`
- ações → resposta do IXC (com campos extras tipados quando declarados)

---

## API genérica (qualquer tabela ou endpoint)

Segue a [documentação oficial do IXC](https://wikiapiprovedor.ixcsoft.com.br/#):

| Método                                   | Requisição                                   |
| ---------------------------------------- | -------------------------------------------- |
| `list(tabela, filtro)`                   | `POST /{tabela}` + header `ixcsoft: listar`  |
| `listFilter(tabela, filtros, opções?)`   | idem, com `grid_param`                       |
| `read(tabela, { id })`                   | `listar` filtrado por `{tabela}.id`          |
| `create(tabela, dados)`                  | `POST /{tabela}`                             |
| `update(tabela, { id, ...dados })`       | `PUT /{tabela}/{id}`                         |
| `delete(tabela, { id })`                 | `DELETE /{tabela}/{id}`                      |
| `action(endpoint, dados?, opções?)`      | `POST /{endpoint}` (ou `PUT`/`DELETE`)       |

```ts
const result = await ixc.list("cliente", {
  qtype: "cliente.id", // formato tabela.coluna
  query: "24353",
  oper: "=",
  page: "1",
  rp: "20",
});

const os = await ixc.listFilter(
  "su_oss_chamado",
  [
    { TB: "su_oss_chamado.status", OP: "=", P: "F", C: "AND", G: "status" },
    { TB: "su_oss_chamado.setor", OP: "=", P: "1", C: "AND", G: "setor" },
  ],
  { rp: 200, sortname: "su_oss_chamado.id", sortorder: "desc" }
);

const { registro } = await ixc.read("cliente", { id: 123 });
await ixc.create("cliente", { razao: "Teste", tipo_pessoa: "F" /* ... */ });
await ixc.update("cliente", { ...registro, id: 123, razao: "Novo" }); // envie todos os campos
await ixc.delete("cliente", { id: 123 });

// Qualquer "botão" do IXC que ainda não tenha método tipado
await ixc.action("desconectar_clientes", { id: "81307" });
// Endpoints no formato /{endpoint}/{id}: passe o id e o método nas opções
await ixc.action("fn_areceber_altera", camposDoTitulo, { method: "PUT", id: 4445567 });
```

Operadores de filtro: `= != > < >= <= L NL IN NI BE NBE` (`L` = contém, `BE` = entre).

> Na edição (`update`) o IXC espera **todos** os campos do registro, não só os
> alterados. Leia o registro com `read` e reenvie-o com as mudanças.

---

## Erros

Todos herdam de `IxcError`. As mensagens nunca incluem o token nem o corpo das
respostas (que têm dados pessoais de clientes).

| Classe            | Quando                                                        |
| ----------------- | ------------------------------------------------------------- |
| `IxcConfigError`  | URL, credenciais, nome de tabela/endpoint ou id inválidos     |
| `IxcHttpError`    | Status HTTP fora de 2xx (`error.status`)                      |
| `IxcTimeoutError` | A chamada passou de `timeoutMs`                               |
| `IxcApiError`     | HTTP 200, mas o IXC devolveu `type: "error"`                  |
| `IxcError`        | Falha de rede, redirect, resposta não-JSON ou grande demais   |

```ts
import { IxcApiError, IxcHttpError } from "api-ixc-soft";

try {
  await ixc.contrato.desbloqueioConfianca({ id: 91188 });
} catch (error) {
  if (error instanceof IxcApiError) console.warn(error.message); // mensagem do IXC
  else if (error instanceof IxcHttpError && error.status === 401) console.error("Token inválido");
  else throw error;
}
```

Uma consulta sem resultados **não** é erro: `list` devolve `{ status: "error", total: 0, registros: [] }`
e `get` devolve `null`.

---

## Metadados (pronto para MCP)

Cada namespace expõe `__meta` com o JSON Schema de cada operação — a base para gerar
ferramentas de um servidor MCP ou documentação.

```ts
ixc.boleto.__meta.operations;
// [{ name: "list", kind: "crud", ixcsoft: "listar", inputSchema: {...} },
//  { name: "getPdf", kind: "action", path: "get_boleto", inputSchema: {...} }, ...]
```

Ao expor essas operações a um agente ou a usuários finais, faça o controle de acesso
do seu lado (quem pode ver qual cliente): o SDK usa um único token com as permissões
do usuário de API do IXC.

## Uso por agentes de IA

O pacote inclui o [AGENTS.md](./AGENTS.md) (também em `node_modules/api-ixc-soft/AGENTS.md`):
instruções para assistentes de código e agentes que usam o SDK — quais chamadas são
só leitura, quais alteram dados e exigem confirmação humana, como tratar erros e como
expor as operações como ferramentas com segurança. Aponte seu agente para esse arquivo.

## Estendendo o SDK

Adicionar uma entidade = um arquivo em `src/entities/` + uma linha no `registry`
(`src/entities/index.ts`). O namespace tipado em `ixc.<nome>` aparece automaticamente.

```ts
import { defineEntity, op } from "api-ixc-soft";

export const contratoEntity = defineEntity({
  name: "contrato",
  table: "cliente_contrato",
  record: { id: { type: "string" }, status: { type: "string", optional: true } },
  ops: {
    list: op({
      input: { idCliente: { type: "number", optional: true } },
      toBody: (v) => ({ qtype: "cliente_contrato.id_cliente", query: String(v.idCliente), oper: "=" }),
    }),
  },
});
```

Uma única declaração de campos (`record`/`input`) gera o tipo TypeScript, a validação
em runtime e o JSON Schema.

## Migração da 2.x para a 3.x

- **Node.js 20+** e somente ESM. `node-fetch` foi removido (usa o `fetch` nativo).
- **`https://` obrigatório.** Para `http://` em rede interna: `allowInsecureHttp: true`.
- **`ixc.authenticate` foi removido** — o token não é mais legível a partir da instância.
  `ixc.url` agora devolve a base já com `/webservice/v1`.
- **`create`/`update`/`delete` seguem a documentação oficial** (`POST`, `PUT /{id}`,
  `DELETE /{id}`). A 2.x enviava headers `ixcsoft: incluir/alterar/deletar`.
- **`read` devolve `{ status, registro }`** com `registro: null` quando não encontra.
- **Erros tipados**: respostas com `type: "error"` lançam `IxcApiError`; antes o corpo
  inteiro da resposta ia para a mensagem do erro.
- Credenciais ausentes ou nome de tabela inválido lançam `IxcConfigError` na hora, em
  vez de gerar uma chamada sem autenticação.
- Imports internos (`api-ixc-soft/dist/...`) não são mais expostos; use a raiz do pacote.
- **Instale pelo npm.** O `dist/` não fica mais no repositório, então instalar direto do
  GitHub (`npm install isacna/ixc-soft-api`) não traz o código compilado.

## Referências

- Documentação oficial: https://wikiapiprovedor.ixcsoft.com.br/#
- Coleção Postman do IXC Provedor: https://documenter.getpostman.com/view/40255984/2sAYBbe9Ma
