import type {
  BodyRaw,
  FilterParams,
  IxcActionOptions,
  IxcListResponse,
  IxcMutationResponse,
  IxcReadResponse,
  ListFilterOptions,
} from "./@types/types.js";
import { createEntityClient } from "./core/client.js";
import {
  assertResource,
  DEFAULT_MAX_RESPONSE_BYTES,
  DEFAULT_TIMEOUT_MS,
  IxcOptions,
  resolveBaseUrl,
  resolveToken,
} from "./core/config.js";
import { crudRequest } from "./core/crud.js";
import { IxcConfigError } from "./core/errors.js";
import { normalizeList, normalizeMutation } from "./core/normalize.js";
import { ixcCall, RequestContext } from "./core/transport.js";
import { Namespaces, registry } from "./entities/index.js";

// Declaration merge: dá à classe os namespaces tipados (ixc.boleto, ixc.cliente, ...).
// O construtor os preenche em runtime a partir de `registry`.
interface IXC extends Namespaces {}

class IXC {
  /** Endereço base usado nas chamadas (sem credenciais). */
  readonly url: string;

  // Campo privado de verdade: o token não aparece em console.log(ixc),
  // JSON.stringify(ixc), util.inspect nem em dumps de erro.
  readonly #ctx: RequestContext;

  constructor(options: IxcOptions) {
    if (!options || typeof options !== "object") {
      throw new IxcConfigError("Informe { url, credentials }.");
    }
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const maxResponseBytes = options.maxResponseBytes ?? DEFAULT_MAX_RESPONSE_BYTES;
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
      throw new IxcConfigError("timeoutMs deve ser um número positivo.");
    }
    if (!Number.isFinite(maxResponseBytes) || maxResponseBytes <= 0) {
      throw new IxcConfigError("maxResponseBytes deve ser um número positivo.");
    }
    const fetchImpl = options.fetch ?? globalThis.fetch;
    if (typeof fetchImpl !== "function") {
      throw new IxcConfigError("fetch global indisponível: use Node.js 20+ ou passe a opção `fetch`.");
    }

    this.url = resolveBaseUrl(options.url, options.allowInsecureHttp);
    this.#ctx = {
      baseUrl: this.url,
      token: resolveToken(options.credentials),
      timeoutMs,
      maxResponseBytes,
      fetchImpl,
    };

    const entities = registry as Record<string, Parameters<typeof createEntityClient>[0]>;
    for (const key of Object.keys(entities)) {
      Object.defineProperty(this, key, {
        value: createEntityClient(entities[key], this.#ctx),
        enumerable: true,
      });
    }
  }

  // ---- API genérica: qualquer tabela/endpoint do WebService ------------------

  /** `listar` com um filtro simples (`qtype`/`query`/`oper`). */
  async list<T = Record<string, unknown>>(table: string, body: BodyRaw): Promise<IxcListResponse<T>> {
    return toList<T>(await crudRequest(this.#ctx, table, "list", { ...body }));
  }

  /** `listar` com filtros compostos (`grid_param`). */
  async listFilter<T = Record<string, unknown>>(
    table: string,
    filter: FilterParams[],
    options: ListFilterOptions = {}
  ): Promise<IxcListResponse<T>> {
    const body: Record<string, unknown> = {
      page: String(options.page ?? 1),
      rp: String(options.rp ?? 100000),
      grid_param: JSON.stringify(filter),
    };
    if (options.sortname) body.sortname = options.sortname;
    if (options.sortorder) body.sortorder = options.sortorder;
    return toList<T>(await crudRequest(this.#ctx, table, "list", body));
  }

  /** Busca um registro por id (um `listar` filtrado por `{tabela}.id`). */
  async read<T = Record<string, unknown>>(
    table: string,
    body: { id: string | number }
  ): Promise<IxcReadResponse<T>> {
    const name = assertResource(table);
    const raw = await crudRequest(this.#ctx, name, "get", {
      qtype: `${name}.id`,
      query: String(body?.id ?? ""),
      oper: "=",
      page: "1",
      rp: "1",
    });
    const registro = normalizeList<T>(raw).registros[0] ?? null;
    return { status: registro ? "success" : "error", registro };
  }

  /** Insere um registro: `POST /{tabela}`. */
  async create(table: string, body: Record<string, unknown>): Promise<IxcMutationResponse> {
    return toMutation(await crudRequest(this.#ctx, table, "create", body));
  }

  /**
   * Edita um registro: `PUT /{tabela}/{id}`. O IXC espera **todos** os campos do
   * registro no corpo, não só os alterados — leia antes com `read` e reenvie.
   */
  async update(
    table: string,
    body: Record<string, unknown> & { id: string | number }
  ): Promise<IxcMutationResponse> {
    return toMutation(await crudRequest(this.#ctx, table, "update", body));
  }

  /** Remove um registro: `DELETE /{tabela}/{id}`. */
  async delete(table: string, body: { id: string | number }): Promise<IxcMutationResponse> {
    return toMutation(await crudRequest(this.#ctx, table, "delete", { id: body?.id }));
  }

  /**
   * Chama um endpoint de ação ("botão") do IXC que ainda não tem método tipado,
   * ex.: `ixc.action("desconectar_clientes", { id: "81307" })`.
   */
  async action<T = Record<string, unknown>>(
    endpoint: string,
    body: Record<string, unknown> = {},
    options: IxcActionOptions = {}
  ): Promise<T> {
    return ixcCall<T>(this.#ctx, endpoint, {
      method: options.method,
      id: options.id,
      ixcsoft: options.listar ? "listar" : undefined,
      body,
    });
  }
}

function toList<T>(raw: unknown): IxcListResponse<T> {
  const list = normalizeList<T>(raw);
  return { status: list.registros.length > 0 ? "success" : "error", total: list.total, registros: list.registros };
}

function toMutation(raw: unknown): IxcMutationResponse {
  const m = normalizeMutation(raw);
  return {
    status: m.status,
    type: m.type,
    message: m.message,
    id: m.id,
    data: (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>,
  };
}

export default IXC;
export { IXC };

export type { IxcOptions, IxcCredentials } from "./core/config.js";
export { IxcError, IxcConfigError, IxcHttpError, IxcTimeoutError, IxcApiError } from "./core/errors.js";
export type {
  BodyRaw,
  FilterParams,
  IxcActionOptions,
  IxcListResponse,
  IxcMutationResponse,
  IxcReadResponse,
  ListFilterOptions,
  SortOrder,
} from "./@types/types.js";

// Superfície pública para construir em cima do SDK (ex.: um servidor MCP).
export { defineEntity, op, action } from "./core/entity.js";
export type { EntityDef, EntityClient, ActionDef, OpConfig } from "./core/entity.js";
export type { EntityMeta, OperationMeta } from "./core/meta.js";
export type { FieldSpec, FieldsSpec, JsonSchema } from "./core/fields.js";
export type { ListResult, MutationResult } from "./core/normalize.js";
export { buildGridParam } from "./core/filters.js";
export type { GridFilter, IxcOperator } from "./core/filters.js";
export { registry } from "./entities/index.js";
export type { Registry, Namespaces } from "./entities/index.js";
