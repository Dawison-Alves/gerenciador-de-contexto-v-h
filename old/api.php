<?php
declare(strict_types=1);

require __DIR__ . '/leitor.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function responder(array $dados, int $codigo = 200): never
{
    http_response_code($codigo);
    echo json_encode($dados, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

// Painel é só para uso local: recusa acesso vindo de outra máquina.
$ip = $_SERVER['REMOTE_ADDR'] ?? '';
if (!in_array($ip, ['127.0.0.1', '::1'], true)) {
    responder(['erro' => 'Este painel só aceita acesso local.'], 403);
}
$host = strtolower((string) preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'] ?? ''));
if (!in_array($host, ['localhost', '127.0.0.1', '[::1]'], true) && !str_ends_with($host, '.test')) {
    responder(['erro' => 'Host não permitido.'], 403);
}

$acao = $_GET['acao'] ?? '';

try {
    if ($acao === 'encerrar') {
        if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
            responder(['erro' => 'Use POST.'], 405);
        }
        // Só encerra o servidor embutido do PHP (iniciar-painel.bat); nunca Apache/Laragon.
        if (PHP_SAPI !== 'cli-server') {
            responder(['erro' => 'Encerrar só funciona quando o painel foi aberto por iniciar-painel.bat ou "php -S".'], 400);
        }
        // Marca para o .bat saber que foi um encerramento pedido (e não um erro).
        @file_put_contents(__DIR__ . DIRECTORY_SEPARATOR . '.encerrado', '1');
        $pid = (int) getmypid();
        // Mata o servidor 1 segundo depois, para a resposta chegar ao navegador antes.
        if (DIRECTORY_SEPARATOR === '\\') {
            $cmd = 'start /B cmd /c "ping -n 2 127.0.0.1 >nul & taskkill /F /PID ' . $pid . ' >nul 2>&1"';
        } else {
            $cmd = 'nohup sh -c "sleep 1; kill ' . $pid . '" >/dev/null 2>&1 &';
        }
        pclose(popen($cmd, 'r'));
        responder(['ok' => true]);
    }

    if ($acao === 'listar') {
        responder(listarPastas((string) ($_GET['pasta'] ?? '')));
    }

    if ($acao === 'ler') {
        $resolvida = resolverPasta((string) ($_GET['pasta'] ?? ''));
        if ($resolvida === null) {
            responder([
                'erro' => 'Não encontrei pendencias.md nessa pasta nem em contexto/. '
                        . 'Escolha a raiz do projeto ou a própria pasta do contexto.',
            ], 404);
        }
        $contexto = $resolvida['contexto'];
        responder([
            'raiz'       => $resolvida['raiz'],
            'contexto'   => $contexto,
            'estado'     => lerEstado($contexto . DIRECTORY_SEPARATOR . 'estado-atual.md'),
            'pendencias' => lerPendencias($contexto . DIRECTORY_SEPARATOR . 'pendencias.md'),
            'lidoEm'     => date('Y-m-d H:i:s'),
        ]);
    }

    responder(['erro' => 'Ação inválida.'], 400);
} catch (Throwable $e) {
    responder(['erro' => $e->getMessage()], 500);
}
