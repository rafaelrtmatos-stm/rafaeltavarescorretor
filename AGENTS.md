# Regras do site rafaeltavarescorretor.com.br

Toda página nova de empreendimento, e toda alteração em página existente, segue o padrão da página do **Paes de Carvalho** (`paes/index.html`), que é a página-modelo. Não inventar layout novo por página.

## Roteiro padrão da página de empreendimento

Nesta ordem:

1. **Hero (topo)** — foto real do empreendimento, faixa com cidade/estado, título, texto curto com entrada e parcela, botão "Falar no WhatsApp" e botão "Ver mapa dos lotes".
2. **Bloco de valores** — entrada, valor da parcela e quantidade de parcelas.
3. **Mapa dos lotes** — mapa de implantação vindo do Supabase (projeto Rumo ao Milhão), com legenda Disponível/Reservado/Vendido, contagens e o botão **"Toque para abrir em tela cheia"** sobre o mapa de lotes. Esse botão é no mapa de lotes, **nunca** no iframe de localização do Google.
4. **Onde fica** — iframe de localização do Google Maps, mantendo só o botão de expandir que já existe nele.
5. **FAQ — Perguntas frequentes** — as 12 perguntas do Paes de Carvalho, com as respostas adaptadas aos valores daquele empreendimento:
   1. Qual o valor da entrada?
   2. Qual o valor das parcelas?
   3. Em quantas vezes posso pagar?
   4. Qual o tamanho dos lotes?
   5. Precisa consultar SPC ou Serasa?
   6. Como posso pagar?
   7. Tem energia elétrica?
   8. Tem abastecimento de água?
   9. Posso construir?
   10. Como é o acesso?
   11. Onde fica o empreendimento?
   12. Como faço para visitar e escolher meu lote?
6. **Chamada final pro WhatsApp** — (93) 99233-2012, com Rafael Tavares.

## Hero no celular (tamanho padrão)

- O conteúdo do hero começa a **4 cm do topo** da tela: `padding: 4cm 16px 36px` no `.hero-content` dentro de `@media (max-width: 768px)`.
- Ordem no hero: faixa, **título primeiro**, texto, e os botões logo abaixo — tudo visível na primeira tela, sem precisar rolar. Botão nunca antes do título.
- Degradê escuro atrás do texto e dos botões continua sempre; o botão "Ver mapa dos lotes" nunca pode ficar quase transparente (fundo escuro translúcido, borda e texto dourados, legível sobre a foto).
- Título mobile: `font-size: clamp(36px, 9vw, 50px)`. Botões em coluna, largura `min(320px, 100%)`.
- Espaçamentos mobile exatos do Paes (não aumentar): faixa `.hero-tag` com `margin-bottom: 16px`; título `.hero-title` com `margin-bottom: 14px`; texto `.hero-sub` com `font-size: 13.5px`, `padding: 14px 18px` e `margin-bottom: 18px` — ou seja, 18px entre o texto e o primeiro botão; botões `.hero-btns` com `gap: 12px` entre um e outro e `margin: 0`. Seções mobile: `padding: 56px 20px`.
- O layout de computador não muda por causa do ajuste mobile.
- Referência exata do CSS: bloco `@media(max-width:768px)` de `paes/index.html`. Copiar de lá em vez de recriar.

## Reajuste anual

- **Com reajuste anual:** Mararu Ville 1ª Etapa, Mararu Ville 2ª Etapa e Bela Vista do Mararu — somente esses três. O FAQ deles ganha uma pergunta a mais: "As parcelas têm reajuste?" — sim, reajuste anual conforme contrato.
- **Sem reajuste (parcelas fixas):** todos os demais empreendimentos, no padrão do Paes de Carvalho. Não colocar pergunta de reajuste no FAQ deles e não prometer parcela fixa nos três com reajuste.

## Sem repetição

- Cada informação aparece no máximo 2 vezes na página: uma no topo/seção própria e outra no FAQ.
- Quando o FAQ entrar numa página, retirar os blocos repetidos do meio da página (entrada/parcela repetidos, textos soltos de SPC/Serasa, energia, água, como pagar, como visitar).
- Não repetir a mesma pergunta em duas seções.

## Conteúdo e aprovação

- Foto do empreendimento é sempre foto real dele, nunca imagem gerada de outro lugar.
- Não inventar preço, entrada, parcela, tamanho de lote nem infraestrutura: usar só dado confirmado pelo Rafael ou já publicado na página. Dado faltando fica pendente, não chutado.
- Nada é publicado, enviado ou gasto sem aprovação do Rafael. Mudança de página é mostrada antes, aplicada por etapas e conferida ao vivo depois (o site publica sozinho a partir da branch `main`; conferir em `www.rafaeltavarescorretor.com.br`).
- Lote nunca volta para "disponível" sem o Rafael pedir.

