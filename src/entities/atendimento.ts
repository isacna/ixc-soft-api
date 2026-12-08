import { defineEntity, op } from "../core/entity.js";
import { buildGridParam, GridFilter } from "../core/filters.js";

/** Atendimento (ticket) — tabela `su_ticket`. Subconjunto útil das colunas. */
const atendimentoRecord = {
  id: { type: "string", description: "ID do atendimento" },
  protocolo: { type: "string", optional: true },
  tipo: { type: "string", optional: true, description: "C=cliente, E=estrutura" },
  id_cliente: { type: "string", optional: true },
  id_login: { type: "string", optional: true },
  id_contrato: { type: "string", optional: true },
  id_filial: { type: "string", optional: true },
  id_assunto: { type: "string", optional: true },
  id_ticket_setor: { type: "string", optional: true },
  id_responsavel_tecnico: { type: "string", optional: true },
  titulo: { type: "string", optional: true },
  prioridade: { type: "string", optional: true },
  su_status: { type: "string", optional: true, description: "Status do atendimento" },
  status: { type: "string", optional: true },
  data_criacao: { type: "string", optional: true },
  data_ultima_alteracao: { type: "string", optional: true },
} as const;

export const atendimentoEntity = defineEntity({
  name: "atendimento",
  table: "su_ticket",
  description: "Atendimentos (tickets) do suporte.",
  record: atendimentoRecord,
  ops: {
    list: op({
      input: {
        idCliente: { type: "number", optional: true, description: "Filtra por cliente" },
        idContrato: { type: "number", optional: true, description: "Filtra por contrato" },
        status: { type: "string", optional: true, description: "Filtra por su_status" },
        rp: { type: "number", optional: true },
      },
      toBody: (v) => {
        const filters: GridFilter[] = [];
        if (v.idCliente) filters.push({ field: "su_ticket.id_cliente", value: v.idCliente });
        if (v.idContrato) filters.push({ field: "su_ticket.id_contrato", value: v.idContrato });
        if (v.status) filters.push({ field: "su_ticket.su_status", value: v.status });
        const body: Record<string, unknown> = {
          rp: String(v.rp ?? 100),
          sortname: "su_ticket.id",
          sortorder: "desc",
        };
        if (filters.length) body.grid_param = buildGridParam(filters);
        return body;
      },
      description: "Lista atendimentos (su_ticket), por cliente, contrato e/ou status.",
    }),
    get: op({
      input: { id: { type: "number", description: "ID do atendimento" } },
      toBody: (v) => ({ qtype: "su_ticket.id", query: String(v.id), oper: "=" }),
      description: "Obtém um atendimento por id.",
    }),
  },
});
