<!doctype html>
<html lang="pt-BR">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Painel de contexto</title>
    <link rel="icon" href="favicon.ico" sizes="any">
    <link rel="stylesheet" href="css/painel.css">
</head>
<body>
<header class="topo">
    <h1>Painel de contexto</h1>
    <form id="form-pasta" class="pasta" autocomplete="off">
        <input id="campo-pasta" type="text" spellcheck="false"
               placeholder="Pasta do projeto ou do contexto (ex.: E:\laragon\www\horifood)">
        <button type="button" id="btn-procurar" class="sec">Procurar…</button>
        <button type="submit">Carregar</button>
    </form>
    <div class="barra-auto">
        <label><input type="checkbox" id="auto"> Atualizar sozinho (10 s)</label>
        <button type="button" id="btn-atualizar" class="sec">Atualizar agora</button>
        <span id="lido-em" class="discreto"></span>
        <button type="button" id="btn-encerrar" class="perigo">Encerrar servidor</button>
    </div>
</header>

<main id="conteudo">
    <p class="vazio">Informe a pasta e clique em <strong>Carregar</strong>. O painel só lê
        <code>pendencias.md</code> e <code>estado-atual.md</code>; nada é gravado.</p>
</main>

<dialog id="dlg-pastas">
    <div class="dlg-cab">
        <strong>Escolher pasta</strong>
        <button type="button" id="dlg-fechar" class="sec">Fechar</button>
    </div>
    <div class="dlg-caminho">
        <button type="button" id="dlg-subir" class="sec">⬆ Subir</button>
        <code id="dlg-atual"></code>
    </div>
    <ul id="dlg-lista" class="dlg-lista"></ul>
    <div class="dlg-rodape">
        <span id="dlg-aviso" class="discreto"></span>
        <button type="button" id="dlg-usar">Usar esta pasta</button>
    </div>
</dialog>

<script src="js/painel.js"></script>
</body>
</html>
