<?php

namespace App\Core;

class Request
{
    public string $method;
    public string $path;
    public array $query;
    public array $body;
    public array $headers;
    public function __construct()
    {
        $this->method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
        $uri = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
        $apiIndex = strpos($uri, '/api/');
        if ($apiIndex !== false) {
            $uri = substr($uri, $apiIndex);
        } else {
            $script = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/index.php')), '/');
            if ($script !== '' && $script !== '/' && str_starts_with($uri, $script)) {
                $uri = substr($uri, strlen($script));
            }
        }
        $this->path = '/' . trim((string)$uri, '/');
        if ($this->path === '//') $this->path = '/';
        $this->query = $_GET;
        $contentType = $_SERVER['CONTENT_TYPE'] ?? '';
        $raw = file_get_contents('php://input');
        $this->body = str_contains(strtolower($contentType), 'application/json') && $raw
            ? (json_decode($raw, true) ?: [])
            : array_merge($_POST, $_GET);
        $this->headers = function_exists('getallheaders') ? (array)getallheaders() : [];
    }
    public function input(string $key, mixed $default = null): mixed
    {
        return array_key_exists($key, $this->body) ? $this->body[$key] : $default;
    }
}
