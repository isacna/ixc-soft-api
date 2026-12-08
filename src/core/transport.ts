import { assertRecordId, assertResource } from "./config.js";
import { IxcApiError, IxcError, IxcHttpError, IxcTimeoutError } from "./errors.js";

export interface RequestContext {
  /** Base já validada, terminada em `/webservice/v1` (ver `resolveBaseUrl`). */
  baseUrl: string;
  /** Valor completo do header `Authorization`. */
  token: string;
  timeoutMs: number;
  maxResponseBytes: number;
  fetchImpl: typeof fetch;
}

export interface IxcCallOptions {
  /** Padrão POST. O WebService do IXC lê JSON no corpo, então GET não é oferecido. */
  method?: "POST" | "PUT" | "DELETE";
  /** `"listar"` para consultas. Inserir/editar/deletar/ações não levam o header. */
  ixcsoft?: "listar";
  /** ID do registro, para `PUT/DELETE /{tabela}/{id}`. */
  id?: string | number;
  body?: unknown;
}

/**
 * Único ponto de saída HTTP do SDK. Garante, para toda chamada:
 * destino restrito ao host configurado, sem seguir redirects (o Authorization
 * nunca é reenviado a outro endereço), timeout e limite de tamanho da resposta.
 */
export async function ixcCall<T = unknown>(
  ctx: RequestContext,
  resource: string,
  opts: IxcCallOptions = {}
): Promise<T> {
  const path =
    opts.id === undefined
      ? assertResource(resource)
      : `${assertResource(resource)}/${assertRecordId(opts.id)}`;
  const method = opts.method ?? "POST";

  const headers: Record<string, string> = {
    Accept: "application/json",
    Authorization: ctx.token,
  };
  if (opts.ixcsoft) headers.ixcsoft = opts.ixcsoft;

  let body: string | undefined;
  if (method !== "DELETE" || opts.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.body ?? {});
  }

  let response: Response;
  let text: string;
  try {
    response = await ctx.fetchImpl(`${ctx.baseUrl}/${path}`, {
      method,
      headers,
      body,
      redirect: "error",
      signal: AbortSignal.timeout(ctx.timeoutMs),
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      throw new IxcHttpError(response.status, path);
    }
    text = await readLimited(response, ctx.maxResponseBytes, path);
  } catch (error) {
    if (error instanceof IxcError) throw error;
    if (isTimeout(error)) throw new IxcTimeoutError(path, ctx.timeoutMs);
    // A causa original fica em `cause`; a mensagem não repete URL nem headers.
    throw new IxcError(`Falha de rede ao chamar /${path}`, { cause: error });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new IxcError(`IXC devolveu uma resposta que não é JSON em /${path}`);
  }

  if (isApiError(parsed)) {
    const message = parsed.message ?? parsed.mensagem;
    throw new IxcApiError(path, typeof message === "string" ? message : undefined);
  }
  return parsed as T;
}

function isApiError(value: unknown): value is { message?: unknown; mensagem?: unknown } {
  return typeof value === "object" && value !== null && (value as { type?: unknown }).type === "error";
}

function isTimeout(error: unknown): boolean {
  const name = (error as { name?: unknown } | null)?.name;
  return name === "TimeoutError" || name === "AbortError";
}

async function readLimited(response: Response, maxBytes: number, path: string): Promise<string> {
  const tooLarge = () => new IxcError(`Resposta de /${path} excede o limite de ${maxBytes} bytes`);

  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) {
    await response.body?.cancel().catch(() => undefined);
    throw tooLarge();
  }
  if (!response.body) return "";

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
    if (received > maxBytes) {
      await reader.cancel().catch(() => undefined);
      throw tooLarge();
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}
