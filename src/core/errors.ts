/**
 * Erros do SDK. Nenhuma mensagem inclui o token, o corpo enviado ou o corpo
 * bruto da resposta — respostas do IXC carregam dados pessoais de clientes e
 * mensagens de erro costumam ir parar em logs.
 */
export class IxcError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = new.target.name;
  }
}

/** Configuração inválida (URL, credenciais, nome de tabela/endpoint). */
export class IxcConfigError extends IxcError {}

/** O servidor respondeu com status HTTP fora de 2xx. */
export class IxcHttpError extends IxcError {
  readonly status: number;
  readonly path: string;

  constructor(status: number, path: string) {
    super(`IXC respondeu HTTP ${status} em /${path}`);
    this.status = status;
    this.path = path;
  }
}

/** A requisição excedeu `timeoutMs`. */
export class IxcTimeoutError extends IxcError {
  readonly path: string;

  constructor(path: string, timeoutMs: number) {
    super(`IXC não respondeu em ${timeoutMs}ms em /${path}`);
    this.path = path;
  }
}

/** HTTP 200, mas o IXC devolveu `type: "error"` (validação, permissão, etc.). */
export class IxcApiError extends IxcError {
  readonly path: string;

  constructor(path: string, message: string | undefined) {
    super(`IXC recusou a operação em /${path}: ${truncate(message ?? "erro sem mensagem")}`);
    this.path = path;
  }
}

function truncate(text: string, max = 300): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max)}…` : flat;
}