## Rolagem suave nos botões internos

- Botões de âncora internos ("Ver Tabela de Preços", "Ver Mapa de Lotes", "Ver Fotos e Vídeos" etc., links `href^="#"`) rolam a página de forma suave em cerca de **1 segundo** (animação JS de ~1000ms com easing), em vez de pular de uma vez — o cliente vê a página deslizando e percebe o que tem nela.
- Respeitar `prefers-reduced-motion`: nesse caso, sem animação.

## Contador de visitas

- Instalado em 18/12/2026. Toda página pública nova nasce contando visita: ou carrega `/assets/lead-modal.js` (que já dispara o contador) ou inclui o snippet `navigator.sendBeacon('/api/visita', ...)` antes de `</body>`, igual ao Paes.
- A gravação é na tabela `site_visitas` do Supabase do Rumo ao Milhão, via `api/visita.js`. Não grava IP puro nem cookie; `visitante_hash` é hash diário anônimo.
- Não colocar contador em página admin nem em reserva interna.

## Painel ADM e conteúdo editável

- Painel em `/admin/` (atalho `/adm` redireciona). Login validado no servidor (`api/admin-login.js`, senha só na variável `ADMIN_PANEL_PASSWORD` da Vercel).
- O conteúdo editável da página inicial mora no Supabase, tabela `site_config`, chave `site_data` (o formulário/chat é a chave `chat_contato`). Salvar no painel grava via `api/save-site-data.js` → RPC `salvar_site_config` e vale na home na hora; `/site_data.json` é só reserva se o banco falhar. Não voltar a depender de token do GitHub no navegador para publicar.
- Visitas: aba "Visitas do Site" no painel, via RPC `visitas_resumo` protegida pela senha do admin. Leads do formulário gravam em `site_leads` via `api/leads.js` e são geridos na aba Leads via RPCs `leads_listar/atualizar/excluir`.
- Páginas de empreendimento ainda são HTML fixo (preço, FAQ e textos no código; só o mapa de lotes vem do Supabase). Para torná-las editáveis pelo painel, migrar os dados de cada uma para `site_config` e fazer a página ler de lá, uma por vez, no padrão do Paes.

## Padrão visual e organização do painel ADM

- Visual profissional e limpo (redesenhado em 18/12/2026): fundo claro, menu lateral e cabeçalho em verde escuro (`#0b3d2e`), dourado (`#c9a227`) só como destaque, cartões brancos, formulários alinhados e botões consistentes. Nada de tema escuro genérico.
- Menu agrupado nesta ordem: **Visão geral** (Início, com cartões de visitas/leads e atalhos) → **Atendimento** (Leads e contatos, Visitas do site, Botão do WhatsApp) → **Site** (Dados do corretor, Capa, Textos e rodapé, Lançamento Mararu, Mapa e pinos, Números, Diferenciais, Depoimentos) → **Empreendimentos e regiões** → **Sistema** (Histórico e backup, GitHub, Alterar senha, Sair).
- Sem emoji como ícone de menu, título ou barra do celular: texto limpo. Barra inferior do celular: Início, Leads, Visitas, Menu, Salvar.
- O painel abre na Visão geral. Função nova entra no grupo certo do menu, com nome em português claro (o que a pessoa faz, não jargão), e reaproveita os estilos existentes (camada `adm-profissional` no `admin/index.html`) em vez de criar visual próprio.
- Não remover função existente ao reorganizar; login, salvamento no banco, leads, visitas e mapa continuam como estão.
- Interface do ADM sem ícones de emoji em lugar nenhum (Rafael não gostou, 18/12/2026): títulos, botões, avisos e opções só com texto limpo; botão que era só ícone vira texto (Editar/Excluir) ou ícone de linha SVG simples. Emoji só permanece onde é conteúdo editável do site/WhatsApp (ícone da região, diferenciais, mensagens ao cliente).
- Tela **Visitas do site**: seletor de período (Hoje / 7 dias / 30 dias / Este mês / Total) comandando o ranking "Páginas mais acessadas", a origem e celular x computador, com o período escrito no título. O ranking lista **todas** as páginas com contador (16), inclusive as zeradas no período, com nome amigável + caminho, ordenadas por visitas. RPC `visitas_resumo(p_senha, p_periodo)` no Supabase, mesma checagem de senha, fuso America/Santarem.
