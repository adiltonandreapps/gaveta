/* Gaveta - desenvolvido por Adilton Andre (adiltonandre@gmail.com). (c) 2026 Todos os direitos reservados. */
(function () {
'use strict';
var token = '', D = null, aba = 'docs', limite = 40, minis = {}, pedindo = {}, cacheArq = [], scan = null;
var filtro = { texto: '', pessoa: '', categoria: '', ordem: 'recentes', fav: false };
var app = $('#app');

function semAcento(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
function novoId() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  var b = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
}
function base64(blob) {
  return new Promise(function (ok, no) {
    var f = new FileReader();
    f.onload = function () { ok(String(f.result).split(',')[1] || ''); };
    f.onerror = function () { no(new Error('Não consegui ler o arquivo.')); };
    f.readAsDataURL(blob);
  });
}
function deBase64(b, mime) {
  var s = atob(b), a = new Uint8Array(s.length);
  for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  return new Blob([a], { type: mime });
}
function chamar(acao, dados) {
  return servidor(acao, token, dados).catch(function (e) {
    if (e.codigo === 'SESSAO' && D) { esquecer(); telaEntrar(e.message); }
    if (e.codigo === 'TROCAR_SENHA') telaNovaSenha();
    if (e.codigo === 'PIN') telaPin();
    throw e;
  });
}
function falhou(e) { if (e.codigo !== 'SESSAO' && e.codigo !== 'TROCAR_SENHA' && e.codigo !== 'PIN') avisar(e.message, true); }
/* ---------- entrada ---------- */
function moldura(html) {
  tirarPin(); fecharTudo(); window.MODO = 'app';
  app.innerHTML = '<div class="entrada"><div><div class="etiqueta"><h1>Gaveta</h1></div><div class="cartao">' + html + '</div><div class="instalar">' + Instalar.botao() + '</div><div class="rodape">' + creditos() + (conta && conta.situacao === 'liberado' ? botaoPainel() : '') + '</div></div></div>';
  scrollTo(0, 0);
}
function creditos() {
  var c = INFO.contato || CONTATO_PADRAO;
  return '<p>Desenvolvido por <b>' + esc(c.nome) + '</b></p><p>Quer este app para você? <a target="_blank" rel="noopener" href="' + esc(linkZap(c.whatsapp, 'Olá! Quero saber mais sobre o app Gaveta.')) + '">WhatsApp</a> · <a href="mailto:' + esc(c.email) + '">' + esc(c.email) + '</a></p><p><a href="privacidade.html">Privacidade</a> · <a href="termos.html">Termos de uso</a></p>';
}
function esquecer() { token = ''; conta = null; D = null; minis = {}; cacheArq = []; Memoria.gravar('token', ''); }
var MANTER = '<label class="marcar"><input type="checkbox" name="manter" checked> Manter conectado neste celular</label>';

/* ---------- entrar com o Google ---------- */
var INFO = {}, conta = null, vigia = 0;
var CONTATO_PADRAO = { nome: 'Adilton Andre', email: 'adiltonandre@gmail.com', whatsapp: '5569999772514' };
function b64url(b) { return btoa(String.fromCharCode.apply(null, new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
async function irAoGoogle() {
  tampa('Abrindo o Google…');
  try {
    if (!INFO.clientId) INFO = await servidor('estado', '');
    var v = b64url(crypto.getRandomValues(new Uint8Array(32))), estado = b64url(crypto.getRandomValues(new Uint8Array(16)));
    var desafio = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)));
    localStorage.setItem('gaveta_ida', JSON.stringify({ v: v, estado: estado, em: Date.now() }));
    location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
      client_id: INFO.clientId, redirect_uri: linkApp(), response_type: 'code', scope: 'openid email profile https://www.googleapis.com/auth/drive.file',
      access_type: 'offline', prompt: 'select_account consent', include_granted_scopes: 'false', code_challenge: desafio, code_challenge_method: 'S256', state: estado }));
  } catch (e) { tampa(); avisar(e.message, true); }
}
/* Volta do Google: confere se a resposta é do login que este aparelho pediu. */
async function voltaDoGoogle(q) {
  var ida = null;
  try { ida = JSON.parse(localStorage.getItem('gaveta_ida')); localStorage.removeItem('gaveta_ida'); } catch (e) { console.info('Sem memória no navegador'); }
  history.replaceState(null, '', linkApp());
  if (q.get('error')) throw new Error(q.get('error') === 'access_denied' ? 'O login com o Google foi cancelado.' : 'O Google não concluiu o login. Tente de novo.');
  if (!ida || ida.estado !== q.get('state') || Date.now() - ida.em > 9e5) throw new Error('Este login expirou. Tente de novo.');
  var r = await servidor('entrarGoogle', '', { codigo: q.get('code'), verificador: ida.v, retorno: linkApp(), manter: true, aparelho: aparelho() });
  Memoria.gravar('painel', r.painel);
  if (r.token) { token = r.token; Memoria.gravar('token', token); Memoria.gravar('conta', ''); Memoria.gravar('familia', ''); return carregar(); }
  conta = r.situacao; Memoria.gravar('conta', r.conta);
  telaConta();
}
/* Escudinho discreto. Só existe na tela da conta do desenvolvedor, e o servidor confere de novo ao abrir. */
function botaoPainel() { return Memoria.ler('painel') ? '<button class="escudo" data-a="painel" title="Painel do desenvolvedor" aria-label="Painel do desenvolvedor">' + ic('painel') + '</button>' : ''; }

