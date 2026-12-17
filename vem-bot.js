(() => {
  const dialog = document.querySelector('#vb');
  if (!dialog?.showModal || typeof CONTATO === 'undefined') return;
  const $ = id => dialog.querySelector('#vb-' + id);
  const form = $('form'), input = form.querySelector('input'), choices = $('choices');
  const services = [
    ['Criar um site', 'Qual é o ramo do seu negócio?', 'O que o visitante deve fazer no site?', 'Qual formato você prefere?'],
    ['Melhorar meu site', 'Qual é o endereço público do site? Se preferir, digite “pular”.', 'O que você quer melhorar?'],
    ['Suporte técnico', 'O que parou de funcionar?', 'Desde quando isso acontece?'],
    ['Loja virtual', 'Que produtos você vende?', 'Quantos produtos pretende cadastrar?'],
    ['Sistema sob medida', 'Qual tarefa você quer automatizar?', 'Quem vai usar o sistema?']
  ];
  const menu = [...services.map(s => s[0]), 'Preços e prazos', 'Pedir uma reunião'];
  const formats = ['Landing page', 'Site institucional', 'Preciso de orientação'];
  const clean = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const money = n => 'R$ ' + n.toLocaleString('pt-BR');
  const intent = t => {
    const q = clean(t);
    if (/reuniao|conversar por video|marcar horario|agendar (uma )?(conversa|call)/.test(q)) return 6;
    if (/fora do ar|invadid|suporte|erro|quebrou|parou/.test(q)) return 2;
    if (/melhor|lent[oa]|otimiz|manutenc|google|seo|migrar|atualizar/.test(q)) return 1;
    if (/loja|e-?commerce|vender (pela internet|online|produtos)|carrinho/.test(q)) return 3;
    if (/sistema|automatiz|integracao|\berp\b/.test(q)) return 4;
    if (/site|pagina|landing|institucional|consultorio|barbearia|restaurante/.test(q)) return 0;
    if (/prec[oa]|valor|prazo|quanto|orcamento/.test(q)) return 5;
    return -1;
  };
  const el = (parent, tag, text, cls) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    parent.append(node);
    return node;
  };
  let service, step, options, summary, product, extras, meeting, name, ref, mode;
  function line(text, mine = false) {
    return el($('log'), 'p', text, mine ? 'vb-me' : '');
  }
  function ask(text, items = []) {
    const question = line(text);
    options = items;
    choices.replaceChildren();
    items.forEach((item, i) => {
      const button = el(choices, 'button', (i+1)+' · '+item);
      button.onclick = () => answer(String(i+1));
    });
    input.placeholder = items.length ? 'Escreva ou escolha abaixo' : 'Sua resposta';
    $('body').scrollTop = question.offsetTop - $('log').offsetTop;
  }
  function reset() {
    service = product = null;
    summary = [];
    extras = new Set();
    name = meeting = '';
    ref = 'VB-' + crypto.randomUUID().slice(0,8).toUpperCase();
    step = 0;
    mode = 'menu';
    input.value = '';
    form.hidden = $('human').hidden = false;
    $('log').replaceChildren();
    ask('Olá! Sou o Vem Bot. Conte o que precisa ou escolha uma opção. Pode escrever, por exemplo, “quero vender produtos online”.', menu);
  }
  function quote() {
    if (!product) {
      if (![services[1],services[2]].includes(service)) return [];
      const request = clean(summary.filter(t=>!t.startsWith('Qual é o endereço')).join(' '));
      const id = /fora do ar|invadi|hackea/.test(request) ? 2 :
        /lento|lenta|velocidade|demora para/.test(request) ? 0 :
        /seo|aparecer no google/.test(request) ? 1 :
        /trocar de hospedagem|migrar hospedagem/.test(request) ? 3 : -1;
      const job=AVULSOS[id];
      return job ? ['Possível serviço: '+job.nome, 'Estimativa: '+money(job.preco)+' (avulso) · '+job.prazo+'. Sujeito à avaliação técnica.'] : [];
    }
    const c = calcularOrcamento({tipo:product.id, extras:0, adicionais:extras, plano:0});
    return [
      'Projeto: '+product.nome+' · '+product.desc,
      'Adicionais: '+(c.adds.map(a=>a.nome).join(', ') || 'nenhum'),
      'Estimativa: '+money(c.mensal)+'/mês por 12 meses ('+money(c.mensal*12)+' no total) ou '+money(c.avista)+' à vista.',
      'Prazo: '+c.dias+' dias após recebermos os materiais combinados. Plano Básico incluído no primeiro ano.'
    ];
  }
  // O calendário indica preferências dentro do expediente. Só o responsável confirma a reserva.
  function slots() {
    const clock = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
    const now = Object.fromEntries(clock.formatToParts(new Date()).map(p=>[p.type,p.value]));
    const start = Date.UTC(+now.year,+now.month-1,+now.day,+now.hour,+now.minute);
    const results = [];
    for (let i=0;i<10;i++) {
      const day = new Date(start+i*86400000);
      const weekday = day.toLocaleDateString('en-US',{weekday:'long',timeZone:'UTC'});
      const schedule = CONFIG.horarios.find(h=>h.dias.includes(weekday));
      if (!schedule) continue;
      const minutes = t => Number(t.slice(0,2))*60 + Number(t.slice(3));
      const date = day.toLocaleDateString('pt-BR',{timeZone:'UTC',weekday:'short',day:'2-digit',month:'2-digit',year:'numeric'});
      for (let m=minutes(schedule.abre);m+30<=minutes(schedule.fecha);m+=30) {
        if (i===0 && m < +now.hour*60 + +now.minute + 60) continue;
        results.push(date+' às '+String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0'));
      }
    }
    return results;
  }
  function refresh() {
    const available = slots();
    if (meeting && !available.includes(meeting)) meeting = '';
    choices.replaceChildren();
    function field(label,tag) {
      const wrap = el(choices,'label',label,'vb-field');
      return el(wrap,tag);
    }
    function draw() {
      const lines = ['Olá, Ítalo! Vim pelo Vem Bot. '+ref,
        name.trim() && 'Nome: '+name.trim(), 'Interesse: '+(service?.[0] || (meeting?'Reunião':'Atendimento humano')),
        ...summary, ...quote(), meeting && 'Reunião a confirmar: '+meeting+' (Brasília, 30 min)'].filter(Boolean);
      const text = lines.join('\n');
      preview.textContent = text;
      link.href = CONTATO.url(text,new URLSearchParams(location.search).get('origem'));
      return lines;
    }
    if (product) {
      const group = el(choices,'fieldset');
      el(group,'legend','Personalize o orçamento');
      ADICIONAIS.forEach(a=>{
        const label = el(group,'label');
        const check = el(label,'input');
        check.type='checkbox';
        check.checked=extras.has(a.id);
        el(label,'span',a.nome);
        el(label,'small','+ '+money(a.mensal)+'/mês');
        check.onchange=()=>{if(check.checked) extras.add(a.id);else extras.delete(a.id);draw()};
      });
    }
    const person = field('Seu nome ou empresa (opcional)','input');
    person.maxLength=55;
    person.value=name;
    person.autocomplete='off';
    person.oninput=()=>{name=person.value;draw()};
    const when = field('Pedir reunião de 30 min · horário de Brasília','select');
    when.add(new Option('Sem reunião',''));
    available.forEach(t=>when.add(new Option(t,t)));
    when.value=meeting;
    when.onchange=()=>{meeting=when.value;draw()};
    el(choices,'small','O horário é uma preferência. Aguarde confirmação pelo WhatsApp. '+CONFIG.horario+'.');
    const preview = el(choices,'div','','vb-summary');
    preview.setAttribute('aria-live','polite');
    const link=el(choices,'a','Revisar no WhatsApp ↗');
    link.target='_blank';
    link.rel='noopener noreferrer';
    el(choices,'small','O WhatsApp recebe o texto ao abrir o link. A Vem Site só recebe seu pedido quando você enviar a mensagem.');
    const pdf=el(choices,'button',product?'Baixar proposta em PDF':'Baixar resumo em PDF');
    pdf.onclick=()=>baixarPropostaVB(ref,draw(),!!product);
    link.onclick=e=>{
      if (meeting && !slots().includes(meeting)) {
        e.preventDefault();
        refresh();
        line('O horário selecionado ficou indisponível. Escolha outro ou continue sem reunião.');
        $('body').scrollTop=0;
      }
    };
    draw();
    if(mode==='meeting') when.focus({preventScroll:true});
  }
  function finish(p,meet=false) {
    product=p;
    mode=meet?'meeting':'review';
    form.hidden=$('human').hidden=true;
    $('log').replaceChildren();
    line(meet?'Escolha sua preferência de horário e envie o pedido pelo WhatsApp.':p?'Seu orçamento inicial está pronto. Marque os extras para recalcular.':'O Ítalo pode avaliar seu pedido pelo WhatsApp. Confira o resumo antes de enviar.');
    refresh();
    $('body').scrollTop=0;
  }
  function answer(text) {
    if (!text || form.hidden) return;
    input.value='';
    const q=clean(text);
    if (/^(menu|reiniciar|inicio)$/.test(q)) return reset();
    if (/^(0|humano|atendente)$|falar com (?:um |o )?(?:italo|atendente|humano)/.test(q)) return finish(null);
    if (mode==='menu' && /horario de atendimento|que horas|quando atendem/.test(q)) {
      line(text,true);
      return ask(CONFIG.horario+' (Brasília). Escolha 7 para pedir uma reunião.', menu);
    }
    if (mode==='menu' && /quanto custa|qual (o )?(preco|valor|prazo)|quanto tempo/.test(q)) {
      line(text,true);
      const item=/loja|e-?commerce/.test(q)?'loja':/institucional/.test(q)?'institucional':/landing|uma pagina/.test(q)?'landing':null;
      const lista=TIPOS.filter(p=>!item||p.id===item);
      return ask(lista.map(p=>p.nome+' · '+money(p.mensal)+'/mês · '+p.dias+' dias').join('\n')+'\nAssinatura de 12 meses com plano Básico. Para personalizar, escolha o serviço.',menu);
    }
    let i=/^[1-7]$/.test(text)?+text-1:-1;
    if (options.length && i<0) {
      i=mode==='menu'?intent(text):/landing|uma pagina/.test(q)?0:/institucional|varias paginas/.test(q)?1:/orientacao|nao sei|ajuda/.test(q)?2:-1;
    }
    if (options.length && !options[i]) return ask('Você pode escolher pelo número ou digitar 0 para falar com o Ítalo.',options);
    const value=options.length?options[i]:text;
    line(options.length && !/^\d$/.test(text)?text:value,true);
    if (!service) {
      if (i===5) return ask(TIPOS.map(p=>p.nome+' · '+money(p.mensal)+'/mês · '+p.dias+' dias').join('\n\n')+'\n\nAssinatura de 12 meses com plano Básico. Escolha o serviço para personalizar.',menu);
      if (i===6) return finish(null,true);
      service=services[i];
      if (!/^\d$/.test(text)) summary.push('Pedido: '+text);
      step=1;
      mode='details';
    } else {
      summary.push(service[step]+' '+value);
      if (++step===service.length) {
        const id=service===services[3]?'loja':service===services[0]?['landing','institucional'][i]:null;
        return finish(TIPOS.find(p=>p.id===id));
      }
    }
    ask(service[step],step===3?formats:[]);
  }
  form.onsubmit=e=>{e.preventDefault();answer(input.value.trim())};
  $('human').onclick=()=>finish(null);
  $('reset').onclick=reset;
  $('close').onclick=()=>dialog.close();
  function open() {
    if (!dialog.open) dialog.showModal();
    if (!$('log').childElementCount) reset();
  }
  document.querySelectorAll('.vb-start').forEach(button=>{button.hidden=false;button.onclick=open});
  if (location.hash==='#vem-bot') open();
  window.addEventListener('hashchange',()=>{if(location.hash==='#vem-bot')open()});
})();
