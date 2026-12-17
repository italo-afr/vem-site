(() => {
  const dialog = document.querySelector('#vb');
  if (!dialog?.showModal || typeof CONTATO === 'undefined') return;
  const log = dialog.querySelector('#vb-log');
  const choices = dialog.querySelector('#vb-choices');
  const form = dialog.querySelector('form');
  const input = form.querySelector('input');
  const human = dialog.querySelector('#vb-human');
  const services = [
    ['Criar um site', 'Qual é o ramo do seu negócio?', 'O que o visitante deve fazer no site?', 'Qual formato você prefere?'],
    ['Melhorar meu site', 'Qual é o endereço público do site? Se preferir, digite “pular”.', 'O que você quer melhorar?'],
    ['Suporte técnico', 'O que parou de funcionar?', 'Desde quando isso acontece?'],
    ['Loja virtual', 'Que produtos você vende?', 'Quantos produtos quer cadastrar no início?'],
    ['Sistema sob medida', 'Qual tarefa você quer automatizar?', 'Quem vai usar o sistema?']
  ];
  const menu = [...services.map(s => s[0]), 'Preços e prazos'];
  const formats = ['Landing page', 'Site institucional', 'Preciso de orientação'];
  const catalog = ['landing', 'institucional', 'loja'].map(id => TIPOS.find(p => p.id === id));
  const price = p => p.nome + ' · R$ ' + p.mensal + '/mês por 12 meses · ' + p.dias + ' dias';
  let service, summary, step, options;

  function line(text, mine = false) {
    const p = document.createElement('p');
    if (mine) p.className = 'vb-me';
    p.textContent = text;
    log.append(p);
  }
  function ask(text, items = []) {
    const start = log.lastElementChild?.offsetTop;
    line(text);
    options = items;
    choices.replaceChildren();
    items.forEach((item, i) => {
      const button = document.createElement('button');
      button.textContent = (i + 1) + ' · ' + item;
      button.onclick = () => answer(String(i + 1));
      choices.append(button);
    });
    input.placeholder = items.length ? 'Digite um número' : 'Sua resposta';
    const body = choices.parentElement;
    body.scrollTop = start ? log.lastElementChild.offsetTop - log.offsetTop : 0;
  }
  function reset() {
    service = null;
    summary = [];
    step = 0;
    input.value = '';
    form.hidden = human.hidden = false;
    log.replaceChildren();
    ask('Olá! Sou o assistente virtual da Vem Site. Escolha uma opção para começar.', menu);
  }
  function finish(product) {
    if (product) summary.push('Estimativa com plano Básico: ' + price(product) + '. Extras podem mudar o valor e o prazo.');
    const text = ['Olá, Ítalo! Vim pelo Vem Bot.', ...summary].join('\n');
    form.hidden = human.hidden = true;
    ask('Confira a mensagem antes de continuar:\n\n' + text + '\n\nAtendimento: ' + CONFIG.horario + ' (Brasília). O pedido só chega quando você enviar no WhatsApp.');
    const link = document.createElement('a');
    link.href = CONTATO.url(text, new URLSearchParams(location.search).get('origem'));
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Continuar no WhatsApp ↗';
    choices.append(link);
    if (choices.parentElement.scrollHeight > choices.parentElement.clientHeight) {
      choices.parentElement.scrollTop = choices.parentElement.scrollHeight;
    }
  }
  function answer(text) {
    if (!text || form.hidden) return;
    input.value = '';
    if (/^menu$/i.test(text)) return reset();
    if (/^(0|humano|atendente)$/i.test(text)) return finish();
    const i = Number(text) - 1;
    if (options.length && (!/^[1-6]$/.test(text) || !options[i])) {
      return ask('Escolha uma das opções abaixo ou digite 0 para falar com o Ítalo.', options);
    }
    const value = options.length ? options[i] : text;
    line(value, true);
    if (!service) {
      if (i === 5) return ask(catalog.map(price).join('\n\n') + '\n\nPlano Básico incluído. Extras alteram o valor e o prazo. Qual serviço você procura?', menu);
      service = services[i];
      summary.push('Interesse: ' + service[0]);
      step = 1;
    } else {
      summary.push(service[step] + ' ' + value);
      if (++step === service.length) {
        return finish(service === services[3] ? catalog[2] : service === services[0] && i < 2 ? catalog[i] : null);
      }
    }
    ask(service[step], step === 3 ? formats : []);
  }
  form.onsubmit = event => { event.preventDefault(); answer(input.value.trim()); };
  human.onclick = () => finish();
  dialog.querySelector('#vb-reset').onclick = reset;
  dialog.querySelector('#vb-close').onclick = () => dialog.close();
  document.querySelectorAll('.vb-start').forEach(button => {
    button.hidden = false;
    button.onclick = () => {
      dialog.showModal();
      if (!log.childElementCount) reset();
    };
  });
})();