/* Entrou com o Google e ainda não tem gaveta: testar, assinar, esperar ou criar. */
function telaConta(msg) {
  clearInterval(vigia);
  var s = conta.situacao, oi = '<p class="sub">Conta: ' + esc(conta.email) + ' · <button class="link" data-a="outraConta">trocar</button></p>';
  if (s === 'liberado') {
    moldura('<h2>Olá, ' + esc(conta.nome.split(' ')[0]) + '! Vamos criar sua gaveta</h2><p>O app cria uma pasta chamada <b>Gaveta</b> no seu Google Drive. Tudo o que você guardar fica lá, na sua conta.</p>' + oi +
      '<p class="erro" role="alert">' + esc(msg || '') + '</p><button class="bt p t" data-criar="">Criar no Meu Drive</button><button class="bt t" data-criar="escolher">' + ic('pasta') + 'Escolher uma pasta</button>');
    app.querySelectorAll('[data-criar]').forEach(function (b) { b.onclick = function () { criarGaveta(b.dataset.criar); }; });
    return;
  }
  if (s === 'pendente') {
    moldura('<h2>Pedido enviado</h2><p>Assim que ' + esc(conta.contato.nome) + ' liberar, esta tela muda sozinha. Você também recebe um e-mail.</p>' + oi +
      '<a class="bt p t" target="_blank" rel="noopener" href="' + esc(linkZap(conta.contato.whatsapp, 'Olá! Pedi a liberação do Gaveta com a conta ' + conta.email + '.')) + '">Falar no WhatsApp</a><button class="bt t" data-a="verConta">Já fui liberado</button><button class="bt t" data-a="outroPedido">Tenho um código ou quero testar</button>');
    vigia = setInterval(function () { if (!document.hidden) verConta(true); }, 30000);
    return;
  }
  if (s === 'vencida' || s === 'bloqueado') {
    moldura('<h2>' + (s === 'vencida' ? 'Seu prazo terminou' : 'Acesso suspenso') + '</h2><p>Fale com ' + esc(conta.contato.nome) + ' para continuar usando.</p>' + oi + '<a class="bt p t" target="_blank" rel="noopener" href="' + esc(linkZap(conta.contato.whatsapp, 'Olá! Quero assinar o Gaveta com a conta ' + conta.email + '.')) + '">Falar no WhatsApp</a><button class="bt t" data-a="verConta">Conferir de novo</button>');
    return;
  }
  telaPedido();
}
var MESES = [[1, '1 mês'], [2, '2 meses'], [3, '3 meses'], [6, '6 meses'], [12, '12 meses']];
function opcoesMeses(v) { return MESES.map(function (m) { return '<option value="' + m[0] + '"' + (m[0] === v ? ' selected' : '') + '>' + m[1] + '</option>'; }).join(''); }
function telaPedido() {
  clearInterval(vigia);
  var t = conta.teste;
  moldura('<h2>Como você quer começar?</h2><p class="sub">Conta: ' + esc(conta.email) + ' · <button class="link" data-a="outraConta">trocar</button></p><form><div class="escolha">' +
    (t ? '<label><input type="radio" name="modo" value="teste" checked><span><b>Testar grátis por ' + t + ' dias</b><small>Começa agora, sem pagar e sem cartão.</small></span></label>' : '') +
    '<label><input type="radio" name="modo" value="assinar"' + (t ? '' : ' checked') + '><span><b>Quero assinar</b><small>' + esc(conta.contato.nome) + ' combina o valor com você e libera.</small></span></label>' +
    '<label><input type="radio" name="modo" value="codigo"><span><b>Tenho um código de ativação</b><small>O app abre liberado na hora.</small></span></label></div>' +
    '<label class="campo" data-so="assinar"><span>Por quanto tempo?</span><select name="interesse">' + opcoesMeses(1) + '</select></label><div data-so="codigo">' + campo('Código de ativação', 'name="codigo" autocomplete="off" autocapitalize="characters"') + '</div>' +
    campo('Seu WhatsApp com DDD', 'name="whatsapp" type="tel" inputmode="tel" autocomplete="tel-national" required') +
    '<p class="sub">Ao continuar, você aceita os <a class="link" href="termos.html" target="_blank">termos</a>. Seu nome, e-mail e WhatsApp vão para o desenvolvedor; seus documentos, não.</p><p class="erro" role="alert"></p><button class="bt p t" type="submit">Continuar</button></form>');
  var f = $('form', app), c = f.elements;
  function mostra() { f.querySelectorAll('[data-so]').forEach(function (e) { e.style.display = e.dataset.so === c.modo.value ? '' : 'none'; }); }
  f.addEventListener('change', mostra); mostra();
  aoEnviar(f, 'Enviando…', async function () {
    var m = c.modo.value;
    if (m === 'codigo' && !c.codigo.value.trim()) throw new Error('Digite o código de ativação.');
    conta = await naConta('pedir', { modo: m, whatsapp: c.whatsapp.value, interesse: c.interesse.value, codigo: m === 'codigo' ? c.codigo.value : '' });
    telaConta();
  });
}
function naConta(acao, d) {
  return servidor(acao, Memoria.ler('conta'), d).catch(function (e) {
    if (e.codigo === 'SESSAO') { clearInterval(vigia); Memoria.gravar('conta', ''); telaEntrar(e.message); }
    throw e;
  });
}
async function verConta(quieto) {
  if (!quieto) tampa('Conferindo…');
  try {
    var n = await naConta('situacao');
    if (n.situacao !== conta.situacao) { conta = n; telaConta(); } else if (!quieto) avisar('Ainda não foi liberado.');
  } catch (e) { if (!quieto) falhou(e); }
  if (!quieto) tampa();
}
async function criarGaveta(modo) {
  var pasta = '';
  try {
    if (modo) {
      tampa('Abrindo suas pastas…');
      pasta = await escolherPasta((await naConta('seletor')).acesso);
      if (!pasta) return;
    }
    tampa('Criando sua gaveta no Google Drive…');
    var r = await naConta('criarGaveta', { pasta: pasta, manter: true, aparelho: aparelho() });
    token = r.token; Memoria.gravar('token', token); Memoria.gravar('conta', '');
    await carregar();
    avisar('Gaveta criada no seu Google Drive.');
  } catch (e) { if (e.codigo !== 'SESSAO') telaConta(e.message); }
  finally { tampa(); }
}
/* Seletor oficial do Google. O app só enxerga a pasta que a pessoa escolher. */
async function escolherPasta(acesso) {
  if (!window.gapi) await new Promise(function (ok, no) {
    var s = document.createElement('script');
    s.src = 'https://apis.google.com/js/api.js'; s.onload = ok;
    s.onerror = function () { s.remove(); no(new Error('Não consegui abrir o seletor do Google. Use Criar no Meu Drive.')); };
    document.head.appendChild(s);
  });
  await new Promise(function (ok) { gapi.load('picker', ok); });
  return new Promise(function (ok) {
    var P = google.picker;
    new P.PickerBuilder().setOAuthToken(acesso).setDeveloperKey(INFO.chaveApi).setAppId(INFO.clientId.split('-')[0]).setLocale('pt-BR').setTitle('Escolha onde criar a pasta Gaveta')
      .addView(new P.DocsView(P.ViewId.FOLDERS).setSelectFolderEnabled(true).setIncludeFolders(true).setMimeTypes('application/vnd.google-apps.folder').setParent('root'))
      .setCallback(function (d) { if (d.action === P.Action.LOADED) tampa(); if (d.action === P.Action.PICKED) ok(d.docs[0].id); if (d.action === P.Action.CANCEL) ok(''); }).build().setVisible(true);
  });
}
/* Primeira vez do desenvolvedor: liga o login do Google. */
function telaConfigurar() {
  moldura('<h2>Ligar o login do Google</h2><p class="sub">Só o desenvolvedor faz isto, uma vez. O passo a passo está no guia do desenvolvedor.</p><form>' +
    campo('Código de configuração', 'name="codigo" autocomplete="off" autocapitalize="characters" required', 'Aparece ao executar a função instalar.') + campo('ID do cliente', 'name="clientId" autocomplete="off" required') + campo('Chave secreta do cliente', 'name="segredo" type="password" autocomplete="off" required') + campo('Chave de API', 'name="chaveApi" autocomplete="off" required') +
    '<p class="sub">Endereço para autorizar no Google Cloud:<br><b>' + esc(linkApp()) + '</b></p><p class="erro" role="alert"></p><button class="bt p t" type="submit">Salvar</button></form>');
  aoEnviar($('form', app), 'Salvando…', async function (c) {
    await servidor('configurar', '', { codigo: c.codigo.value, clientId: c.clientId.value, segredo: c.segredo.value, chaveApi: c.chaveApi.value });
    avisar('Login do Google ligado.'); await comecar();
  });
}
function aparelho() {
  var u = navigator.userAgent;
  var so = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Mac/.test(u) ? 'Mac' : 'Aparelho';
  var nav = /SamsungBrowser/.test(u) ? 'Samsung Internet' : /Edg/.test(u) ? 'Edge' : /Firefox|FxiOS/.test(u) ? 'Firefox' : /Chrome|CriOS/.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : 'navegador';
  return so + ', ' + nav;
}
/* O PIN cobre a tela sem apagar o que está atrás: um documento sendo escaneado não se perde. */
function tirarPin() {
  var t = $('.pin');
  if (!t) return;
  t.remove();
  Array.from(document.body.children).forEach(function (e) { e.inert = false; });
}
function telaPin() {
  if ($('.pin')) return;
  tampa();
  Array.from(document.body.children).forEach(function (e) { if (e.id !== 'avisos') e.inert = true; });
  var t = document.createElement('div');
  t.className = 'entrada pin';
  t.innerHTML = '<div><div class="etiqueta"><h1>Gaveta</h1></div><div class="cartao"><h2>Digite seu PIN</h2><form><label class="campo"><span>6 números</span><input name="pin" type="password" inputmode="numeric" autocomplete="off" maxlength="6" required></label><p class="erro" role="alert"></p><button class="bt p t" type="submit">Abrir</button></form><button class="bt t" data-senha>Esqueci o PIN</button></div></div>';
  document.body.appendChild(t);
  var form = $('form', t), c = form.elements.pin;
  c.focus();
  c.oninput = function () { c.value = c.value.replace(/\D/g, ''); if (c.value.length === 6) form.requestSubmit(); };
  $('[data-senha]', t).onclick = function () {
    if (scan && scan.paginas.length && !t.dataset.avisado) {
      t.dataset.avisado = '1';
      return avisar('Há páginas escaneadas que não foram guardadas. Toque de novo para descartar e sair.', true);
    }
    chamar('sair').catch(function () { console.info('Sessão encerrada só no aparelho'); });
    scan = null; esquecer(); telaEntrar();
  };
  aoEnviar(form, 'Conferindo…', async function () {
    try { await chamar('desbloquear', { pin: c.value }); }
    catch (e) { c.value = ''; if (e.codigo === 'SESSAO') { esquecer(); telaEntrar(e.message); return; } throw e; }
    tirarPin();
    if (!D) await carregar(); else lerPendentes();
  });
}
function telaEntrar(msg) {
  clearInterval(vigia);
  var fam = Memoria.ler('familia');
  if (fam) return telaFamilia(msg);
  moldura('<h2>Seus documentos, sempre à mão</h2><p>Escaneie pelo celular, guarde no seu Google Drive e ache quando precisar.</p><p class="erro" role="alert">' + esc(msg || '') + '</p><button class="bt google t" data-a="google">' + ic('google') + 'Entrar com Google</button><p class="sub">Para criar sua gaveta ou abrir a que já é sua.</p><div class="ou">ou</div><button class="bt t" data-a="familia_">Entrar com usuário e senha</button><p class="sub">Para quem foi cadastrado pelo dono da gaveta. Não precisa de Gmail.</p>');
}
function telaFamilia(msg) {
  var fam = Memoria.ler('familia');
  moldura('<h2>Entrar</h2><form>' + campo('Código da família', 'name="familia" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" required value="' + esc(fam) + '"', fam ? '' : 'Quem criou a gaveta tem este código, na aba Família.') +
    campo('Usuário', 'name="usuario" autocomplete="username" autocapitalize="none" spellcheck="false" required') + campo('Senha', 'name="senha" type="password" autocomplete="current-password" required') + MANTER +
    '<p class="erro" role="alert">' + esc(msg || '') + '</p><button class="bt p t" type="submit">Entrar</button></form><p class="sub">Esqueceu a senha? Peça ao dono da gaveta para criar uma nova.</p><button class="bt t" data-a="voltarEntrada">Sou o dono da gaveta</button>');
  aoEnviar($('form', app), 'Entrando…', async function (c) {
    var r = await chamar('entrar', { familia: c.familia.value, usuario: c.usuario.value, senha: c.senha.value, manter: c.manter.checked, aparelho: aparelho() });
    token = r.token; Memoria.gravar('token', token, !c.manter.checked); Memoria.gravar('familia', c.familia.value.trim().toUpperCase()); Memoria.gravar('painel', '');
    if (r.trocarSenha) telaNovaSenha(); else await carregar();
  });
}
var CAMPOS_SENHA = campo('Senha atual', 'name="atual" type="password" autocomplete="current-password" required') +
  campo('Senha nova', 'name="nova" type="password" autocomplete="new-password" minlength="8" required', 'Pelo menos 8 caracteres.') +
  campo('Repita a senha nova', 'name="nova2" type="password" autocomplete="new-password" required') + '<p class="erro" role="alert"></p>';
async function trocar(c) {
  if (c.nova.value !== c.nova2.value) throw new Error('As duas senhas novas estão diferentes.');
  await chamar('trocarSenha', { atual: c.atual.value, nova: c.nova.value });
}
function telaNovaSenha() {
  moldura('<h2>Crie sua senha</h2><p class="sub">A senha que você recebeu é provisória. Escolha uma só sua.</p><form>' + CAMPOS_SENHA + '<button class="bt p t" type="submit">Salvar e continuar</button></form>');
  aoEnviar($('form', app), 'Salvando…', async function (c) { await trocar(c); await carregar(); });
}
async function carregar(abertura) { D = await chamar('inicio', { abertura: !!abertura }); aba = 'docs'; window.MODO = 'app'; desenhar(); lerPendentes(); }

/* ---------- busca dentro dos documentos ---------- */
var achados = { texto: '', r: {}, procurando: false }, espera = 0, lendo = false, pulados = {};
function porLer() { return ativos().filter(function (d) { return !d.lido; }); }
/* O servidor lê um documento por vez, enquanto o app está aberto. Se falhar, tenta de novo em outra abertura. */
async function lerPendentes() {
  if (lendo || !D || !edita() || !D.licenca.pode) return;
  lendo = true;
  var meu = D, erros = 0, d;
  try {
    while (D === meu && !document.hidden && erros < 2 && (d = porLer().filter(function (x) { return !pulados[x.id]; }).sort(function (a, b) { return b.criadoEm.localeCompare(a.criadoEm); })[0])) {
      try { var r = await servidor('lerTexto', token, { id: d.id }); d.lido = r.lido; d.sugestao = r.sugestao || ''; erros = 0; if (!d.lido) pulados[d.id] = true; }
      catch (e) { console.info('Leitura fica para depois:', e.message); if (e.codigo) break; pulados[d.id] = true; erros++; }
      if (D !== meu) break;
      if (d.sugestao && aba === 'docs' && window.MODO === 'app') corpo();
      if (d.lido === 'sim' && filtro.texto) procurarDentro();
      if ($('#leitura')) $('#leitura').textContent = textoLeitura();
    }
  } finally { lendo = false; }
  if (D && D !== meu) lerPendentes();
}
function textoLeitura() {
  var n = ativos().filter(function (d) { return d.lido === 'sim'; }).length, f = porLer().length;
  return plural(n, 'documento lido', 'documentos lidos') + (f ? ' · ' + plural(f, 'por ler', 'por ler') : '');
}
function procurarDentro() {
  clearTimeout(espera);
  var q = filtro.texto;
  if (semAcento(q).trim().length < 3 || !ativos().some(function (d) { return d.lido === 'sim'; })) { achados = { texto: '', r: {}, procurando: false }; return; }
  if (achados.texto !== q) achados = { texto: q, r: {}, procurando: true };
  espera = setTimeout(async function () {
    var r = {};
    try { r = await chamar('buscarTexto', { texto: q }); } catch (e) { if (D) falhou(e); }
    if (!D || achados.texto !== q || filtro.texto !== q) return;
    achados = { texto: q, r: r, procurando: false };
    if (aba === 'docs' && window.MODO === 'app') corpo();
  }, 450);
}

/* ---------- telas principais ---------- */
function admin() { return D.eu.perfil === 'admin'; }
function edita() { return D.eu.perfil !== 'leitura'; }
function pessoa(id) { return D.pessoas.find(function (p) { return p.id === id; }) || { nome: '?', cor: '#5b6472' }; }
function categoria(id) { return (D.categorias.find(function (c) { return c.id === id; }) || { nome: 'Sem categoria' }).nome; }
function doc(id) { return D.documentos.find(function (d) { return d.id === id; }); }
function ativos() { return D.documentos.filter(function (d) { return !d.apagadoEm; }); }
function faltam(d) { return Math.round((Date.parse(d.validade + 'T12:00:00Z') - Date.parse(hoje() + 'T12:00:00Z')) / 864e5); }
function selo(d) {
  if (!d.validade) return '';
  var n = faltam(d);
  if (n < 0) return '<span class="selo v">Venceu em ' + dataBr(d.validade) + '</span>';
  if (n === 0) return '<span class="selo v">Vence hoje</span>';
  if (n <= 30) return '<span class="selo">Vence em ' + plural(n, 'dia', 'dias') + '</span>';
  return '<span class="selo n">Vence em ' + dataBr(d.validade) + '</span>';
}
function urgentes() { return ativos().filter(function (d) { return d.validade && faltam(d) <= 30; }); }

