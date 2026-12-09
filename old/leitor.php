<?php
declare(strict_types=1);

/**
 * Leitor do sistema de contexto. SOMENTE LEITURA: nenhuma função aqui grava arquivo.
 * Lê apenas `pendencias.md` e `estado-atual.md`.
 */

function normalizar(string $texto): string
{
    // Sem mbstring (que pode estar desligada no PHP): troca acentos (minúsculos e
    // maiúsculos) e só depois aplica strtolower, que é seguro para ASCII.
    $texto = strtr(trim($texto), [
        'á' => 'a', 'à' => 'a', 'â' => 'a', 'ã' => 'a',
        'é' => 'e', 'ê' => 'e', 'í' => 'i',
        'ó' => 'o', 'ô' => 'o', 'õ' => 'o',
        'ú' => 'u', 'ç' => 'c',
        'Á' => 'a', 'À' => 'a', 'Â' => 'a', 'Ã' => 'a',
        'É' => 'e', 'Ê' => 'e', 'Í' => 'i',
        'Ó' => 'o', 'Ô' => 'o', 'Õ' => 'o',
        'Ú' => 'u', 'Ç' => 'c',
    ]);
    return strtolower($texto);
}

function lerArquivo(string $caminho): string
{
    $conteudo = (string) @file_get_contents($caminho);
    return ltrim($conteudo, "\xEF\xBB\xBF"); // remove BOM
}

/**
 * Aceita a raiz do projeto (com subpasta `contexto/`) ou a própria pasta do contexto.
 * @return array{raiz:string, contexto:string}|null
 */
function resolverPasta(string $pasta): ?array
{
    $pasta = trim($pasta);
    if ($pasta === '') {
        return null;
    }
    $real = realpath($pasta);
    if ($real === false || !is_dir($real)) {
        return null;
    }
    $candidatos = [$real . DIRECTORY_SEPARATOR . 'contexto', $real];
    foreach ($candidatos as $candidato) {
        if (is_file($candidato . DIRECTORY_SEPARATOR . 'pendencias.md')) {
            return ['raiz' => $real, 'contexto' => $candidato];
        }
    }
    return null;
}

/** Divide uma linha de tabela Markdown respeitando `\|` dentro da célula. */
function dividirLinha(string $linha): array
{
    $linha = trim($linha);
    $linha = preg_replace('/^\||\|$/', '', $linha);
    $partes = preg_split('/(?<!\\\\)\|/', $linha);
    return array_map(static fn($p) => trim(str_replace('\|', '|', $p)), $partes);
}

/**
 * Lê todas as tabelas Markdown, agrupadas pelo título `##` mais próximo.
 * Cada linha vira um array associativo com o cabeçalho normalizado como chave.
 * @return array<string, list<array<string,string>>>
 */
function lerTabelas(string $md): array
{
    $secoes = [];
    $secao = '';
    $cabecalho = null;

    foreach (preg_split('/\R/', $md) as $linha) {
        if (preg_match('/^##\s+(.+)$/u', $linha, $m)) {
            $secao = normalizar($m[1]);
            $cabecalho = null;
            continue;
        }
        if (!str_starts_with(ltrim($linha), '|')) {
            $cabecalho = null;
            continue;
        }
        $celulas = dividirLinha($linha);
        if ($cabecalho === null) {
            $cabecalho = array_map('normalizar', $celulas);
            continue;
        }
        if (preg_match('/^:?-+:?$/', $celulas[0] ?? '')) {
            continue; // linha separadora |---|---|
        }
        $linhaAssoc = [];
        foreach ($cabecalho as $i => $nome) {
            $linhaAssoc[$nome] = $celulas[$i] ?? '';
        }
        $secoes[$secao][] = $linhaAssoc;
    }
    return $secoes;
}

function secaoComPrefixo(array $tabelas, string $prefixo): array
{
    foreach ($tabelas as $nome => $linhas) {
        if (str_starts_with((string) $nome, $prefixo)) {
            return $linhas;
        }
    }
    return [];
}

function campo(array $linha, array $prefixos): string
{
    foreach ($linha as $chave => $valor) {
        foreach ($prefixos as $prefixo) {
            if (str_starts_with((string) $chave, $prefixo)) {
                return (string) $valor;
            }
        }
    }
    return '';
}

/** Converte uma linha da tabela no formato único usado pela tela. Ignora linhas sem ID P-###. */
function montarPendencias(array $linhas, ?string $statusFixo): array
{
    $saida = [];
    foreach ($linhas as $linha) {
        $id = strtoupper(campo($linha, ['id']));
        if (!preg_match('/^P-\d+$/', $id)) {
            continue; // ignora a linha vazia do template
        }
        $saida[] = [
            'id'         => $id,
            'pri'        => (int) campo($linha, ['pri']),
            'status'     => $statusFixo ?? normalizar(campo($linha, ['status'])),
            'origem'     => normalizar(campo($linha, ['origem'])),
            'titulo'     => campo($linha, ['titulo']),
            'dono'       => campo($linha, ['dono']),
            'motivo'     => campo($linha, ['motivo']),
            'evidencia'  => campo($linha, ['evidencia']),
            'atualizado' => campo($linha, ['atualizado', 'validado', 'data']),
        ];
    }
    return $saida;
}

