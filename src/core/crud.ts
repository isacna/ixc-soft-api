import { IxcConfigError } from "./errors.js";
import { ixcCall, RequestContext } from "./transport.js";

/** Operações lógicas de CRUD expostas pelo motor de entidades. */
export type CrudOp = "list" | "get" | "create" | "update" | "delete";

/**
 * CRUD conforme a documentação oficial do IXC:
 * - listar:  POST   /{tabela}       + header `ixcsoft: listar`
 * - inserir: POST   /{tabela}
 * - editar:  PUT    /{tabela}/{id}  (o IXC espera todos os campos do registro)
 * - deletar: DELETE /{tabela}/{id}
 *
 * `get` é um `listar` filtrado por id — não existe verbo de leitura unitária.
 */
export function crudRequest<T = unknown>(
  ctx: RequestContext,
  table: string,
  op: CrudOp,
  body: Record<string, unknown> = {}
): Promise<T> {
  switch (op) {
    case "list":
    case "get":
      return ixcCall<T>(ctx, table, { ixcsoft: "listar", body });
    case "create":
      return ixcCall<T>(ctx, table, { body });
    case "update": {
      const { id, ...fields } = body;
      return ixcCall<T>(ctx, table, { method: "PUT", id: requireId(id), body: fields });
    }
    case "delete":
      return ixcCall<T>(ctx, table, { method: "DELETE", id: requireId(body.id) });
  }
}

function requireId(id: unknown): string | number {
  if (typeof id === "string" || typeof id === "number") return id;
  throw new IxcConfigError('Informe o "id" do registro.');
}
