<?php

namespace App\Core;

class Response
{
    public static function json(mixed $data, int $status = 200): array
    {
        return ['status' => $status, 'body' => $data];
    }
    public static function send(array $response): void
    {
        http_response_code((int)($response['status'] ?? 200));
        header('Content-Type: application/json; charset=utf-8');
        $body = $response['body'] ?? null;
        echo json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    }
}
