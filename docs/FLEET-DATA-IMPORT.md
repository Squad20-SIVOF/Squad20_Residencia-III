# Importação manual de frota

O importador cadastra veículos, motoristas e vínculos em uma única transação. Ele não roda durante build, deploy ou inicialização da API. A operação exige um arquivo JSON preenchido fora do repositório e a confirmação explícita `--apply`.

## Preparação

1. Confirme que `backend/.env` ou o `.env` da raiz aponta para o banco pretendido. Não copie a URL para o terminal, chat ou arquivo versionado.
2. Execute `npm run migrate:up` na pasta `backend` e confira que as migrations pendentes foram aplicadas no banco pretendido. O importador também verifica a presença das colunas exigidas antes de iniciar a escrita.
3. Copie `backend/scripts/fleet-import.template.json` para uma pasta fora do repositório e preencha com dados autorizados. Nunca adicione a cópia preenchida ao Git.
4. Revise com o responsável pela frota os campos que não constem na planilha de origem. O importador recusa registros incompletos; ele não inventa CPF, combustível, quilometragem, frota ou situação.

## Campos

Cada item de `vehicles` precisa conter os campos obrigatórios da API (`placa`, `modelo`, `tipo_combustivel`, `capacidade_maxima`, `quilometragem`, `ultimo_km_alertado`) e também `frota` (`Administrativa`, `Assistencial`, `Operacional` ou `SVO`) e `ativo` (`true`/`false`). Pode incluir `identificacao`, `marca`, `proxima_vistoria` (`YYYY-MM-DD`), `checklist_vistoria`, `teto_gasto_mensal`, `exclusivo_svo` e `foto`.

Cada item de `drivers` precisa conter `nome`, `cpf` válido, `cnh` de 11 dígitos, `categoria` (`ACC`, `A`, `B`, `C`, `D`, `E`, `AB`, `AC`, `AD` ou `AE`), `validade_cnh` (`YYYY-MM-DD`), `frota`, `ativo` (`true`/`false`), `motorista_coringa` (`true`/`false`) e `veiculos` (lista de placas; use `[]` se não houver vínculo). Telefone, e-mail e foto são opcionais. O arquivo e o próprio banco contêm dados pessoais; restrinja acesso e retenção conforme as regras da organização.

Para demonstrações sintéticas, use nomes e identificações com prefixo `DEMO`, mantenha veículos e motoristas inativos, não associe esses cadastros a contas reais e não use dados de pessoas reais. Esses registros permanecem identificáveis na listagem e devem ser removidos quando a demonstração terminar.

As fotos seguem o formato validado pelo CRUD (`data:image/jpeg;base64,...` ou PNG), até 5 MB por imagem. Para evitar arquivos grandes no repositório, mantenha o JSON preenchido em armazenamento local restrito e apague-o conforme a política de retenção após a importação.

## Execução e comportamento

```powershell
cd backend
npm run import:fleet -- --file "C:\caminho\restrito\frota.json" --apply
```

O caminho deve ficar fora do repositório. Sem `--apply`, sem `--file`, com campos inválidos, chaves duplicadas, placa/CPF/CNH já cadastrados com dados diferentes, referência a veículo ausente/inativo ou migrations pendentes, a operação é recusada. Qualquer falha antes do `COMMIT` desfaz a transação inteira.

Reexecutar o mesmo arquivo não duplica os cadastros nem vínculos: registros existentes só são aceitos quando os dados fornecidos coincidem. O importador não atualiza nem apaga registros existentes e não remove vínculos não listados. Para corrigir cadastro existente, use o CRUD autorizado e não tente sobrescrevê-lo pelo importador.

O importador cria registros em `motoristas` e não cria contas de login em `usuarios`, não atribui perfis e não concede permissões. Para acesso ao app, a associação de conta/perfil continua sendo feita em **Usuários e permissões**. O formulário atualmente disponível não contém CPF dos motoristas; também não fornece alguns campos exigidos dos veículos. Complete e valide os dados faltantes com a equipe responsável antes de executar.