function desenhar() {
  if (!D) return;
  var abas = [['docs', 'pasta', 'Documentos'], ['vence', 'relogio', 'Validades']];
  if (edita()) abas.push(['+', 'scan', 'Guardar']);
  if (admin()) abas.push(['familia', 'familia', 'Família']);
  abas.push(['conta', 'conta', 'Conta']);
  var u = urgentes().length, n = ativos().length;
  app.innerHTML = '<header class="topo"><div class="larg"><div class="etiqueta"><h1>Gaveta</h1><span>' + plural(n, 'documento', 'documentos') + '</span></div>' +
    (aba === 'docs' ? '<label class="busca">' + ic('busca') + '<input id="busca" type="search" placeholder="Buscar nome, loja, número…" aria-label="Buscar documentos" value="' + esc(filtro.texto) + '"></label>' : '') +
    '</div></header><main class="larg" id="corpo"></main><nav class="nav">' + abas.map(function (a) {
      return a[0] === '+' ? '<button class="mais" data-a="guardar"><span>' + ic('scan') + '</span>Guardar</button>' :
        '<button data-a="aba" data-id="' + a[0] + '"' + (aba === a[0] ? ' aria-current="page"' : '') + '>' + ic(a[1]) + a[2] + (a[0] === 'vence' && u ? '<em>' + u + '</em>' : '') + '</button>';
    }).join('') + '</nav>';
  var b = $('#busca');
  if (b) b.oninput = function () { filtro.texto = b.value; limite = 40; procurarDentro(); corpo(); };
  corpo();
}
function corpo() { $('#corpo').innerHTML = { docs: htmlDocs, vence: htmlVence, familia: htmlFamilia, conta: htmlConta }[aba](); buscarMinis(); }

function filtrados() {
  var termos = semAcento(filtro.texto).split(/\s+/).filter(Boolean), dentro = achados.texto === filtro.texto ? achados.r : {};
  var l = ativos().filter(function (d) {
    if (filtro.pessoa && d.pessoaId !== filtro.pessoa || filtro.categoria && d.categoriaId !== filtro.categoria || filtro.fav && !d.favorito) return false;
    if (!termos.length) return true;
    var tipo = tipoDoTitulo(d.titulo), t = semAcento([d.titulo, tipo ? tipo.nome + ' ' + tipo.outros : '', d.obs, pessoa(d.pessoaId).nome, categoria(d.categoriaId), dataBr(d.data), d.valor !== null ? dinheiro(d.valor) : ''].join(' '));
    return termos.every(function (x, i) { return t.indexOf(x) >= 0 || dentro[d.id] && dentro[d.id].tem[i]; });
  });
  var o = filtro.ordem;
  return l.sort(function (a, b) {
    if (o === 'nome') return a.titulo.localeCompare(b.titulo, 'pt-BR');
    if (o === 'data') return (b.data || '').localeCompare(a.data || '') || b.criadoEm.localeCompare(a.criadoEm);
    return b.criadoEm.localeCompare(a.criadoEm);
  });
}
function ext(d) { return d.nomeArquivo.split('.').pop().toUpperCase(); }
function cartao(d, acao) {
  var p = pessoa(d.pessoaId), a = !acao && aba === 'docs' && filtro.texto && achados.texto === filtro.texto && achados.r[d.id];
  return '<button class="doc" data-a="' + (acao || 'ver') + '" data-id="' + esc(d.id) + '" data-dono="' + esc(p.nome) + '" style="--c:' + esc(p.cor) + '"><span class="mini" data-mini="' + esc(d.id) + '">' +
    (minis[d.id] ? '<img alt="" src="' + esc(minis[d.id]) + '">' : ext(d)) + '</span><span class="txt"><b>' + esc(d.titulo) + '</b><small>' + esc(categoria(d.categoriaId)) +
    (d.data ? ' · ' + dataBr(d.data) : '') + (d.valor !== null ? ' · ' + dinheiro(d.valor) : '') + '</small>' + (d.validade ? '<br>' + selo(d) : '') + (a ? '<small class="trecho">' + esc(a.antes) + '<mark>' + esc(a.achado) + '</mark>' + esc(a.depois) + '</small>' : '') + '</span>' +
    (d.favorito ? '<span class="estrela" role="img" aria-label="Favorito">' + ic('estrela') + '</span>' : '') + '</button>';
}
var LICENCA = {
  ativa: ['Assinatura ativa', ''], vencida: ['Assinatura vencida', 'Você continua vendo e baixando tudo. Para guardar novos documentos, renove.'],
  bloqueado: ['Assinatura suspensa', 'Você continua vendo e baixando tudo. Fale com o desenvolvedor.']
};
function nomeLicenca(l) { return l.teste && l.situacao === 'ativa' ? 'Teste grátis' : l.teste && l.situacao === 'vencida' ? 'O teste grátis terminou' : LICENCA[l.situacao][0]; }
function avisoLicenca() {
  var l = D.licenca, dias = l.validade ? faltam(l) : 99, t = '';
  if (!l.pode) t = nomeLicenca(l);
  else if (admin() && dias <= 7) t = (l.teste ? 'O teste grátis' : 'A assinatura') + (dias === 0 ? ' termina hoje' : ' termina em ' + plural(dias, 'dia', 'dias'));
  if (!t) return '';
  return admin() ? '<button class="aviso" data-a="licenca">' + ic('chave') + '<span>' + t + '</span></button>' : '<p class="aviso">' + ic('chave') + '<span>' + t + '</span></p>';
}
function htmlDocs() { return avisoLicenca() + listaDocs(); }
function listaDocs() {
  var l = filtrados(), u = urgentes().length, soma = 0, temValor = false;
  l.forEach(function (d) { if (d.valor !== null) { soma += d.valor; temValor = true; } });
  if (!ativos().length) return '<div class="vazio"><h2>A gaveta está vazia</h2><p>' + (edita() ? 'Fotografe um documento e ele vira um PDF guardado aqui.' : 'Quando alguém da família guardar um documento para você, ele aparece aqui.') + '</p>' + (edita() ? '<button class="bt p" data-a="guardar">' + ic('scan') + 'Guardar o primeiro documento</button>' : '') + '</div>';
  var chips = '<button class="chip" data-a="pessoa" data-id="" aria-pressed="' + (!filtro.pessoa && !filtro.fav) + '">Todos</button><button class="chip" data-a="fav" aria-pressed="' + filtro.fav + '">Favoritos</button>' +
    D.pessoas.map(function (p) { return '<button class="chip" data-a="pessoa" data-id="' + esc(p.id) + '" aria-pressed="' + (filtro.pessoa === p.id) + '" style="--c:' + esc(p.cor) + '"><i></i>' + esc(p.nome) + '</button>'; }).join('');
  return (u ? '<button class="aviso" data-a="aba" data-id="vence">' + ic('relogio') + '<span>' + plural(u, 'documento vencido ou perto de vencer', 'documentos vencidos ou perto de vencer') + '</span></button>' : '') +
    (sugestoes().length ? '<button class="aviso" data-a="nomes">' + ic('lapis') + '<span>' + plural(sugestoes().length, 'nome para padronizar', 'nomes para padronizar') + '</span></button>' : '') +
    '<div class="fila">' + chips + '</div><div class="duas"><select data-f="categoria" aria-label="Categoria"><option value="">Categorias</option>' + opcoesCat(filtro.categoria) +
    '</select><select data-f="ordem" aria-label="Ordem">' + [['recentes', 'Mais recentes'], ['data', 'Por data'], ['nome', 'De A a Z']].map(function (o) { return '<option value="' + o[0] + '"' + (filtro.ordem === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') +
    '</select></div><div class="resumo"><span>' + plural(l.length, 'documento', 'documentos') + '</span>' + (temValor ? '<span>Soma: ' + dinheiro(soma) + '</span>' : '') + '</div>' +
    (l.length ? '<div class="lista">' + l.slice(0, limite).map(function (d) { return cartao(d); }).join('') + '</div>' + (l.length > limite ? '<p style="margin-top:18px"><button class="bt t" data-a="maisDocs">Mostrar mais</button></p>' : '') : achados.procurando ? '<div class="vazio"><span class="giro"></span><p>Procurando dentro dos documentos…</p></div>' :
      '<div class="vazio"><h2>Nada encontrado</h2><p>Tente outra palavra ou limpe os filtros.' + (filtro.texto && porLer().length ? ' O app ainda não leu o texto de ' + plural(porLer().length, 'documento', 'documentos') + '.' : '') + '</p><button class="bt" data-a="limpar">Limpar filtros</button></div>');
}
function opcoesCat(sel) {
  return D.categorias.slice().sort(function (a, b) { return a.nome.localeCompare(b.nome, 'pt-BR'); }).map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === sel ? ' selected' : '') + '>' + esc(c.nome) + '</option>'; }).join('');
}
function htmlVence() {
  var l = ativos().filter(function (d) { return d.validade; }).sort(function (a, b) { return a.validade.localeCompare(b.validade); });
  if (!l.length) return '<div class="vazio"><h2>Nenhuma validade anotada</h2><p>Ao guardar CNH, passaporte, seguro ou garantia, preencha a data de validade. O app avisa aqui 30 dias antes.</p></div>';
  function grupo(t, f) { var g = l.filter(f); return g.length ? '<h2 style="margin:6px 0 32px">' + t + '</h2><div class="lista" style="margin-bottom:26px">' + g.map(function (d) { return cartao(d); }).join('') + '</div>' : ''; }
  return grupo('Vencidos', function (d) { return faltam(d) < 0; }) + grupo('Nos próximos 30 dias', function (d) { var n = faltam(d); return n >= 0 && n <= 30; }) + grupo('Mais para frente', function (d) { return faltam(d) > 30; });
}
var PERFIS = { admin: 'Administrador', membro: 'Vê e guarda', leitura: 'Só vê e baixa' };
function htmlFamilia() {
  function bl(t, a, bt, itens) { return '<section class="bloco"><header><h2>' + t + '</h2><button class="bt peq" data-a="' + a + '" data-id="">' + ic('mais') + bt + '</button></header>' + itens + '</section>'; }
  return bl('Pessoas', 'pessoaForm', 'Pessoa', D.pessoas.map(function (p) {
    var n = ativos().filter(function (d) { return d.pessoaId === p.id; }).length;
    return item('pessoaForm', p.id, '<span class="bola" style="--c:' + esc(p.cor) + '">' + esc(p.nome.charAt(0).toUpperCase()) + '</span>', p.nome, (p.parentesco ? p.parentesco + ' · ' : '') + plural(n, 'documento', 'documentos'));
  }).join('')) + bl('Usuários com senha', 'usuarioForm', 'Usuário', D.usuarios.map(function (x) {
    return item('usuarioForm', x.id, ic('conta'), x.nome, x.usuario + ' · ' + (x.ativo ? PERFIS[x.perfil] : 'Acesso bloqueado'));
  }).join('') + item('convidar', '', ic('enviar'), 'Código da família: ' + D.familia, 'Enviar o link de entrada')) + bl('Categorias', 'categoriaForm', 'Categoria', D.categorias.map(function (c) { return item('categoriaForm', c.id, ic('pasta'), c.nome, ''); }).join('')) +
    '<section class="bloco">' + item('historico', '', ic('relogio'), 'Histórico', 'Quem entrou, abriu, baixou e apagou') + '</section>';
}
function htmlConta() {
  var lx = D.documentos.length - ativos().length;
  return '<section class="bloco"><div class="item"><span class="bola" style="--c:#0f5445">' + esc(D.eu.nome.charAt(0).toUpperCase()) + '</span><span class="txt"><b>' + esc(D.eu.nome) + '</b><small>' + esc(D.eu.usuario) + ' · ' + PERFIS[D.eu.perfil] + '</small></span></div></section><section class="bloco">' +
(admin() ? item('licenca', '', ic('chave'), 'Assinatura', nomeLicenca(D.licenca) + (D.licenca.situacao === 'ativa' && D.licenca.validade ? ' até ' + dataBr(D.licenca.validade) : '')) : '') +
    item('pin', '', ic('cadeado'), 'PIN para abrir o app', D.eu.temPin ? 'Ligado' : 'Desligado') + (D.eu.google ? '' : item('senha', '', ic('chave'), 'Trocar minha senha')) + item('aparelhos', '', ic('celular'), 'Aparelhos conectados') + (edita() ? item('lixeira', '', ic('lixo'), 'Lixeira', plural(lx, 'documento', 'documentos')) : '') +
    '<div class="item">' + ic('busca') + '<span class="txt"><b>Busca no texto</b><small id="leitura">' + textoLeitura() + '</small></span></div>' + (Instalar.instalado() ? '' : item('instalar', '', ic('baixar'), 'Instalar no celular', 'Põe o ícone junto dos seus apps')) + item('ajuda', '', ic('ajuda'), 'Como usar') + item('atualizar', '', ic('girar'), 'Atualizar a lista') + item('sair', '', ic('sair'), 'Sair deste celular') + '</section><div class="sub creditos" style="text-align:center"><p>Gaveta ' + esc(D.versao) + '</p>' + creditos() + botaoPainel() + '</div>';
}
async function buscarMinis() {
  var ids = Array.from(document.querySelectorAll('[data-mini]'), function (e) { return e.dataset.mini; }).filter(function (i) { return !(i in minis) && !pedindo[i]; }).slice(0, 40);
  if (!ids.length) return;
  ids.forEach(function (i) { pedindo[i] = true; });
  try {
    var r = await chamar('miniaturas', { ids: ids });
    ids.forEach(function (i) { minis[i] = r[i] || ''; });
    document.querySelectorAll('[data-mini]').forEach(function (e) { if (r[e.dataset.mini] && !e.firstElementChild) e.innerHTML = '<img alt="" src="' + esc(r[e.dataset.mini]) + '">'; });
    buscarMinis();
  } catch (e) { console.info('Miniaturas ficam para depois'); }
  ids.forEach(function (i) { delete pedindo[i]; });
}

