import { IxcConfigError } from "./errors.js";

export interface IxcCredentials {
  /** `"Basic <base64>"` ou o token cru do IXC no formato `"id:hash"`. */
  token?: string;
  username?: string;
  password?: string;
}

export interface IxcOptions {
  /** Endereço do IXC, ex.: `https://ixc.provedor.com.br` (com ou sem `/webservice/v1`). */
  url: string;
  credentials: IxcCredentials;
  /** Tempo máximo por requisição. Padrão: 30000 ms. */
  timeoutMs?: number;
  /** Tamanho máximo aceito para o corpo da resposta. Padrão: 64 MiB. */
  maxResponseBytes?: number;
  /**
   * Permite `http://`. A autenticação é Basic: sem TLS o token trafega em texto
   * puro. Use apenas em rede interna/de testes. Padrão: false.
   */
  allowInsecureHttp?: boolean;
  /** `fetch` alternativo (testes, proxy corporativo). Padrão: `globalThis.fetch`. */
  fetch?: typeof fetch;
}

export const DEFAULT_TIMEOUT_MS = 30_000;
export const DEFAULT_MAX_RESPONSE_BYTES = 64 * 1024 * 1024;

const API_SUFFIX = /\/webservice\/v1$/;

/** Valida a URL do IXC e devolve a base terminada em `/webservice/v1`. */
export function resolveBaseUrl(url: string, allowInsecureHttp = false): string {
  let parsed: URL;
  try {
    parsed = new URL(typeof url === "string" ? url.trim() : "");
  } catch {
    throw new IxcConfigError("URL do IXC inválida: informe algo como https://ixc.provedor.com.br");
  }

  if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && allowInsecureHttp)) {
    throw new IxcConfigError(
      "A URL do IXC precisa usar https:// (o token é enviado em todo request). " +
        "Para http:// em rede interna, passe allowInsecureHttp: true."
    );
  }
  if (parsed.username || parsed.password) {
    throw new IxcConfigError("Não coloque usuário/senha na URL: use `credentials`.");
  }
  if (parsed.search || parsed.hash) {
    throw new IxcConfigError("A URL do IXC não pode ter query string nem fragmento.");
  }

  const path = parsed.pathname.replace(/\/+$/, "").replace(API_SUFFIX, "");
  return `${parsed.origin}${path}/webservice/v1`;
}

/** Monta o header `Authorization` a partir das credenciais. */
export function resolveToken(credentials: IxcCredentials): string {
  const { token, username, password } = credentials ?? {};
  let header: string;

  if (username && password) {
    header = `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}`;
  } else if (typeof token === "string" && token.trim()) {
    const value = token.trim();
    header = /^Basic\s+\S/i.test(value) ? value : `Basic ${Buffer.from(value).toString("base64")}`;
  } else {
    throw new IxcConfigError("Credenciais ausentes: informe `token` ou `username` + `password`.");
  }

  if (/[\r\n]/.test(header)) {
    throw new IxcConfigError("Credenciais inválidas: contêm quebra de linha.");
  }
  return header;
}

const RESOURCE = /^[A-Za-z][A-Za-z0-9_]{0,99}$/;
const RECORD_ID = /^[0-9]{1,20}$/;

/**
 * Nome de tabela ou endpoint de ação. Só letras, dígitos e `_`: impede que um
 * valor vindo de fora (`../`, `?`, `#`, `//host`) mude o destino do request.
 */
export function assertResource(name: unknown): string {
  if (typeof name !== "string" || !RESOURCE.test(name)) {
    throw new IxcConfigError("Nome de tabela/endpoint inválido: use apenas letras, números e _.");
  }
  return name;
}

/** ID numérico de registro, usado em `PUT/DELETE /{tabela}/{id}`. */
export function assertRecordId(id: unknown): string {
  const value = typeof id === "number" ? String(id) : id;
  if (typeof value !== "string" || !RECORD_ID.test(value)) {
    throw new IxcConfigError("ID de registro inválido: informe um número inteiro positivo.");
  }
  return value;
}
