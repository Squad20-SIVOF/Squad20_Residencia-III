# Atendimento SVO

## Solicitação externa

No Painel de Viagens, a gestão gera um link de uso único válido por 24 horas.
O mesmo controle está disponível no formulário interno para quem gerencia o SVO.
O formulário em `/svo/externo/:token` dispensa login e permite enviar os dados e documentos.
O token fica armazenado como hash. Links expirados, usados ou revogados não permitem novos envios nem consulta dos dados enviados.

O pedido aparece na fila SVO como `Registrada`, identificado como solicitação externa.
O atendente analisa e pode recusar com justificativa ou aprovar e despachar automaticamente.
A aprovação escolhe o primeiro motorista SVO/coringa disponível e um veículo exclusivo SVO,
seguindo a mesma regra do registro interno. Ela cria a viagem acompanhada pelo motorista
no aplicativo existente, sem uma etapa de seleção manual.
Se não houver um par disponível, o pedido continua registrado e o analista pode tentar novamente.

## Registro pelo atendente

Na última etapa do formulário interno, o registro com gestão SVO solicita
`encaminhar_automaticamente: true`. O backend seleciona o primeiro motorista
disponível da frota SVO ou coringa, com conta ativa no app e CNH compatível,
e um veículo ativo da frota SVO com `exclusivo_svo = true`.
A ordem é nome/id do motorista e modelo/id do veículo.

Criação, aprovação e viagem são gravadas na mesma transação. Sem um par elegível,
o sistema devolve conflito e nenhum atendimento é criado por essa operação.
O motorista acompanha e inicia/finaliza a viagem pelos controles existentes.
Uma leitura QR temporária não substitui a atribuição da viagem.

O botão de dados fictícios apenas preenche campos. A confirmação grava um chamado
e percorre o fluxo normal; use os cadastros de demonstração para esse teste.
O comando `npm run seed:svo-demo` inclui três veículos identificados como demonstração,
com duas vagas e exclusividade SVO. Não modifica veículos existentes.

## Localização

Ao completar logradouro, município e estado SE, o formulário consulta a busca
de endereços de Sergipe após uma pausa na digitação e marca o primeiro resultado.
O resultado é aproximado: o atendente ou solicitante confere e pode corrigir
o marcador manualmente. Editar o endereço invalida o ponto anterior.

## Banco

Migration `1795300000000_public-svo-links.sql`: registra a origem do atendimento
e cria os links públicos com expiração, revogação e consumo transacional.
