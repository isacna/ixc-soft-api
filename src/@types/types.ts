import type { IxcOperator } from "../core/filters.js";

export type SortOrder = "asc" | "desc";

/** Corpo de um `listar` simples (um único filtro `qtype`/`query`/`oper`). */
export interface BodyRaw {
  /** `tabela.coluna`, ex.: "cliente.id" */
  qtype: string;
  query?: string;
  oper: IxcOperator;
  page?: string;
  rp?: string;
  sortname?: string;
  sortorder?: SortOrder;
  /** Filtros compostos já serializados (ver `buildGridParam`). */
  grid_param?: string;
}

/** Um filtro do `grid_param`, no formato cru do IXC. */
export interface FilterParams {
  /** `tabela.coluna` */
  TB: string;
  OP: IxcOperator;
  P: string;
  C: "AND" | "OR";
  G: string;
}

export interface ListFilterOptions {
  page?: number;
  /** Registros por página. Padrão: 100000 (compatível com versões anteriores). */
  rp?: number;
  sortname?: string;
  sortorder?: SortOrder;
}

export interface IxcListResponse<T = Record<string, unknown>> {
  /** "success" quando há registros; "error" quando a consulta volta vazia. */
  status: "success" | "error";
  total: number;
  registros: T[];
}

export interface IxcReadResponse<T = Record<string, unknown>> {
  status: "success" | "error";
  /** `null` quando o id não existe. */
  registro: T | null;
}

export interface IxcMutationResponse {
  status?: string;
  type?: string;
  message?: string;
  /** ID do registro criado/alterado, quando o IXC devolve. */
  id?: string;
  /** Resposta completa do IXC. */
  data: Record<string, unknown>;
}

export interface IxcActionOptions {
  method?: "POST" | "PUT" | "DELETE";
  /** ID do registro, para endpoints no formato `/{endpoint}/{id}`. */
  id?: string | number;
  /** Envia o header `ixcsoft: listar` (alguns endpoints de consulta exigem). */
  listar?: boolean;
}
