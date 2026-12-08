import { defineEntity, idAction, op } from "../core/entity.js";
import { buildGridParam, GridFilter } from "../core/filters.js";

/**
 * Cliente fibra / ONU — tabela `radpop_radio_cliente_fibra`. As credenciais da ONU
 * (`login_onu_cliente`, `senha_onu_cliente`) ficam de fora do descritor de propósito.
 */
const onuRecord = {
  id: { type: "string", description: "ID do cliente fibra" },
  nome: { type: "string", optional: true },
  id_contrato: { type: "string", optional: true },
  id_login: { type: "string", optional: true },
  id_transmissor: { type: "string", optional: true, description: "OLT" },
  id_caixa_ftth: { type: "string", optional: true },
  porta_ftth: { type: "string", optional: true },
  mac: { type: "string", optional: true },
  ponid: { type: "string", optional: true },
  onu_numero: { type: "string", optional: true },
  onu_tipo: { type: "string", optional: true },
  sinal_rx: { type: "string", optional: true },
  sinal_tx: { type: "string", optional: true },
  temperatura: { type: "string", optional: true },
  data_sinal: { type: "string", optional: true },
  causa_ultima_queda: { type: "string", optional: true },
  distancia_onu: { type: "string", optional: true },
} as const;

export const onuEntity = defineEntity({
  name: "onu",
  table: "radpop_radio_cliente_fibra",
  description: "Clientes fibra (ONUs).",
  record: onuRecord,
  ops: {
    list: op({
      input: {
        idContrato: { type: "number", optional: true, description: "Filtra por contrato" },
        idLogin: { type: "number", optional: true, description: "Filtra por login" },
        mac: { type: "string", optional: true, description: "MAC/serial exato" },
        rp: { type: "number", optional: true },
      },
      toBody: (v) => {
        const filters: GridFilter[] = [];
        if (v.idContrato) filters.push({ field: "radpop_radio_cliente_fibra.id_contrato", value: v.idContrato });
        if (v.idLogin) filters.push({ field: "radpop_radio_cliente_fibra.id_login", value: v.idLogin });
        if (v.mac) filters.push({ field: "radpop_radio_cliente_fibra.mac", value: v.mac });
        const body: Record<string, unknown> = { rp: String(v.rp ?? 100) };
        if (filters.length) body.grid_param = buildGridParam(filters);
        return body;
      },
      description: "Lista ONUs (radpop_radio_cliente_fibra), por contrato, login e/ou MAC.",
    }),
    get: op({
      input: { id: { type: "number", description: "ID do cliente fibra" } },
      toBody: (v) => ({ qtype: "radpop_radio_cliente_fibra.id", query: String(v.id), oper: "=" }),
      description: "Obtém uma ONU por id.",
    }),
  },
  actions: {
    potencia: idAction("botao_rel_22991", "id", "Consulta potência/resumo da ONU na OLT."),
    reiniciar: idAction("radpop_radio_cliente_fibra_26379", "id", "Reinicia (reboot) a ONU."),
  },
});