/* ---------- ver documento ---------- */
var pdfPronto = null;
function carregarPdfJs() {
  if (!pdfPronto) pdfPronto = new Promise(function (ok, no) {
    var s = document.createElement('script');
    s.src = 'vendor/pdf.min.js';
    s.onload = function () { window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js'; ok(window.pdfjsLib); };
    s.onerror = function () { pdfPronto = null; s.remove(); no(new Error('visualizador')); };
    document.head.appendChild(s);
  });
  return pdfPronto;
}
async function abrirPdf(blob) {
  var lib = await carregarPdfJs();
  return lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false }).promise;
}
async function pagPdf(pdf, n, larg) {
  var p = await pdf.getPage(n), v = p.getViewport({ scale: 1 }), c = document.createElement('canvas');
  v = p.getViewport({ scale: larg / v.width });
  c.width = Math.round(v.width); c.height = Math.round(v.height);
  await p.render({ canvasContext: c.getContext('2d'), viewport: v }).promise;
  return c;
}
async function pegarArquivo(id, aoAndar) {
  var a = cacheArq.find(function (x) { return x.id === id; });
  if (a) return a;
  var de = 0, partes = [], r;
  do {
    r = await chamar('abrirArquivo', { id: id, de: de });
    partes.push(deBase64(r.base64, r.mime)); de = r.proxima;
    if (aoAndar) aoAndar(de / r.total);
  } while (de < r.total);
  a = { id: id, blob: new Blob(partes, { type: r.mime }), nome: r.nome };
  cacheArq.unshift(a); cacheArq.length = Math.min(cacheArq.length, 6);
  return a;
}
function linhaDl(t, v) { return v ? '<div><dt>' + t + '</dt><dd>' + v + '</dd></div>' : ''; }
async function verDoc(id) {
  var d = doc(id), url = '';
  if (!d) return;
  var f = abrir(cab(d.titulo, true) + '<div class="ver"><div class="carrega"><span class="giro"></span>Trazendo o documento…</div></div><dl>' +
    linhaDl('De quem', esc(pessoa(d.pessoaId).nome)) + linhaDl('Categoria', esc(categoria(d.categoriaId))) + linhaDl('Data', dataBr(d.data)) + linhaDl('Validade', selo(d)) +
    linhaDl('Valor', d.valor !== null ? dinheiro(d.valor) : '') + linhaDl('Observação', esc(d.obs)) + linhaDl('Arquivo', ext(d) + ' · ' + tamanho(d.tamanho) + (d.paginas > 1 ? ' · ' + d.paginas + ' páginas' : '')) +
    linhaDl('Guardado', quando(d.criadoEm) + (d.criadoPor ? '\npor ' + esc(d.criadoPor) : '')) +
    linhaDl('Busca no texto', { sim: 'Pronta', vazio: 'Não achei letras', falhou: 'Não consegui ler' }[d.lido] || 'Ainda não foi lido') + '</dl>' +
    (edita() && D.licenca.pode && /vazio|falhou/.test(d.lido) ? '<button class="bt t" style="margin-top:12px" data-reler>Tentar ler de novo</button>' : '') +
    (edita() ? '<div class="par" style="margin-top:12px"><button class="bt" data-a="editar" data-id="' + esc(id) + '">' + ic('lapis') + 'Editar</button><button class="bt x" data-a="apagar" data-id="' + esc(id) + '">' + ic('lixo') + 'Apagar</button></div>' : '') +
    '<div class="barra"><button class="bt p" data-baixar disabled>' + ic('baixar') + 'Baixar</button><button class="bt" data-enviar hidden>' + ic('enviar') + 'Enviar</button></div>',
    { cheia: true, fechou: function () { if (url) URL.revokeObjectURL(url); } });
  var es = document.createElement('button');
  es.className = 'ic' + (d.favorito ? ' estrela' : ''); es.setAttribute('aria-label', 'Favorito'); es.setAttribute('aria-pressed', d.favorito); es.innerHTML = ic('estrela');
  es.onclick = function () {
    d.favorito = !d.favorito; es.classList.toggle('estrela', d.favorito); es.setAttribute('aria-pressed', d.favorito); corpo();
    chamar('favoritar', { id: id, favorito: d.favorito }).catch(function (e) { d.favorito = !d.favorito; es.classList.toggle('estrela', d.favorito); es.setAttribute('aria-pressed', d.favorito); if (D) corpo(); falhou(e); });
  };
  $('.cab', f).appendChild(es);
  var rl = $('[data-reler]', f);
  if (rl) rl.onclick = async function () {
    rl.disabled = true; rl.textContent = 'Lendo…';
    try {
      d.lido = (await chamar('lerTexto', { id: id, denovo: true })).lido;
      avisar(d.lido === 'sim' ? 'Texto lido. Já entra na busca.' : 'Não consegui ler. Escaneie de novo com mais luz.', d.lido !== 'sim');
      if (d.lido === 'sim') return rl.remove();
    } catch (e) { falhou(e); }
    rl.disabled = false; rl.textContent = 'Tentar ler de novo';
  };
  var ver = $('.ver', f), a;
  try { a = await pegarArquivo(id, function (v) { var t = $('.carrega', ver); if (t && v < 1) t.lastChild.textContent = 'Trazendo o documento… ' + Math.round(v * 100) + '%'; }); }
  catch (e) { ver.innerHTML = '<div class="carrega"><b>' + esc(e.message) + '</b></div>'; return; }
  if (!f.isConnected) return;
  url = URL.createObjectURL(a.blob);
  var bb = $('[data-baixar]', f), be = $('[data-enviar]', f), arq = new File([a.blob], a.nome, { type: a.blob.type });
  bb.disabled = false;
  bb.onclick = function () {
    var l = document.createElement('a');
    l.href = url; l.download = a.nome; l.target = '_self'; document.body.appendChild(l); l.click(); l.remove();
    avisar('Baixado: ' + a.nome);
    chamar('registrarDownload', { id: id }).catch(falhou);
  };
  if (navigator.canShare && navigator.canShare({ files: [arq] })) {
    be.hidden = false;
    be.onclick = function () {
      navigator.share({ files: [arq], title: d.titulo }).then(function () { return chamar('registrarDownload', { id: id, compartilhou: true }); })
        .catch(function (e) { if (e.name !== 'AbortError') avisar('Este navegador não deixou enviar daqui. Use Baixar.', true); });
    };
  }
  var semVer = '<div class="carrega"><b>Este arquivo não abre aqui dentro.</b>Toque em Baixar para abrir no celular.</div>';
  try {
    if (/^image\//.test(a.blob.type)) ver.innerHTML = '<img alt="' + esc(d.titulo) + '" src="' + url + '">';
    else if (a.blob.type === 'application/pdf') {
      var pdf = await abrirPdf(a.blob), larg = Math.min(1500, Math.round(ver.clientWidth * Math.max(1.5, window.devicePixelRatio || 1))), max = Math.min(pdf.numPages, 25);
      for (var i = 1; i <= max && f.isConnected; i++) {
        var c = await pagPdf(pdf, i, larg);
        c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Página ' + i);
        if (i === 1) ver.innerHTML = '';
        ver.appendChild(c);
      }
      if (pdf.numPages > max) ver.insertAdjacentHTML('beforeend', '<p class="sub">Mostrando ' + max + ' de ' + pdf.numPages + ' páginas. Baixe para ver todas.</p>');
      pdf.destroy();
    } else ver.innerHTML = semVer;
  } catch (e) { console.warn(e); ver.innerHTML = semVer; }
}

/* ---------- guardar ---------- */
function telaGuardar() {
  if (!D.licenca.pode) return admin() ? telaLicenca() : avisar('A assinatura desta gaveta não está ativa. Fale com o dono dela.', true);
  var aceita = D.tipos.map(function (t) { return '.' + t; }).join(',');
  function op(cls, icone, t, s, attrs) { return '<label class="opcao ' + cls + '"><span class="ic">' + ic(icone) + '</span><span><b>' + t + '</b><small>' + s + '</small></span><input type="file" ' + attrs + '></label>'; }
  var f = abrir(cab('Guardar documento') + '<div class="pilha">' + op('d', 'scan', 'Escanear com a câmera', 'A foto vira um PDF limpo e reto', 'data-k="cam" accept="image/*" capture="environment"') +
    op('', 'foto', 'Escanear fotos da galeria', 'Escolha uma ou várias; cada foto é uma página', 'data-k="gal" accept="image/*" multiple') +
    op('', 'clipe', 'Enviar arquivo pronto', 'PDF, XML de nota fiscal, Word, Excel…', 'data-k="arq" accept="' + aceita + '" multiple') + '</div>');
  f.addEventListener('change', function (e) {
    var l = Array.from(e.target.files || []), k = e.target.dataset.k;
    if (!l.length) return;
    fechar(f);
    if (k === 'arq') return arquivosProntos(l);
    scan = { paginas: [], tela: null };
    porFotos(l, k === 'cam');
  });
}
async function porFotos(l, ajustar) {
  var sobra = 30 - scan.paginas.length, nova;
  if (l.length > sobra) { avisar('Até 30 páginas por documento.', true); l = l.slice(0, sobra); }
  for (var i = 0; i < l.length; i++) {
    tampa(l.length > 1 ? 'Preparando foto ' + (i + 1) + ' de ' + l.length + '…' : 'Procurando a folha na foto…');
    await respirar();
    try {
      nova = await Imagem.novaPagina(l[i]);
      if (!ajustar) await Imagem.processar(nova);
      if (!ajustar) scan.paginas.push(nova);
    } catch (e) { tampa(); avisar(e.message, true); nova = null; }
  }
  tampa();
  if (ajustar && nova) telaAjuste(nova, true); else if (scan.paginas.length) telaPaginas();
}

/* Ajuste dos 4 cantos com o dedo, com lupa. */
async function telaAjuste(p, nova) {
  var original = p.cantos.map(function (c) { return c.slice(); }), fotoAntes = p.foto;
  function desistir() { p.cantos = original; p.foto = fotoAntes; fechar(f); if (nova && scan && scan.paginas.length) telaPaginas(); }
  var f = abrir(cab('Ajuste os cantos', true) + '<p class="sub" style="margin:-6px 0 12px">' + (p.achou ? 'Achei a folha. Arraste os pontos se precisar.' : 'Arraste os pontos até os cantos da folha.') + '</p><div class="palco"><div class="quadro"></div></div><div class="barra" style="flex-wrap:wrap"><button class="bt peq" data-girar>' + ic('girar') + 'Girar</button><button class="bt peq" data-toda>' + ic('recorte') + 'Foto inteira</button><button class="bt p t" style="flex-basis:100%" data-ok>Usar esta página</button></div>', { cheia: true, tentar: desistir });
  var q = $('.quadro', f), palco = $('.palco', f), c, pol, alcas = [];
  var nomes = ['superior esquerdo', 'superior direito', 'inferior direito', 'inferior esquerdo'];
  function por() {
    var w = c.width, h = c.height;
    pol.setAttribute('points', p.cantos.map(function (a) { return a[0] * w + ',' + a[1] * h; }).join(' '));
    alcas.forEach(function (a, i) { a.style.left = p.cantos[i][0] * 100 + '%'; a.style.top = p.cantos[i][1] * 100 + '%'; });
  }
  function mover(i, x, y) {
    var antes = p.cantos[i];
    p.cantos[i] = [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))];
    if (!Imagem.convexo(p.cantos)) p.cantos[i] = antes;
    por();
  }
  async function montar() {
    var grande = await Imagem.paraTela(p.foto, 1400), k = Math.min((palco.clientWidth - 44) / grande.width, (palco.clientHeight - 44) / grande.height);
    c = document.createElement('canvas'); c.width = Math.max(1, Math.round(grande.width * k)); c.height = Math.max(1, Math.round(grande.height * k));
    c.getContext('2d').drawImage(grande, 0, 0, c.width, c.height);
    q.innerHTML = '<svg viewBox="0 0 ' + c.width + ' ' + c.height + '"><polygon/></svg>';
    q.insertBefore(c, q.firstChild); pol = $('polygon', q);
    alcas = nomes.map(function (n, i) {
      var a = document.createElement('button'), lupa = null, dx, dy;
      a.className = 'alca'; a.setAttribute('aria-label', 'Canto ' + n);
      a.onpointerdown = function (e) {
        e.preventDefault(); a.setPointerCapture(e.pointerId);
        var r = c.getBoundingClientRect(); dx = r.left + p.cantos[i][0] * r.width - e.clientX; dy = r.top + p.cantos[i][1] * r.height - e.clientY;
        lupa = document.createElement('canvas'); lupa.width = lupa.height = 224; lupa.className = 'lupa'; q.appendChild(lupa); ampliar();
      };
      a.onpointermove = function (e) {
        if (!lupa) return;
        var r = c.getBoundingClientRect(); mover(i, (e.clientX + dx - r.left) / r.width, (e.clientY + dy - r.top) / r.height); ampliar();
      };
      a.onpointerup = a.onpointercancel = function () { if (lupa) lupa.remove(); lupa = null; };
      a.onkeydown = function (e) {
        var s = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (s) { e.preventDefault(); mover(i, p.cantos[i][0] + s[0] * .005, p.cantos[i][1] + s[1] * .005); }
      };
      function ampliar() {
        var g = lupa.getContext('2d'), x = p.cantos[i][0] * grande.width, y = p.cantos[i][1] * grande.height, t = Math.max(grande.width, grande.height) / 9;
        lupa.style[p.cantos[i][0] < .5 ? 'right' : 'left'] = '6px'; lupa.style[p.cantos[i][0] < .5 ? 'left' : 'right'] = 'auto';
        g.fillStyle = '#10171b'; g.fillRect(0, 0, 224, 224);
        g.drawImage(grande, x - t / 2, y - t / 2, t, t, 0, 0, 224, 224);
        g.strokeStyle = '#f4bd2a'; g.lineWidth = 3; g.beginPath(); g.moveTo(112, 84); g.lineTo(112, 140); g.moveTo(84, 112); g.lineTo(140, 112); g.stroke();
      }
      q.appendChild(a);
      return a;
    });
    por();
  }
  $('[data-girar]', f).onclick = async function () { tampa('Girando…'); await respirar(); try { await Imagem.girar(p); await montar(); } catch (e) { avisar(e.message, true); } tampa(); };
  $('[data-toda]', f).onclick = function () { p.cantos = Imagem.INTEIRA.map(function (a) { return a.slice(); }); por(); };
  $('[data-ok]', f).onclick = async function () {
    tampa('Endireitando e limpando…'); await respirar();
    try {
      await Imagem.processar(p);
      if (nova) scan.paginas.push(p);
      fechar(f); telaPaginas();
    } catch (e) { avisar(e.message, true); }
    tampa();
  };
  p.cantos = p.cantos.map(function (a) { return a.slice(); });
  try { await montar(); } catch (e) { avisar(e.message, true); desistir(); }
}

