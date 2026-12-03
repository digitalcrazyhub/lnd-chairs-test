<?php

namespace App\Core;

class Response
{
    public static function json(mixed $data, int $status = 200): array
    {
        if (is_array($data)) {
            $isSuccess = $status >= 200 && $status < 400;
            if (!array_key_exists('success', $data)) {
                $data['success'] = $isSuccess;
            }
            if (!array_key_exists('message', $data)) {
                $data['message'] = $isSuccess ? 'Operation completed successfully' : 'Unable to complete the operation';
            }
            if (!$isSuccess && !array_key_exists('errors', $data)) {
                $data['errors'] = [];
            }
        }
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
