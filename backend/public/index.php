<?php
declare(strict_types=1);

$root = dirname(__DIR__);
$envFile = $root . '/.env';
if (is_file($envFile)) {
    foreach (file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
        if (str_starts_with(ltrim($line), '#') || !str_contains($line, '=')) continue;
        [$key, $value] = explode('=', $line, 2);
        $key = trim($key);
        $value = trim($value);
        if ($key !== '' && getenv($key) === false) putenv("$key=$value");
    }
}

session_start([
    'cookie_httponly' => true,
    'cookie_samesite' => 'Lax',
    'cookie_secure' => filter_var(getenv('APP_ENV') === 'production', FILTER_VALIDATE_BOOLEAN),
]);

require_once $root . '/core/Response.php';
require_once $root . '/core/Request.php';
require_once $root . '/core/Database.php';
require_once $root . '/core/Auth.php';
require_once $root . '/core/Validator.php';
require_once $root . '/core/Router.php';

use App\Core\Response;
use App\Core\Request;
use App\Core\Router;

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$allowedOrigins = array_filter([
    rtrim(getenv('APP_URL') ?: '', '/'),
    'https://lndchairs.com',
]);
if ($origin !== '' && in_array(rtrim($origin, '/'), $allowedOrigins, true)) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
}
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Headers: Content-Type, X-CSRF-TOKEN');
header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
if (strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

$router = new Router();
require $root . '/routes/api.php';

try {
    $request = new Request();
    $response = $router->dispatch($request);
    Response::send($response);
} catch (Throwable $e) {
    $debug = filter_var(getenv('APP_DEBUG') ?: 'false', FILTER_VALIDATE_BOOLEAN);
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
        'ok' => false,
        'error' => 'internal_error',
        'message' => $debug ? $e->getMessage() : 'An unexpected server error occurred.',
    ]);
}
