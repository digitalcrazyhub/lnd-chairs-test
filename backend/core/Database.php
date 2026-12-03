<?php

namespace App\Core;

class Database
{
    private static ?\PDO $pdo = null;
    public static function connection(): \PDO
    {
        if (self::$pdo) return self::$pdo;
        $host = getenv('DB_HOST') ?: '127.0.0.1';
        $port = getenv('DB_PORT') ?: '3306';
        $name = getenv('DB_DATABASE') ?: getenv('DB_NAME') ?: 'lnd_chairs';
        $user = getenv('DB_USERNAME') ?: getenv('DB_USER') ?: 'root';
        $pass = getenv('DB_PASSWORD') ?: '';
        self::$pdo = new \PDO(
            "mysql:host={$host};port={$port};dbname={$name};charset=utf8mb4",
            $user,
            $pass,
            [\PDO::ATTR_ERRMODE => \PDO::ERRMODE_EXCEPTION, \PDO::ATTR_DEFAULT_FETCH_MODE => \PDO::FETCH_ASSOC]
        );
        return self::$pdo;
    }
}
