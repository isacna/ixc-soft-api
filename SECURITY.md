# Segurança

## Reportar uma vulnerabilidade

Não abra issue pública. Use **Security → Report a vulnerability** neste repositório
(GitHub Private Vulnerability Reporting) ou escreva para isac_na@hotmail.com.

## Versões suportadas

| Versão | Suporte |
| ------ | ------- |
| 3.x    | sim     |
| ≤ 2.x  | não — atualize para a 3.x |

## Incidente de novembro de 2026

Em 11 e 12/nov/2026 um invasor com acesso de escrita a este repositório adicionou
um script `.ci-*.sh` e um `postinstall` no `package.json`, e os removeu segundos
depois. O script coletava credenciais do ambiente onde `npm install`/`npm ci`
rodasse (variáveis de ambiente, `~/.npmrc`, `~/.ssh`, credenciais de nuvem) e as
enviava para fora.

- **Pacote no npm:** nenhuma versão foi publicada nesse período. A última versão
  no registro (2.1.0, fev/2026) é anterior ao incidente e seu tarball não contém
  scripts de instalação. Em 12/nov/2026 todas as versões ≤ 2.1.0 foram marcadas
  como *deprecated* no registro.
- **Quem pode ter sido afetado:** quem instalou o pacote **direto do GitHub**
  (`npm install isacna/ixc-soft-api` ou `github:`/`git+https:`) ou rodou
  `npm install`/`npm ci` em um clone nos commits `a86b194` ou `18bbb88`.
  Nesse caso, considere expostas todas as credenciais daquela máquina e troque-as.
- Os commits continuam no histórico de propósito, como registro do ocorrido. A
  árvore a partir de `4eea3f5` não contém o script.

## O que o SDK garante (3.x)

- Só fala com o host configurado: nomes de tabela/endpoint e ids são validados e
  redirects HTTP são recusados, então o header `Authorization` não é reenviado a
  outro endereço.
- Exige `https://` (o token do IXC é Basic Auth); `http://` só com
  `allowInsecureHttp: true`.
- O token fica em campo privado: não aparece em `console.log`, `JSON.stringify`
  nem em mensagens de erro. Mensagens de erro também não incluem o corpo das
  respostas, que carrega dados pessoais de clientes.
- Timeout e limite de tamanho de resposta em toda chamada.
- Zero dependências de runtime.

## Recomendações de uso

- Crie no IXC um usuário de API **só para a integração**, com as permissões mínimas
  e, se possível, restrição de IP. O token dá acesso a dados pessoais e financeiros.
- Guarde o token em variável de ambiente ou cofre de segredos; nunca no código.
- Use o SDK apenas no servidor. Em navegador/app o token ficaria exposto ao usuário.
- Se você expõe o SDK a entradas de terceiros (formulário, chatbot, servidor MCP),
  valide do seu lado **quem** pode consultar **qual** cliente: o SDK não faz
  controle de acesso por registro.
- Instale com scripts desabilitados: `npm install --ignore-scripts api-ixc-soft`.
  O pacote não precisa de nenhum script de instalação.
