// PDF local com texto selecionável. Todo conteúdo variável é codificado em hexadecimal.
function baixarPropostaVB(ref, lines, priced) {
  const hex = text => Array.from(text.normalize('NFC'), ch=>{
    const code=ch.codePointAt(0);
    const extra={'–':150,'—':151,'’':146,'“':147,'”':148,'•':149,'…':133};
    return (extra[ch] || (code>=32 && code<=255 ? code : 63)).toString(16).padStart(2,'0');
  }).join('');
  const pages=[];
  let stream, y;
  function text(x,top,str,size=12,bold=false,color='.1 .1 .21') {
    stream+='BT '+color+' rg /'+(bold?'B':'R')+' '+size+' Tf '+x+' '+(842-top)+' Td <'+hex(str)+'> Tj ET\n';
  }
  const date=new Date().toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'});
  function begin() {
    stream='0.13 0.11 0.36 rg 0 716 595 126 re f\n0.12 0.8 0.71 rg 0 711 595 5 re f\n';
    text(40,43,'Vem Site',19,true,'1 1 1');
    text(407,43,date+'   /   '+ref,10,false,'.8 .9 1');
    text(40,95,priced?'Proposta preliminar':'Resumo do pedido',27,true,'1 1 1');
    text(40,782,'Valores e horários sujeitos à confirmação. Este documento não efetua uma reserva.',10);
    text(40,809,'vemsite.com.br    /    (19) 99136-9828    /    '+CONFIG.email,10,true,'.26 .22 .65');
    text(536,809,String(pages.length+1),10);
    y=171;
  }
  begin();
  // Limite conservador em pontos para Helvetica, inclusive palavras sem espaços.
  const ctx=document.createElement('canvas').getContext('2d');
  for(const entry of lines.slice(1)){
    const bold=/^(Estimativa|Projeto|Interesse|Reunião)/.test(entry);
    ctx.font=(bold?'bold ':'')+'12px Arial';
    let row='';
    function write(){
      if(y>743){pages.push(stream);begin()}
      text(40,y,row,12,bold,bold?'.26 .22 .65':'.1 .1 .21');
      y+=18;
      row='';
    }
    for(const word of entry.split(/\s+/)){
      if(row && ctx.measureText(row+' '+word).width>475)write();
      if(row)row+=' ';
      for(const ch of word){
        if(ctx.measureText(row+ch).width>475)write();
        row+=ch;
      }
    }
    if(row)write();
    y+=12;
  }
  pages.push(stream);
  const ids=pages.map((_,i)=>5+i*2+' 0 R').join(' ');
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids ['+ids+'] /Count '+pages.length+' >>',
    ...['Helvetica','Helvetica-Bold'].map(font=>'<< /Type /Font /Subtype /Type1 /BaseFont /'+font+' /Encoding /WinAnsiEncoding >>')];
  pages.forEach((data,i)=>{
    objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /R 3 0 R /B 4 0 R >> >> /Contents '+(6+i*2)+' 0 R >>');
    objects.push('<< /Length '+data.length+' >>\nstream\n'+data+'endstream');
  });
  let pdf='%PDF-1.4\n',xref='0000000000 65535 f \n';
  objects.forEach((obj,i)=>{
    xref+=String(pdf.length).padStart(10,'0')+' 00000 n \n';
    pdf+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';
  });
  const count=objects.length+1;
  pdf+='xref\n0 '+count+'\n'+xref+'trailer\n<< /Root 1 0 R /Size '+count+' >>\nstartxref\n'+pdf.length+'\n%%EOF\n';
  const a=document.createElement('a');
  a.download='Vem-Site-'+ref+'.pdf';
  a.href=URL.createObjectURL(new Blob([pdf],{type:'application/pdf'}));
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