function telaPaginas() {
  if (scan.tela) fechar(scan.tela);
  var P = scan.paginas, modo = P[P.length - 1].modo;
  var f = scan.tela = abrir(cab(plural(P.length, 'página', 'páginas'), true) + '<fieldset><legend>Aparência</legend><div class="quebra">' + [['cor', 'Colorido limpo'], ['pb', 'Preto e branco'], ['original', 'Foto original']].map(function (m) {
    return '<label class="chip"><input type="radio" name="modo" value="' + m[0] + '"' + (modo === m[0] ? ' checked' : '') + '>' + m[1] + '</label>';
  }).join('') + '</div></fieldset><div class="pags">' + P.map(function (p, i) {
    return '<div class="pag"><img alt="Página ' + (i + 1) + '" src="' + p.url + '"><div><button class="ic" data-p="ajustar" data-i="' + i + '" aria-label="Ajustar página ' + (i + 1) + '">' + ic('recorte') + '</button>' +
      (i ? '<button class="ic" data-p="antes" data-i="' + i + '" aria-label="Mover página ' + (i + 1) + ' para antes">' + ic('voltar') + '</button>' : '') + '<button class="ic" data-p="tirar" data-i="' + i + '" aria-label="Remover página ' + (i + 1) + '">' + ic('lixo') + '</button></div></div>';
  }).join('') + '</div><div class="barra"><label class="bt opcao" style="box-shadow:none;min-height:48px;padding:0 10px;gap:8px">' + ic('mais') + 'Página<input type="file" accept="image/*" capture="environment"></label><button class="bt p" data-ok>Continuar</button></div>', {
    cheia: true, tentar: async function () { if (await confirmar('Descartar o que escaneou?', 'As páginas ainda não foram guardadas.', 'Descartar', true)) largar(); }
  });
  f.addEventListener('change', async function (e) {
    if (e.target.type === 'file') { var l = Array.from(e.target.files); if (l.length) porFotos(l, true); return; }
    var antes = P.map(function (p) { return p.modo; });
    try {
      for (var i = 0; i < P.length; i++) { tampa('Aplicando na página ' + (i + 1) + '…'); await respirar(); P[i].modo = e.target.value; await Imagem.processar(P[i]); }
    } catch (x) { P.forEach(function (p, j) { p.modo = antes[j]; }); avisar(x.message, true); }
    tampa(); telaPaginas();
  });
  f.addEventListener('click', async function (e) {
    var b = e.target.closest('[data-p]');
    if (!b) return;
    var i = Number(b.dataset.i);
    if (b.dataset.p === 'ajustar') return telaAjuste(P[i], false);
    if (b.dataset.p === 'antes') P.splice(i - 1, 0, P.splice(i, 1)[0]);
    else {
      if (!await confirmar('Remover a página ' + (i + 1) + '?', 'Ela sai deste documento.', 'Remover', true)) return;
      URL.revokeObjectURL(P.splice(i, 1)[0].url);
      if (!P.length) return largar();
    }
    telaPaginas();
  });
  $('[data-ok]', f).onclick = async function () {
    tampa('Montando o PDF…'); await respirar();
    try {
      var b = await Imagem.pdf(P);
      tampa();
      if (b.size > D.maxMB * 1048576) throw new Error('O PDF passou de ' + D.maxMB + ' MB. Divida em dois documentos.');
      telaFicha([{ id: novoId(), blob: b, nome: 'documento.pdf', paginas: P.length, mini: P[0].mini }], true);
    } catch (e) { tampa(); avisar(e.message, true); }
  };
}
function largar() {
  if (!scan) return;
  scan.paginas.forEach(function (p) { if (p.url) URL.revokeObjectURL(p.url); });
  var t = scan.tela; scan = null;
  if (t) fechar(t);
}
async function arquivosProntos(l) {
  var bons = [];
  tampa('Lendo os arquivos…'); await respirar();
  for (var i = 0; i < l.length; i++) {
    var a = l[i], ex = a.name.toLowerCase().split('.').pop();
    if (D.tipos.indexOf(ex) < 0) { avisar(a.name + ': tipo não aceito.', true); continue; }
    if (a.size > D.maxMB * 1048576) { avisar(a.name + ': passa de ' + D.maxMB + ' MB.', true); continue; }
    if (!a.size) { avisar(a.name + ': arquivo vazio.', true); continue; }
    var x = { id: novoId(), blob: a, nome: a.name, paginas: 0, mini: '' };
    try {
      if (/^(jpe?g|png|webp)$/.test(ex)) x.mini = Imagem.miniatura(await Imagem.paraTela(a, 800));
      if (ex === 'pdf') { var p = await abrirPdf(a); x.paginas = p.numPages; x.mini = Imagem.miniatura(await pagPdf(p, 1, 420)); p.destroy(); }
    } catch (e) { console.info('Sem miniatura', a.name); }
    bons.push(x);
  }
  tampa();
  if (bons.length) telaFicha(bons, false);
}

/* ---------- nomes padrão ----------
   [nome, categoria, outros jeitos de escrever, o que falta completar]. Sem o último, completa com o nome da pessoa. */
