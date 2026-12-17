// Destino de contato e mensagem para revisar no WhatsApp ou por e-mail.
const CONTATO = (() => {
  const whatsappDisponivel = /^\d{12,13}$/.test(CONFIG.whatsapp) && !/0{8}/.test(CONFIG.whatsapp);
  // Nome curto da página atual, gravado em <body data-pagina> por ferramentas/marcar_paginas.py.
  const pagina = () => ((typeof document !== 'undefined' && document.body?.dataset.pagina) || '').trim();
  function url(texto, origem) {
    const codigo = origemContato(origem);
    const nome = pagina();
    // "Página:" diz em que página a pessoa clicou; "Origem:", de onde ela chegou ao site.
    const contexto = [nome && 'Página: ' + nome, codigo && 'Origem: ' + ORIGENS_CONTATO[codigo]].filter(Boolean);
    const mensagem = contexto.length ? `${texto}\n\n${contexto.join('\n')}` : texto;
    return whatsappDisponivel
      ? 'https://wa.me/' + CONFIG.whatsapp + '?text=' + encodeURIComponent(mensagem)
      : 'mailto:' + CONFIG.email + '?subject=' + encodeURIComponent('Pedido pelo site Vem Site') + '&body=' + encodeURIComponent(mensagem);
  }
  function normalizarSite(entrada) {
    const texto = entrada.trim();
    if (!texto || /\s/.test(texto)) return null;
    try {
      const site = new URL(/^[a-z][a-z\d+.-]*:(?!\d)/i.test(texto) ? texto : 'https://' + texto);
      return ['https:', 'http:'].includes(site.protocol) && site.hostname.includes('.') && !site.username && !site.password ? site.href : null;
    } catch { return null; }
  }
  return { whatsappDisponivel, url, normalizarSite };
})();
