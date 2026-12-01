# Roteamento orientado a eventos

## Serviços open source próprios

O backend integra com duas instâncias configuradas por ambiente:

- `GEOCODING_BASE_URL`: Nominatim, para resolver os endereços informados em coordenadas.
- `ROUTING_ENGINE_URL`: OSRM, para calcular o caminho pela malha viária e devolver geometria, distância e duração estimada.

O código não usa endpoints públicos por padrão. Para desenvolvimento local, as URLs no `.env.example` supõem que as instâncias estejam acessíveis em `127.0.0.1`. Em produção, configure endereços internos da infraestrutura do projeto e mantenha os serviços fora do acesso público direto.

Os dois projetos são open source e os dados OpenStreetMap são disponibilizados sob ODbL. A licença do software não inclui hospedagem: Nominatim e OSRM precisam de CPU, memória, disco, importação inicial de um recorte `.osm.pbf` e atualização periódica dos dados. Para reduzir o trabalho inicial, use um extrato regional que cubra todas as cidades atendidas pela frota.

O OSRM mantém imagens Docker oficiais e documenta a preparação de dados com `osrm-extract`, `osrm-partition` e `osrm-customize` antes de iniciar `osrm-routed` ([guia oficial](https://github.com/Project-OSRM/osrm-backend#using-docker)). O Nominatim requer PostgreSQL/PostGIS e uma importação inicial OSM ([manual oficial](https://nominatim.org/release-docs/latest/admin/Installation/)).

## Fluxo implementado

1. A pessoa informa origem e destino e aciona **Calcular rota real**; não há busca automática a cada tecla.
2. O backend resolve os endereços no Nominatim próprio e solicita a rota ao OSRM próprio.
3. A prévia guarda geometria e métricas com validade de 20 minutos. A tela mostra os endereços que o geocoder resolveu para conferência.
4. Ao enviar a solicitação, a rota é associada à solicitação e o evento `RotaSolicitacaoPlanejada` é inserido em `outbox_events`, na mesma transação. Se qualquer gravação falhar, a associação e o evento são revertidos juntos.

O evento não inclui os endereços nem as coordenadas. A geometria permanece na tabela `solicitacao_rotas` para apresentação do mapa. A tabela de outbox já existente registra as mudanças; a entrega desses eventos a consumidores assíncronos e o acompanhamento GPS contínuo são etapas posteriores.

## Aplicação

Depois de configurar as instâncias, aplique a migração com `npm run migrate:up` no diretório `backend`. O endpoint `POST /viagens/rotas/planejar` é autenticado e aceita quem tem `solicitacoes:criar` ou `viagens:gerenciar`. A API de criação exige `rota_id` válida, pertencente ao solicitante, ainda não usada e com os mesmos endereços.