var TIPOS_DOC = [
  ['CNH', 'Documentos pessoais', 'cnh|habilitacao|carteira de motorista|carta de motorista'],
  ['RG', 'Documentos pessoais', 'rg|identidade'],
  ['CPF', 'Documentos pessoais', 'cpf'],
  ['Certidão de nascimento', 'Documentos pessoais', 'certidao de nascimento|registro de nascimento'],
  ['Certidão de casamento', 'Documentos pessoais', 'certidao de casamento'],
  ['Título de eleitor', 'Documentos pessoais', 'titulo de eleitor|titulo eleitoral'],
  ['Passaporte', 'Documentos pessoais', 'passaporte'],
  ['Carteira de trabalho', 'Trabalho', 'carteira de trabalho|ctps'],
  ['Cartão do SUS', 'Saúde', 'cartao do sus|cartao sus|cartao de saude'],
  ['Carteira de vacinação', 'Saúde', 'carteira de vacina|carteira de vacinacao|cartao de vacina|caderneta de vacinacao'],
  ['Comprovante de residência', 'Contas e comprovantes', 'comprovante de residencia|comprovante de endereco'],
  ['Nota fiscal', 'Notas fiscais', 'nota fiscal|nf|nfe|danfe', 'a loja ou o produto'],
  ['Garantia', 'Garantias e manuais', 'garantia', 'o produto'],
  ['Comprovante de pagamento', 'Contas e comprovantes', 'comprovante de pagamento', 'o que foi pago'],
  ['Conta de luz', 'Contas e comprovantes', 'conta de luz|conta de energia', 'o mês'],
  ['Conta de água', 'Contas e comprovantes', 'conta de agua', 'o mês'],
  ['Documento do veículo', 'Veículo', 'crlv|documento do carro|documento da moto|documento do veiculo', 'o modelo ou a placa'],
  ['Contrato', 'Outros', 'contrato', 'o assunto'],
  ['Receita médica', 'Saúde', 'receita medica', 'o remédio'],
  ['Exame', 'Saúde', 'exame', 'o tipo de exame'],
  ['Holerite', 'Trabalho', 'holerite|contracheque', 'o mês'],
  ['Imposto de renda', 'Banco e impostos', 'imposto de renda|irpf', 'o ano'],
  ['Certificado', 'Escola e cursos', 'certificado|diploma', 'o curso']
].map(function (t) { return { nome: t[0], categoria: t[1], outros: t[2].replace(/\|/g, ' '), acha: new RegExp('(^|[^a-z0-9])(' + t[2] + ')(?![a-z0-9])'), falta: t[3] || '' }; });
function tipoPorNome(n) { return TIPOS_DOC.find(function (t) { return t.nome === n; }); }
function tipoDoTitulo(titulo) { var s = semAcento(titulo); return TIPOS_DOC.find(function (t) { return t.acha.test(s); }); }
function noPadrao(titulo, t) { return semAcento(titulo).indexOf(semAcento(t.nome)) >= 0; }
function nomePadrao(t, pessoaId) { return t.nome + ' - ' + (t.falta ? '' : pessoaId ? pessoa(pessoaId).nome : ''); }
/* Escolher o tipo preenche nome e categoria; escrever "habilitação" oferece "CNH". */
function ligarNomes(form, idAtual) {
  var c = form.elements, dica = $('[data-dica]', form), auto = '';
  if (!c.tipo) return;
  function falar() {
    var v = c.titulo.value.trim(), t = tipoPorNome(c.tipo.value), outro = tipoDoTitulo(v);
    dica.textContent = '';
    if (t && t.falta && semAcento(v).replace(/[\s-]+$/, '') === semAcento(t.nome)) dica.textContent = 'Complete com ' + t.falta + '.';
    else if (outro && !outro.falta && !noPadrao(v, outro)) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'bt peq'; b.textContent = 'Usar o nome padrão: ' + nomePadrao(outro, c.pessoa.value).replace(/[\s-]+$/, '');
      b.onclick = function () { c.tipo.value = outro.nome; escolher(); };
      dica.appendChild(b);
    } else if (v && ativos().some(function (d) { return d.id !== idAtual && semAcento(d.titulo) === semAcento(v); })) dica.textContent = 'Já existe um documento com este nome. Se quiser diferenciar, acrescente o ano.';
  }
  function escolher() {
    var t = tipoPorNome(c.tipo.value);
    if (t) {
      auto = c.titulo.value = nomePadrao(t, c.pessoa.value);
      var k = D.categorias.find(function (x) { return semAcento(x.nome) === semAcento(t.categoria); });
      if (k) c.categoria.value = k.id;
      if (t.falta) { c.titulo.focus(); c.titulo.setSelectionRange(auto.length, auto.length); }
    }
    falar();
  }
  c.tipo.onchange = escolher;
  c.titulo.addEventListener('input', falar);
  form.addEventListener('change', function (e) {
    if (e.target.name !== 'pessoa') return;
    if (auto && c.titulo.value === auto) escolher(); else falar();
  });
  falar();
}
/* Depois de ler o texto, o app aponta documentos pessoais guardados com outro nome. */
function sugestoes() { return edita() ? ativos().filter(function (d) { return d.sugestao && tipoPorNome(d.sugestao); }) : []; }
function telaNomes() {
  var f = abrir(cab('Padronizar os nomes', true) + '<p class="sub" style="margin-bottom:14px">Li estes documentos e reconheci o tipo. Com nomes iguais para todos, fica mais fácil achar.</p><div class="pilha" data-l>' + sugestoes().map(function (d) {
    return '<div class="bloco nome" data-id="' + esc(d.id) + '"><small>' + esc(d.titulo) + '</small><b>' + esc(nomePadrao(tipoPorNome(d.sugestao), d.pessoaId)) + '</b><div class="par"><button class="bt peq p" data-n="usar">Usar este nome</button><button class="bt peq" data-n="manter">Deixar como está</button></div></div>';
  }).join('') + '</div>', { cheia: true });
  $('[data-l]', f).onclick = async function (e) {
    var b = e.target.closest('[data-n]');
    if (!b) return;
    var l = b.closest('.nome'), d = doc(l.dataset.id);
    l.querySelectorAll('button').forEach(function (x) { x.disabled = true; });
    try {
      var n = await chamar('editarDocumento', { id: d.id, titulo: b.dataset.n === 'usar' ? nomePadrao(tipoPorNome(d.sugestao), d.pessoaId) : d.titulo, pessoaId: d.pessoaId, categoriaId: d.categoriaId, data: d.data, validade: d.validade, valor: d.valor, obs: d.obs });
      n.criadoPor = d.criadoPor; Object.assign(d, n);
      cacheArq = cacheArq.filter(function (a) { return a.id !== d.id; });
      l.remove(); desenhar();
      if (!sugestoes().length) { fechar(f); avisar('Nomes conferidos.'); }
    } catch (x) { l.querySelectorAll('button').forEach(function (y) { y.disabled = false; }); falhou(x); }
  };
}

/* Ficha: serve para guardar (itens) e para editar (d). */
function htmlFicha(d, varios) {
  function grupo(t, com) { return '<optgroup label="' + t + '">' + TIPOS_DOC.filter(function (x) { return !!x.falta === com; }).map(function (x) { return '<option>' + x.nome + '</option>'; }).join('') + '</optgroup>'; }
  return (varios ? '' : '<label class="campo"><span>Que documento é?</span><select name="tipo"><option value="">Outro, ou escolha na lista…</option>' + grupo('De cada pessoa', false) + grupo('Contas, compras e outros', true) + '</select><small>Escolhendo aqui, o nome já sai no padrão.</small></label>' +
    campo('Nome do documento', 'name="titulo" maxlength="120" value="' + esc(d.titulo) + '" placeholder="Ex.: CNH - Maria"', d.id ? '' : 'Se deixar em branco, uso a categoria e a data.') + '<div class="sub dica" data-dica role="status"></div>') +
    '<fieldset><legend>De quem é?</legend><div class="quebra">' + D.pessoas.map(function (p) { return '<label class="chip" style="--c:' + esc(p.cor) + '"><input type="radio" name="pessoa" value="' + esc(p.id) + '"' + (d.pessoaId === p.id ? ' checked' : '') + ' required><i></i>' + esc(p.nome) + '</label>'; }).join('') + '</div></fieldset>' +
    '<label class="campo"><span>Categoria</span><select name="categoria" required><option value="">Escolha…</option>' + opcoesCat(d.categoriaId) + '</select></label>' +
    '<div class="par">' + campo('Data', 'name="data" type="date" value="' + esc(d.data) + '"') + campo('Validade', 'name="validade" type="date" value="' + esc(d.validade) + '"') + '</div>' +
    campo('Valor (R$)', 'name="valor" inputmode="decimal" placeholder="Opcional" value="' + (d.valor === null ? '' : Number(d.valor).toFixed(2).replace('.', ',')) + '"') +
    '<label class="campo"><span>Observação</span><textarea name="obs" maxlength="1000" placeholder="Loja, número, garantia… tudo aqui entra na busca">' + esc(d.obs) + '</textarea></label><p class="erro" role="alert"></p>';
}
function lerFicha(c) {
  var cat = c.categoria.value;
  if (!cat) throw new Error('Escolha a categoria.');
  var nome = c.titulo ? c.titulo.value.trim().replace(/\s+-$/, '') : '', t = tipoPorNome(nome);
  if (t && t.falta && c.data.value) nome += ' - ' + dataBr(c.data.value);
  return { titulo: c.titulo ? nome || categoria(cat) + (c.data.value ? ' ' + dataBr(c.data.value) : '') : '', pessoaId: c.pessoa.value, categoriaId: cat, data: c.data.value, validade: c.validade.value, valor: lerValor(c.valor.value), obs: c.obs.value };
}
/* Manda em pedaços: se a internet cair, tenta de novo o pedaço que faltou. */
async function enviarArquivo(x, pessoaId) {
  var tam = D.parteMB * 1048576, total = x.blob.size;
  for (var de = 0; de < total; de += tam) {
    var p = { id: x.id, de: de, total: total, nomeArquivo: x.nome, pessoaId: pessoaId, base64: await base64(x.blob.slice(de, de + tam)) }, r;
    try { r = await chamar('enviarParte', p); }
    catch (e) { if (e.codigo !== 'REENVIAR' && e.codigo !== undefined) throw e; if (x.repetiu) { x.repetiu = false; throw e; } x.repetiu = true; await respirar(); return enviarArquivo(x, pessoaId); }
    andamento(Math.min(1, (de + tam) / total));
    if (r.pronto) break;
  }
  x.repetiu = false;
}
function telaFicha(itens, veioDoScan) {
  var varios = itens.length > 1, sem = function (n) { return n.replace(/\.[^.]+$/, ''); };
  var meu = D.pessoas.find(function (p) { return p.nome === D.eu.nome; });
  var d = { titulo: veioDoScan || varios ? '' : sem(itens[0].nome), pessoaId: filtro.pessoa || (D.pessoas.length === 1 ? D.pessoas[0].id : meu ? meu.id : ''), categoriaId: filtro.categoria, data: hoje(), validade: '', valor: null, obs: '' };
  var f = abrir(cab(varios ? 'Guardar ' + itens.length + ' arquivos' : 'Sobre este documento') + (varios ? '<p class="sub" style="margin-bottom:14px">Cada um fica com o nome do próprio arquivo.</p>' : '') + '<form>' + htmlFicha(d, varios) + '<button class="bt p t" type="submit">Guardar</button></form>');
  ligarNomes($('form', f), '');
  aoEnviar($('form', f), 'Guardando…', async function (c) {
    var dados = lerFicha(c), total = itens.length;
    try {
      while (itens.length) {
        var x = itens[0];
        tampa(total > 1 ? 'Guardando ' + (total - itens.length + 1) + ' de ' + total + '…' : 'Guardando na gaveta…');
        await enviarArquivo(x, dados.pessoaId);
        var novo = await chamar('salvarDocumento', Object.assign({}, dados, { titulo: varios ? sem(x.nome) : dados.titulo, id: x.id, paginas: x.paginas, miniatura: x.mini }));
        if (!D) return;
        D.documentos.push(novo); minis[novo.id] = x.mini; itens.shift();
      }
    } finally { tampa(); }
    fechar(f); if (veioDoScan) largar();
    aba = 'docs'; filtro = { texto: '', pessoa: '', categoria: '', ordem: 'recentes', fav: false }; desenhar(); scrollTo(0, 0);
    avisar(total > 1 ? total + ' documentos guardados.' : 'Documento guardado.');
    lerPendentes();
  });
}
function telaEditar(id) {
  var d = doc(id), f = abrir(cab('Editar documento') + '<form>' + htmlFicha(d, false) + '<button class="bt p t" type="submit">Salvar</button></form>');
  ligarNomes($('form', f), id);
  aoEnviar($('form', f), 'Salvando…', async function (c) {
    var n = await chamar('editarDocumento', Object.assign(lerFicha(c), { id: id }));
    n.criadoPor = d.criadoPor; Object.assign(d, n);
    cacheArq = cacheArq.filter(function (a) { return a.id !== id; });
    fecharTudo(); desenhar(); avisar('Alterações salvas.');
  });
}

