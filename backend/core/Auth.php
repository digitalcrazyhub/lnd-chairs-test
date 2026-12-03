<?php

namespace App\Core;

class Auth
{
    public static function customer(): ?array
    {
        return $_SESSION['customer'] ?? null;
    }
    public static function requireCustomer(): array
    {
        $customer = self::customer();
        if (!$customer) throw new \RuntimeException('Authentication required.');
        return $customer;
    }
    public static function admin(): ?array
    {
        return $_SESSION['admin'] ?? null;
    }
    public static function loginCustomer(array $customer): void
    {
        session_regenerate_id(true);
        $_SESSION['customer'] = $customer;
    }
    public static function logout(): void
    {
        unset($_SESSION['customer'], $_SESSION['admin']);
        session_regenerate_id(true);
    }
}
