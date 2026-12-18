// Publicacao do painel /admin (correcao de seguranca, 18/12/2026).
// Antes este arquivo guardava um token do GitHub no navegador e publicava
// direto por ele. Isso acabou: quem publica e o servidor
// (/api/save-site-data, com o token de sessao do painel), chamado pela
// funcao salvarTudoGlobal em admin/index.html.
// Nenhuma senha ou token fica salvo neste arquivo ou no navegador.

async function loadSiteData() {
  try {
    const r = await fetch('/site_data.json?_=' + Date.now());
    return await r.json();
  } catch (e) { return null; }
}

// Mantida por compatibilidade: nao publica nada (o servidor publica).
async function saveSiteData() {
  return false;
}
