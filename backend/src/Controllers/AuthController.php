<?php

namespace App\Controllers;

use App\Database\Connection;
use Firebase\JWT\JWT;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;

class AuthController
{
    // ── POST /api/auth/register ───────────────────────────────────────────
    public function register(Request $request, Response $response): Response
    {
        $body = (array) $request->getParsedBody();

        $name     = trim($body['name']     ?? '');
        $email    = trim($body['email']    ?? '');
        $password = trim($body['password'] ?? '');

        // Validate
        $errors = [];
        if (strlen($name) < 2)           $errors['name']     = 'Name must be at least 2 characters.';
        if (! filter_var($email, FILTER_VALIDATE_EMAIL)) $errors['email'] = 'Valid email required.';
        if (strlen($password) < 8)       $errors['password'] = 'Password must be at least 8 characters.';

        if ($errors) {
            return $this->json($response, ['success' => false, 'errors' => $errors], 422);
        }

        $db = Connection::get();

        // Check duplicate
        $stmt = $db->prepare("SELECT id FROM users WHERE email = :email");
        $stmt->execute([':email' => $email]);
        if ($stmt->fetch()) {
            return $this->json($response, ['success' => false, 'error' => 'Email already registered.'], 409);
        }

        // Generate unique slug from name
        $slug = $this->makeSlug($db, $name);

        $stmt = $db->prepare(
            "INSERT INTO users (name, email, password, slug) VALUES (:n, :e, :p, :s)"
        );
        $stmt->execute([
            ':n' => $name,
            ':e' => $email,
            ':p' => password_hash($password, PASSWORD_BCRYPT),
            ':s' => $slug,
        ]);

        $userId = (int) $db->lastInsertId();

        // Default Mon–Fri 09:00–17:00 availability
        $this->seedDefaultAvailability($db, $userId);

        return $this->json($response, [
            'success' => true,
            'token'   => $this->makeToken($userId, $email, $name, 'user'),
            'user'    => ['id' => $userId, 'name' => $name, 'email' => $email, 'slug' => $slug],
        ], 201);
    }

    // ── POST /api/auth/login ──────────────────────────────────────────────
    public function login(Request $request, Response $response): Response
    {
        $body     = (array) $request->getParsedBody();
        $email    = trim($body['email']    ?? '');
        $password = trim($body['password'] ?? '');

        $db   = Connection::get();
        $stmt = $db->prepare("SELECT * FROM users WHERE email = :e LIMIT 1");
        $stmt->execute([':e' => $email]);
        $user = $stmt->fetch();

        if (! $user || ! password_verify($password, $user['password'])) {
            return $this->json($response, ['success' => false, 'error' => 'Invalid credentials.'], 401);
        }

        return $this->json($response, [
            'success' => true,
            'token'   => $this->makeToken($user['id'], $user['email'], $user['name'], 'user'),
            'user'    => [
                'id'    => $user['id'],
                'name'  => $user['name'],
                'email' => $user['email'],
                'slug'  => $user['slug'],
            ],
        ]);
    }

    // ── Helpers ───────────────────────────────────────────────────────────

    private function makeToken(int $id, string $email, string $name, string $role): string
    {
        return JWT::encode([
            'sub'   => $id,
            'email' => $email,
            'name'  => $name,
            'role'  => $role,
            'iat'   => time(),
            'exp'   => time() + (int)($_ENV['JWT_TTL'] ?? 86400),
        ], $_ENV['JWT_SECRET'], 'HS256');
    }

    private function makeSlug(\PDO $db, string $name): string
    {
        $base = strtolower(preg_replace('/[^a-z0-9]+/i', '-', trim($name)));
        $slug = $base;
        $i    = 1;
        while (true) {
            $s = $db->prepare("SELECT id FROM users WHERE slug = :s");
            $s->execute([':s' => $slug]);
            if (! $s->fetch()) break;
            $slug = $base . '-' . $i++;
        }
        return $slug;
    }

    private function seedDefaultAvailability(\PDO $db, int $userId): void
    {
        $stmt = $db->prepare(
            "INSERT INTO availability_rules (user_id, day_of_week, start_time, end_time)
             VALUES (:uid, :dow, '09:00', '17:00')"
        );
        foreach ([1,2,3,4,5] as $dow) { // Mon-Fri
            $stmt->execute([':uid' => $userId, ':dow' => $dow]);
        }
    }

    private function json(Response $response, array $data, int $status = 200): Response
    {
        $response->getBody()->write(json_encode($data));
        return $response->withStatus($status)->withHeader('Content-Type', 'application/json');
    }
}
