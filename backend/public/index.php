<?php

declare(strict_types=1);

use App\Controllers\AuthController;
use App\Controllers\BookingController;
use App\Middleware\AuthMiddleware;
use App\Middleware\CorsMiddleware;
use Slim\Factory\AppFactory;
use Slim\Routing\RouteCollectorProxy;

require __DIR__ . '/../vendor/autoload.php';

// ── Load .env ─────────────────────────────────────────────────────────────
$dotenv = Dotenv\Dotenv::createImmutable(__DIR__ . '/..');
$dotenv->safeLoad();

// ── App ───────────────────────────────────────────────────────────────────
$app = AppFactory::create();
$app->addBodyParsingMiddleware();
$app->addErrorMiddleware((bool)($_ENV['APP_DEBUG'] ?? false), true, true);
$app->add(CorsMiddleware::class);

// Handle OPTIONS preflight for all routes
$app->options('/{routes:.+}', function ($request, $response) {
    return $response;
});

// ── Public routes ─────────────────────────────────────────────────────────
$app->post('/api/auth/register', [AuthController::class, 'register']);
$app->post('/api/auth/login',    [AuthController::class, 'login']);

// Host booking page (public)
$app->get('/api/hosts/{slug}/slots',        [BookingController::class, 'getSlots']);
$app->post('/api/hosts/{slug}/bookings',    [BookingController::class, 'createBooking']);

// Cancellation via token (no auth, token is the secret)
$app->post('/api/bookings/{id}/cancel',    [BookingController::class, 'cancelBooking']);

// ── Admin routes (JWT-protected) ──────────────────────────────────────────
$app->group('/api/admin', function (RouteCollectorProxy $group) {
    $group->get('/bookings',            [BookingController::class, 'adminListBookings']);
    $group->get('/availability',        [BookingController::class, 'getAvailability']);
    $group->put('/availability',        [BookingController::class, 'saveAvailability']);
})->add(AuthMiddleware::class);

// ── Health-check ─────────────────────────────────────────────────────────
$app->get('/api/health', function ($request, $response) {
    $response->getBody()->write(json_encode(['status' => 'ok', 'time' => date('c')]));
    return $response->withHeader('Content-Type', 'application/json');
});

$app->run();
