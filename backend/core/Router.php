<?php

namespace App\Core;

class Router
{
    private array $routes = [];
    public function add(string $method, string $pattern, callable $handler): void
    {
        $regex = preg_replace('/\{([A-Za-z_][A-Za-z0-9_]*)\}/', '(?P<$1>[^/]+)', $pattern);
        $this->routes[] = [strtoupper($method), '#^' . $regex . '$#', $handler];
    }
    public function dispatch(Request $request): array
    {
        foreach ($this->routes as [$method, $pattern, $handler]) {
            if ($method !== $request->method) continue;
            if (preg_match($pattern, $request->path, $matches)) {
                $params = array_filter($matches, 'is_string', ARRAY_FILTER_USE_KEY);
                $result = $handler($request, $params);
                return is_array($result) ? $result : Response::json($result);
            }
        }
        return Response::json(['ok' => false, 'error' => 'not_found', 'message' => 'Endpoint not found.'], 404);
    }
}
