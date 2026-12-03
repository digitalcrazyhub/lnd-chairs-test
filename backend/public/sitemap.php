<?php
declare(strict_types=1);

header('Content-Type: application/xml; charset=utf-8');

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

$canonical = rtrim(getenv('CANONICAL_URL') ?: 'https://lndchairs.com', '/');
$urls = [];
$add = static function (string $path, ?string $lastmod = null, string $changefreq = 'weekly', string $priority = '0.5') use (&$urls, $canonical) {
    $location = $canonical . '/' . ltrim($path, '/');
    $location = rtrim($location, '/') ?: $canonical . '/';
    $urls[$location] = [
        'location' => $location,
        'lastmod' => $lastmod,
        'changefreq' => $changefreq,
        'priority' => $priority,
    ];
};

$add('', null, 'daily', '1.0');
foreach ([
    'chairs', 'wholesale', 'about', 'contact', 'faq', 'shipping-policy',
    'return-policy', 'privacy-policy', 'terms',
] as $path) {
    $add($path, null, 'monthly', '0.6');
}

try {
    require_once $root . '/core/Database.php';
    $pdo = \App\Core\Database::connection();
    $categories = $pdo->query("SELECT slug FROM categories WHERE is_active=1");
    foreach ($categories as $category) {
        $add('chairs/' . rawurlencode((string)$category['slug']), null, 'weekly', '0.7');
    }
    $products = $pdo->query("SELECT slug,updated_at FROM products WHERE status='published'");
    foreach ($products as $product) {
        $add('product/' . rawurlencode((string)$product['slug']), $product['updated_at'] ?: null, 'weekly', '0.8');
    }
} catch (Throwable $e) {
    // Static public routes remain available if database configuration is unavailable.
}

echo '<?xml version="1.0" encoding="UTF-8"?>', "\n";
echo '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', "\n";
foreach ($urls as $url) {
    echo '  <url>', "\n";
    echo '    <loc>', htmlspecialchars($url['location'], ENT_XML1 | ENT_QUOTES, 'UTF-8'), '</loc>', "\n";
    if (!empty($url['lastmod'])) {
        $date = date('Y-m-d', strtotime((string)$url['lastmod']));
        if ($date) echo '    <lastmod>', $date, '</lastmod>', "\n";
    }
    echo '    <changefreq>', $url['changefreq'], '</changefreq>', "\n";
    echo '    <priority>', $url['priority'], '</priority>', "\n";
    echo '  </url>', "\n";
}
echo '</urlset>', "\n";
