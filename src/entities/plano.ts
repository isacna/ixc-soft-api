import { defineEntity, op } from "../core/entity.js";
import { buildGridParam, GridFilter } from "../core/filters.js";

/** Plano de venda — tabela `vd_contratos`. */
const planoRecord = {
  id: { type: "string", description: "ID do plano" },
  nome: { type: "string", optional: true },
  descricao: { type: "string", optional: true },
  tipo: { type: "string", optional: true },
  valor_contrato: { type: "string", optional: true },
  ativo: { type: "string", optional: true, description: "S/N" },
  id_filial: { type: "string", optional: true },
  fidelidade: { type: "string", optional: true },
} as const;

export const planoEntity = defineEntity({
  name: "plano",
  table: "vd_contratos",
  description: "Planos de venda.",
  record: planoRecord,
  ops: {
    list: op({
      input: {
        nome: { type: "string", optional: true, description: "Contém no nome" },
        ativo: { type: "string", optional: true, description: "S/N" },
        rp: { type: "number", optional: true },
      },
      toBody: (v) => {
        const filters: GridFilter[] = [];
        if (v.ativo) filters.push({ field: "vd_contratos.ativo", value: v.ativo });
        if (v.nome) filters.push({ field: "vd_contratos.nome", value: v.nome, operator: "L" });
        const body: Record<string, unknown> = { rp: String(v.rp ?? 100) };
        if (filters.length) body.grid_param = buildGridParam(filters);
        return body;
      },
      description: "Lista planos de venda (vd_contratos), por nome e/ou ativo.",
    }),
    get: op({
      input: { id: { type: "number", description: "ID do plano" } },
      toBody: (v) => ({ qtype: "vd_contratos.id", query: String(v.id), oper: "=" }),
      description: "Obtém um plano de venda por id.",
    }),
  },
});
