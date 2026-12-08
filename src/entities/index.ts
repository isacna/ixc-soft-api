import { boletoEntity } from "./boleto.js";
import { clienteEntity } from "./cliente.js";
import { contratoEntity } from "./contrato.js";
import { osEntity } from "./os.js";
import { loginEntity } from "./login.js";
import { filialEntity } from "./filial.js";
import { planoEntity } from "./plano.js";
import { atendimentoEntity } from "./atendimento.js";
import { onuEntity } from "./onu.js";
import type { EntityClient } from "../core/entity.js";

/**
 * Registry of all entities. Add an entity by declaring it in its own file and
 * adding one line here — the typed namespace on `IXC` follows automatically.
 */
export const registry = {
  boleto: boletoEntity,
  cliente: clienteEntity,
  contrato: contratoEntity,
  os: osEntity,
  login: loginEntity,
  filial: filialEntity,
  plano: planoEntity,
  atendimento: atendimentoEntity,
  onu: onuEntity,
} as const;

export type Registry = typeof registry;

/** Maps the registry to the typed namespaces merged onto the `IXC` class. */
export type Namespaces = {
  [K in keyof Registry]: EntityClient<Registry[K]>;
};