/* ---------- família ---------- */
function telaPessoa(id) {
  var p = D.pessoas.find(function (x) { return x.id === id; }) || { id: '', nome: '', parentesco: '', cor: D.cores[D.pessoas.length % D.cores.length] };
  var f = abrir(cab(id ? 'Editar pessoa' : 'Nova pessoa') + '<form>' + campo('Nome', 'name="nome" maxlength="60" required value="' + esc(p.nome) + '"') + campo('Parentesco', 'name="parentesco" maxlength="40" placeholder="Esposa, filho, mãe…" value="' + esc(p.parentesco) + '"') +
    '<fieldset><legend>Cor da aba</legend><div class="quebra">' + D.cores.map(function (c, i) { return '<label class="chip" style="--c:' + c + '"><input type="radio" name="cor" value="' + c + '" aria-label="Cor ' + (i + 1) + '"' + (c === p.cor ? ' checked' : '') + '><i style="width:22px;height:22px"></i></label>'; }).join('') + '</div></fieldset>' +
    '<p class="erro" role="alert"></p><button class="bt p t" type="submit">Salvar</button>' + (id ? '<button class="bt x t" type="button" data-ex>Excluir pessoa</button>' : '') + '</form>');
  aoEnviar($('form', f), 'Salvando…', async function (c) {
    var n = await chamar('salvarPessoa', { id: p.id, nome: c.nome.value, parentesco: c.parentesco.value, cor: c.cor.value });
    if (id) Object.assign(p, n); else D.pessoas.push(n);
    fechar(f); desenhar(); avisar('Pessoa salva.');
  });
  if (id) $('[data-ex]', f).onclick = function () { excluir(f, 'excluirPessoa', id, 'Excluir ' + p.nome + '?', 'Só é possível se não houver documentos dela.', function () { D.pessoas = D.pessoas.filter(function (x) { return x.id !== id; }); D.usuarios.forEach(function (u) { u.pessoas = u.pessoas.filter(function (i) { return i !== id; }); }); }); };
}
async function excluir(f, acao, id, t, s, depois) {
  if (!await confirmar(t, s, 'Excluir', true)) return;
  tampa('Excluindo…');
  try { await chamar(acao, { id: id }); depois(); fechar(f); desenhar(); avisar('Excluído.'); } catch (e) { falhou(e); }
  tampa();
}
function telaUsuario(id) {
  var u = D.usuarios.find(function (x) { return x.id === id; }) || { id: '', nome: '', usuario: '', perfil: 'membro', pessoas: [], ativo: true }, eu = id === D.eu.id, dono = u.google;
  var f = abrir(cab(id ? 'Editar usuário' : 'Novo usuário') + '<form autocomplete="off">' + campo('Nome', 'name="nome" maxlength="60" required value="' + esc(u.nome) + '"') +
    campo('Usuário para entrar', 'name="usuario" autocapitalize="none" spellcheck="false" autocomplete="off" required' + (dono ? ' readonly' : '') + ' value="' + esc(u.usuario) + '"', dono ? 'O dono entra com a conta Google.' : 'Sem espaço nem acento.') +
    (eu || dono ? '' : campo(id ? 'Nova senha provisória' : 'Senha provisória', 'name="senha" autocomplete="off" autocapitalize="none" spellcheck="false" minlength="8"' + (id ? '' : ' required'), id ? 'Deixe em branco para manter a atual.' : 'Passe para a pessoa. O app pede uma senha nova no primeiro acesso.')) +
    '<label class="campo"><span>O que pode fazer</span><select name="perfil"' + (eu || dono ? ' disabled' : '') + '><option value="membro">Ver, baixar, guardar e apagar</option><option value="leitura">Só ver e baixar</option><option value="admin">Administrador: vê tudo e cuida dos usuários</option></select></label>' +
    '<fieldset data-ps><legend>Pode ver os documentos de</legend>' + D.pessoas.map(function (p) { return '<label class="marcar"><input type="checkbox" name="ps" value="' + esc(p.id) + '"' + (u.pessoas.indexOf(p.id) >= 0 ? ' checked' : '') + '>' + esc(p.nome) + '</label>'; }).join('') + '</fieldset>' +
    (id && !eu && !dono ? '<label class="marcar"><input type="checkbox" name="ativo"' + (u.ativo ? ' checked' : '') + '> Acesso liberado</label>' : '') +
    '<p class="erro" role="alert"></p><button class="bt p t" type="submit">Salvar</button></form>');
  var form = $('form', f), sel = form.elements.perfil;
  sel.value = u.perfil;
  sel.onchange = function () { $('[data-ps]', f).hidden = sel.value === 'admin'; $('[data-ps]', f).style.display = sel.value === 'admin' ? 'none' : ''; };
  sel.onchange();
  aoEnviar(form, 'Salvando…', async function (c) {
    var n = await chamar('salvarUsuario', { id: u.id, nome: c.nome.value, usuario: c.usuario.value, senha: c.senha ? c.senha.value : '', perfil: sel.value, ativo: c.ativo ? c.ativo.checked : true, pessoas: Array.from(form.querySelectorAll('[name=ps]:checked'), function (x) { return x.value; }) });
    if (id) Object.assign(u, n); else D.usuarios.push(n);
    if (eu) { D.eu.nome = n.nome; D.eu.usuario = n.usuario; }
    var senha = c.senha ? c.senha.value : '';
    fechar(f); desenhar(); avisar('Usuário salvo.');
    if (senha) telaConvite(n.usuario, senha);
  });
}
function mensagemFamilia(u, senha) {
  return 'Oi! Já dá para ver os documentos da família no Gaveta.\n\nAbra: ' + linkApp() + '#f=' + D.familia + (u ? '\nUsuário: ' + u : '') + (senha ? '\nSenha provisória: ' + senha + '\n\nO app vai pedir para você criar a sua senha.' : '');
}
function telaConvite(u, senha) {
  var m = mensagemFamilia(u, senha);
  var f = abrir(cab(u ? 'Enviar o acesso' : 'Convidar a família') + '<div class="pilha"><p class="sub">' + (u ? 'Mande agora: por segurança, a senha provisória não aparece de novo.' : 'O link já abre com o código da família preenchido. Cada pessoa entra com o usuário e a senha que você criar.') + '</p><p class="opcao" style="white-space:pre-line;overflow-wrap:anywhere;cursor:auto">' + esc(m) + '</p><a class="bt p t" target="_blank" rel="noopener" href="' + esc('https://wa.me/?text=' + encodeURIComponent(m)) + '">Enviar pelo WhatsApp</a><button class="bt t" data-cp>Copiar</button></div>');
  $('[data-cp]', f).onclick = function () { navigator.clipboard.writeText(m).then(function () { avisar('Copiado.'); }, function () { avisar('Não deu para copiar. Selecione o texto e copie.', true); }); };
}
function telaCategoria(id) {
  var k = D.categorias.find(function (x) { return x.id === id; }) || { id: '', nome: '' };
  var f = abrir(cab(id ? 'Editar categoria' : 'Nova categoria') + '<form>' + campo('Nome', 'name="nome" maxlength="40" required value="' + esc(k.nome) + '"') + '<p class="erro" role="alert"></p><button class="bt p t" type="submit">Salvar</button>' + (id ? '<button class="bt x t" type="button" data-ex>Excluir categoria</button>' : '') + '</form>');
  aoEnviar($('form', f), 'Salvando…', async function (c) {
    var n = await chamar('salvarCategoria', { id: k.id, nome: c.nome.value });
    if (id) Object.assign(k, n); else D.categorias.push(n);
    fechar(f); desenhar(); avisar('Categoria salva.');
  });
  if (id) $('[data-ex]', f).onclick = function () { excluir(f, 'excluirCategoria', id, 'Excluir ' + k.nome + '?', 'Só é possível se nenhum documento usar esta categoria.', function () { D.categorias = D.categorias.filter(function (x) { return x.id !== id; }); }); };
}
async function telaHistorico() {
  var f = abrir(cab('Histórico', true) + '<div data-h class="abrindo"><span class="giro"></span></div>', { cheia: true }), h = $('[data-h]', f);
  try {
    var l = await chamar('historico');
    h.className = 'bloco'; h.innerHTML = l.map(function (x) { return '<div class="item"><span class="txt"><b>' + esc(x.usuario) + '</b> ' + esc(x.acao.charAt(0).toLowerCase() + x.acao.slice(1)) + (x.detalhe ? ' “' + esc(x.detalhe) + '”' : '') + '<small>' + quando(x.quando) + '</small></span></div>'; }).join('');
  } catch (e) { h.innerHTML = '<p>' + esc(e.message) + '</p>'; }
}

