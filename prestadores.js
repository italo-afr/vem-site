(() => {
  const origem = origemContato(new URLSearchParams(location.search).get('origem')) || 'prestadores';

  for (const link of document.querySelectorAll('[data-origem-link]')) {
    const destino = new URL(link.href);
    destino.searchParams.set('origem', origem);
    link.href = destino.href;
  }

  for (const link of document.querySelectorAll('[data-wa]')) {
    link.href = CONTATO.url(link.dataset.wa, origem);
    if (!CONTATO.whatsappDisponivel) link.textContent = 'Pedir orçamento por e-mail';
  }
})();