function lerPendencias(string $caminho): array
{
    $md = lerArquivo($caminho);
    $tabelas = lerTabelas($md);

    $ativas     = montarPendencias(secaoComPrefixo($tabelas, 'ativas'), null);
    $concluidas = montarPendencias(secaoComPrefixo($tabelas, 'concluidas'), 'concluido');
    $descartadas = montarPendencias(secaoComPrefixo($tabelas, 'descartadas'), 'descartado');

    $declaradas = preg_match('/^\s*-\s*Ativas:\s*(\d+)/mi', $md, $m) ? (int) $m[1] : null;
    $ultimoId = preg_match('/ultimo_id:\s*(P-\d+)/i', $md, $m) ? strtoupper($m[1]) : null;

    $contagem = ['pendente' => 0, 'parcial' => 0, 'analise' => 0];
    foreach ($ativas as $p) {
        if (isset($contagem[$p['status']])) {
            $contagem[$p['status']]++;
        }
    }

    return [
        'ativas'         => $ativas,
        'concluidas'     => $concluidas,
        'descartadas'    => $descartadas,
        'contagem'       => $contagem,
        'ativasCalculadas' => array_sum($contagem),
        'ativasDeclaradas' => $declaradas,
        'ultimoId'       => $ultimoId,
    ];
}

function lerEstado(string $caminho): array
{
    if (!is_file($caminho)) {
        return ['existe' => false, 'yaml' => [], 'anotacoes' => []];
    }
    $md = lerArquivo($caminho);

    // Bloco ```yaml do topo
    $yaml = [];
    if (preg_match('/```yaml\R(.*?)```/s', $md, $m)) {
        foreach (preg_split('/\R/', $m[1]) as $linha) {
            $linha = trim(preg_replace('/#.*$/', '', $linha));
            if ($linha === '' || !str_contains($linha, ':')) {
                continue;
            }
            [$chave, $valor] = array_map('trim', explode(':', $linha, 2));
            $yaml[$chave] = ($valor === '' || strtolower($valor) === 'null') ? null : $valor;
        }
    }

    // Bloco "Anotações manuais": vai até a próxima linha de traços ou próximo `##`
    $anotacoes = [];
    $dentro = false;
    foreach (preg_split('/\R/', $md) as $linha) {
        if (!$dentro) {
            if (preg_match('/^##\s+Anota[cç]/iu', $linha)) {
                $dentro = true;
            }
            continue;
        }
        if (preg_match('/^-{3,}\s*$/', $linha) || preg_match('/^##\s/', $linha)) {
            break;
        }
        $limpa = trim($linha);
        if ($limpa === '' || str_starts_with($limpa, '>')) {
            continue;
        }
        $limpa = preg_replace('/^[-*]\s+/', '', $limpa);
        $id = null;
        if (preg_match('/^(P-\d+)\b[\s:.\-—]*(.*)$/u', $limpa, $m)) {
            $id = strtoupper($m[1]);
            $limpa = $m[2];
        }
        $anotacoes[] = ['id' => $id, 'texto' => $limpa];
    }

    return ['existe' => true, 'yaml' => $yaml, 'anotacoes' => $anotacoes];
}

/** Lista subpastas de um caminho (vazio = raízes do sistema). Só leitura de diretório. */
function listarPastas(string $caminho): array
{
    $windows = DIRECTORY_SEPARATOR === '\\';

    if (trim($caminho) === '') {
        $raizes = [];
        if ($windows) {
            foreach (range('A', 'Z') as $letra) {
                $raiz = $letra . ':\\';
                if (@is_dir($raiz)) {
                    $raizes[] = ['nome' => $letra . ':', 'caminho' => $raiz, 'temContexto' => false];
                }
            }
        } else {
            $raizes[] = ['nome' => '/', 'caminho' => '/', 'temContexto' => false];
        }
        return ['caminho' => '', 'pai' => null, 'pastas' => $raizes, 'temContexto' => false];
    }

    $real = realpath($caminho);
    if ($real === false || !is_dir($real)) {
        throw new RuntimeException('Pasta não encontrada.');
    }

    $pai = dirname($real);
    if ($pai === $real) {
        $pai = $windows ? '' : null; // chegou na raiz
    }

    $pastas = [];
    $itens = @scandir($real) ?: [];
    foreach ($itens as $item) {
        if ($item === '.' || $item === '..') {
            continue;
        }
        $completo = $real . DIRECTORY_SEPARATOR . $item;
        if (!@is_dir($completo)) {
            continue;
        }
        $pastas[] = [
            'nome'        => $item,
            'caminho'     => $completo,
            'temContexto' => resolverPasta($completo) !== null,
        ];
    }

    return [
        'caminho'     => $real,
        'pai'         => $pai,
        'pastas'      => $pastas,
        'temContexto' => resolverPasta($real) !== null,
    ];
}