/* ---------- conta ---------- */
function telaSenha() {
  var f = abrir(cab('Trocar minha senha') + '<form>' + CAMPOS_SENHA + '<button class="bt p t" type="submit">Salvar senha nova</button></form>');
  aoEnviar($('form', f), 'Salvando…', async function (c) { await trocar(c); fechar(f); avisar('Senha trocada. Seus outros aparelhos foram desconectados.'); });
}
function telaDefinirPin() {
  var f = abrir(cab('PIN para abrir o app') + '<p class="sub" style="margin-bottom:14px">O app pede o PIN sempre que for aberto ou ficar parado. Assim, quem pegar seu celular não vê os documentos.</p><form>' +
    (D.eu.google ? '' : campo('Sua senha', 'name="senha" type="password" autocomplete="current-password" required')) + campo(D.eu.temPin ? 'PIN novo' : 'PIN', 'name="pin" type="password" inputmode="numeric" autocomplete="off" maxlength="6" pattern="[0-9]{6}" title="6 números"', '6 números. Evite 123456 e datas de nascimento.') +
    '<p class="erro" role="alert"></p><button class="bt p t" type="submit">Salvar PIN</button>' + (D.eu.temPin ? '<button class="bt x t" type="button" data-off>Desligar o PIN</button>' : '') + '</form>');
  var c = $('form', f).elements;
  async function salvar(pin) {
    await chamar('definirPin', { senha: c.senha ? c.senha.value : '', pin: pin });
    D.eu.temPin = !!pin; fechar(f); desenhar(); avisar(pin ? 'PIN ligado.' : 'PIN desligado.');
  }
  aoEnviar($('form', f), 'Salvando…', async function () {
    if (!c.pin.value) throw new Error('Digite o PIN de 6 números.');
    await salvar(c.pin.value);
  });
  if (D.eu.temPin) $('[data-off]', f).onclick = async function () {
    var er = $('.erro', f);
    if (c.senha && !c.senha.value) { er.textContent = 'Digite sua senha para desligar o PIN.'; return; }
    tampa('Desligando…');
    try { await salvar(''); } catch (e) { er.textContent = e.message; }
    tampa();
  };
}
async function telaAparelhos() {
  var f = abrir(cab('Aparelhos conectados', true) + '<p class="sub" style="margin-bottom:14px">Não reconhece algum? Desconecte e troque sua senha.</p><div data-l class="abrindo"><span class="giro"></span></div>', { cheia: true }), l = $('[data-l]', f);
  try {
    var r = await chamar('aparelhos');
    l.className = 'bloco';
    l.innerHTML = r.map(function (x) { return '<div class="item">' + ic('celular') + '<span class="txt">' + esc(x.aparelho) + '<small>' + (x.atual ? 'Este aparelho' : 'Entrou em ' + quando(x.criadaEm)) + '</small></span>' + (x.atual ? '' : '<button class="bt peq x" data-d="' + esc(x.id) + '">Desconectar</button>') + '</div>'; }).join('');
    l.onclick = async function (e) {
      var b = e.target.closest('[data-d]');
      if (!b) return;
      b.disabled = true;
      try { await chamar('desconectarAparelho', { id: b.dataset.d }); b.closest('.item').remove(); avisar('Aparelho desconectado.'); } catch (x) { b.disabled = false; falhou(x); }
    };
  } catch (e) { l.innerHTML = '<p>' + esc(e.message) + '</p>'; }
}
function telaLicenca() {
  var l = D.licenca, c = l.contato;
  var f = abrir(cab('Assinatura') + '<div class="pilha"><h3>' + nomeLicenca(l) + '</h3>' + (LICENCA[l.situacao][1] ? '<p class="sub">' + LICENCA[l.situacao][1] + '</p>' : '') + '<dl>' + linhaDl('Válida até', l.validade ? dataBr(l.validade) : 'Sem vencimento') + linhaDl('Usuários', l.limiteUsuarios ? 'até ' + l.limiteUsuarios : 'sem limite') + '</dl></div>' +
    (l.validade ? '<form style="margin:20px 0 10px"><label class="campo"><span>' + (l.teste ? 'Quero assinar por' : 'Quero renovar por') + '</span><select name="interesse">' + opcoesMeses(1) + '</select></label><p class="erro" role="alert"></p><button class="bt p t" type="submit">Enviar pedido</button></form>' : '') +
    '<div class="pilha"><a class="bt t" target="_blank" rel="noopener" href="' + esc(linkZap(c.whatsapp, 'Olá! Sou ' + D.eu.nome + ' e quero falar sobre a assinatura do Gaveta.')) + '">Falar com ' + esc(c.nome) + '</a><button class="bt t" data-c>Conferir agora</button></div>');
  if (l.validade) aoEnviar($('form', f), 'Enviando…', async function (e) { await chamar('assinar', { interesse: e.interesse.value }); fechar(f); avisar('Pedido enviado. ' + c.nome + ' vai falar com você.'); });
  var b = $('[data-c]', f);
  b.onclick = async function () { b.disabled = true; try { D.licenca = await chamar('conferirLicenca'); fechar(f); desenhar(); avisar(nomeLicenca(D.licenca) + (D.licenca.validade ? ' até ' + dataBr(D.licenca.validade) : '') + '.'); } catch (e) { b.disabled = false; falhou(e); } };
}
function telaLixeira() {
  var l = D.documentos.filter(function (d) { return d.apagadoEm; }).sort(function (a, b) { return b.apagadoEm.localeCompare(a.apagadoEm); });
  var f = abrir(cab('Lixeira', true) + (l.length ? '<p class="sub" style="margin-bottom:30px">Toque em um documento para restaurar' + (admin() ? ' ou excluir de vez' : '') + '.</p><div class="lista">' + l.map(function (d) { return cartao(d, 'daLixeira'); }).join('') + '</div>' : '<div class="vazio"><h2>Lixeira vazia</h2></div>'), { cheia: true });
  buscarMinis();
  return f;
}
function telaDaLixeira(id) {
  var d = doc(id), f = abrir('<div class="pilha"><h2>' + esc(d.titulo) + '</h2><p class="sub">Apagado em ' + quando(d.apagadoEm) + '</p><button class="bt p t" data-r>Restaurar</button>' + (admin() ? '<button class="bt x t" data-x>Excluir de vez</button>' : '') + '<button class="bt t" data-a="fechar">Cancelar</button></div>');
  async function fazer(acao, texto, ok, depois) {
    tampa(texto);
    try { await chamar(acao, { id: id }); depois(); fecharTudo(); desenhar(); telaLixeira(); avisar(ok); } catch (e) { falhou(e); }
    tampa();
  }
  $('[data-r]', f).onclick = function () { fazer('restaurarDocumento', 'Restaurando…', 'Documento restaurado.', function () { d.apagadoEm = ''; }); };
  if (admin()) $('[data-x]', f).onclick = async function () {
    if (await confirmar('Excluir de vez?', '“' + d.titulo + '” sai do app e não volta. O arquivo ainda fica 30 dias na lixeira do Google Drive da conta dona do app.', 'Excluir de vez', true)) fazer('excluirDefinitivo', 'Excluindo…', 'Documento excluído.', function () { D.documentos = D.documentos.filter(function (x) { return x.id !== id; }); });
  };
}
function telaAjuda() {
  var l = [['Escanear um documento', 'Toque em Guardar e em Escanear com a câmera. Ponha a folha sobre um fundo escuro, com boa luz, e fotografe de cima. O app acha os cantos; arraste os pontos se precisar. Para mais folhas, toque em Página. No fim, toque em Continuar, preencha a ficha e guarde.'],
    ['Guardar PDF ou XML de nota fiscal', 'Toque em Guardar e em Enviar arquivo pronto. Pode escolher vários de uma vez. Cada arquivo pode ter até ' + D.maxMB + ' MB.'],
    ['Dar nomes no padrão', 'Ao guardar, escolha em Que documento é? e o nome sai pronto, como CNH - Maria. Se você escrever habilitação, o app oferece CNH. Depois de ler o texto, ele também avisa na aba Documentos quando reconhece um documento guardado com outro nome. Você decide se troca.'],
    ['Achar um documento', 'Use a busca do topo: ela procura na ficha e também no texto escrito dentro do documento, como o nome da loja ou o CPF. Depois de guardar, o app leva alguns segundos para ler o texto; deixe-o aberto. Letra de mão e foto borrada podem não ser lidas. Os botões com cores filtram por pessoa.'],
    ['Baixar ou mandar no WhatsApp', 'Abra o documento e espere ele aparecer. Baixar salva no celular. Enviar abre a lista de aplicativos, quando o navegador permite.'],
    ['Avisos de validade', 'Preencha a validade de CNH, seguro, garantia e outros. A aba Validades mostra o que já venceu e o que vence em 30 dias.'],
    ['Cadastrar a família', 'Só o administrador. Ninguém da família precisa de Gmail. Na aba Família, Pessoas são os donos dos documentos, e podem ser crianças. Usuários são quem entra com senha. Em cada usuário você marca de quem ele pode ver os documentos.'],
    ['Proteger com PIN', 'Em Conta, PIN para abrir o app, escolha 6 números. O app passa a pedir o PIN ao abrir e quando fica parado. Esqueceu? Toque em Esqueci o PIN, entre de novo e crie outro.'],
    ['Perdi o celular', 'Entre por outro aparelho, abra Conta, Aparelhos conectados e desconecte o celular perdido. Depois troque sua senha, do app ou do Google.'],
    ['Apaguei sem querer', 'Vá em Conta, Lixeira, toque no documento e em Restaurar.'],
    ['Onde ficam os arquivos', 'Na pasta Gaveta, no Google Drive de quem criou. Pode mover a pasta de lugar, mas não apague nem edite a planilha de dados que fica dentro dela.'],
    ['Pôr o app na tela inicial', 'Em Conta, ou na tela de entrada, toque em Instalar no celular. No Android, confirme em Instalar. No iPhone, siga os passos que aparecem, pelo Safari.']];
  abrir(cab('Como usar', true) + '<div class="pilha">' + l.map(function (x) { return '<details><summary>' + x[0] + '</summary><p>' + x[1] + '</p></details>'; }).join('') + '</div>', { cheia: true });
}

/* ---------- toques ---------- */
function abrirPainel() { clearInterval(vigia); fecharTudo(); Painel.abrir(function (motivo) {
  window.MODO = 'app';
  if (motivo) { Memoria.gravar('painel', ''); avisar(motivo, true); }
  if (D) desenhar(); else comecar();
}); }
var TOQUES = {
  google: irAoGoogle, familia_: function () { telaFamilia(); }, voltarEntrada: function () { Memoria.gravar('familia', ''); telaEntrar(); }, verConta: function () { verConta(); }, outroPedido: function () { telaPedido(); },
  outraConta: function () { clearInterval(vigia); Memoria.gravar('conta', ''); Memoria.gravar('painel', ''); telaEntrar(); }, painel: abrirPainel, instalar: Instalar.abrir, convidar: function () { telaConvite(); },
  fechar: tentarFechar, guardar: telaGuardar, nomes: telaNomes, ver: verDoc, editar: telaEditar, pessoaForm: telaPessoa, usuarioForm: telaUsuario, categoriaForm: telaCategoria,
  historico: telaHistorico, pin: telaDefinirPin, aparelhos: telaAparelhos, licenca: telaLicenca, senha: telaSenha, lixeira: telaLixeira, daLixeira: telaDaLixeira, ajuda: telaAjuda,
  aba: function (id) { aba = id; desenhar(); scrollTo(0, 0); },
  pessoa: function (id) { filtro.pessoa = id; if (!id) filtro.fav = false; limite = 40; manterFila(corpo); },
  fav: function () { filtro.fav = !filtro.fav; limite = 40; manterFila(corpo); },
  maisDocs: function () { limite += 40; corpo(); },
  limpar: function () { filtro.texto = filtro.pessoa = filtro.categoria = ''; filtro.fav = false; procurarDentro(); desenhar(); },
  apagar: async function (id) {
    var d = doc(id);
    if (!await confirmar('Apagar este documento?', '“' + d.titulo + '” vai para a lixeira. Dá para restaurar depois.', 'Apagar', true)) return;
    tampa('Apagando…');
    try { await chamar('apagarDocumento', { id: id }); d.apagadoEm = new Date().toISOString(); fecharTudo(); desenhar(); avisar('Documento na lixeira.'); } catch (e) { falhou(e); }
    tampa();
  },
  atualizar: async function () { tampa('Atualizando…'); try { await carregar(); avisar('Lista atualizada.'); } catch (e) { falhou(e); } tampa(); },
  sair: async function () {
    if (!await confirmar('Sair deste celular?', 'Você vai precisar do usuário e da senha para entrar de novo.', 'Sair')) return;
    tampa('Saindo…');
    try { await chamar('sair'); } catch (e) { console.info('Sessão encerrada só no aparelho'); }
    esquecer(); Memoria.gravar('painel', ''); tampa(); telaEntrar();
  }
};
function manterFila(f) { var x = $('.fila'), s = x ? x.scrollLeft : 0; f(); x = $('.fila'); if (x) x.scrollLeft = s; }
document.addEventListener('click', function (e) {
  var b = e.target.closest('[data-a]');
  if (window.MODO !== 'painel' && b && TOQUES[b.dataset.a]) TOQUES[b.dataset.a](b.dataset.id);
});
document.addEventListener('change', function (e) {
  var k = e.target.dataset && e.target.dataset.f;
  if (k) { filtro[k] = e.target.value; limite = 40; manterFila(corpo); }
});

/* Saiu do app por mais de 5 minutos: pede o PIN ao voltar. */
var saiuEm = 0;
document.addEventListener('visibilitychange', function () {
  if (document.hidden) { saiuEm = Date.now(); return; }
  if (D && D.eu.temPin && saiuEm && Date.now() - saiuEm > 3e5) telaPin(); else lerPendentes();
});

/* ---------- começo ---------- */
async function comecar() {
  var q = new URLSearchParams(location.search), f = location.hash.match(/^#f=([A-Za-z0-9]{4,12})$/);
  try {
    if (!window.GAVETA || !window.GAVETA.SERVIDOR) return moldura('<h2>Falta publicar o servidor</h2><p>Rode o <b>Publicar.ps1</b> no computador para ligar este site ao servidor.</p>');
    if (q.get('state') && (q.get('code') || q.get('error'))) { try { INFO = await servidor('estado', ''); return await voltaDoGoogle(q); } catch (e) { return telaEntrar(e.message); } }
    if (f) { Memoria.gravar('familia', f[1].toUpperCase()); history.replaceState(null, '', linkApp()); }
    token = Memoria.ler('token');
    if (token) {
      try { return await carregar(true); }
      catch (e) { if (e.codigo === 'TROCAR_SENHA' || e.codigo === 'PIN') return; if (e.codigo === 'GOOGLE') return telaEntrar(e.message); if (e.codigo !== 'SESSAO') throw e; esquecer(); }
    }
    INFO = await servidor('estado', '');
    if (!INFO.instalado) return moldura('<h2>Falta instalar</h2><p>No Apps Script do servidor, execute a função <b>instalar</b> uma vez. Depois atualize esta página.</p>');
    if (!INFO.configurado) return telaConfigurar();
    if (Memoria.ler('conta')) { try { conta = await naConta('situacao'); return telaConta(); } catch (e) { if (e.codigo === 'SESSAO') return; throw e; } }
    telaEntrar();
  } catch (e) {
    moldura('<h2>Não abriu</h2><p>' + esc(e.message) + '</p><button class="bt p t" data-de-novo>Tentar de novo</button>');
    $('[data-de-novo]', app).onclick = function () { app.innerHTML = '<div class="abrindo"><span class="giro"></span></div>'; comecar(); };
  }
}
comecar();
})();
