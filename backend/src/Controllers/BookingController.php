<?php

namespace App\Controllers;

use App\Database\Connection;
use App\Services\SlotService;
use App\Services\MailService;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;

class BookingController
{
    private SlotService $slots;
    private MailService $mail;

    public function __construct()
    {
        $this->slots = new SlotService();
        $this->mail  = new MailService();
    }

    // ── GET /api/hosts/{slug}/slots?from=YYYY-MM-DD&to=YYYY-MM-DD ─────────
    public function getSlots(Request $request, Response $response, array $args): Response
    {
        $db   = Connection::get();
        $host = $this->findHost($db, $args['slug'] ?? '');

        if (! $host) {
            return $this->json($response, ['error' => 'Host not found.'], 404);
        }

        $params = $request->getQueryParams();
        $from   = $params['from'] ?? date('Y-m-d');
        $to     = $params['to']   ?? date('Y-m-d', strtotime('+30 days'));

        // Basic date validation
        if (! $this->validDate($from) || ! $this->validDate($to) || $from > $to) {
            return $this->json($response, ['error' => 'Invalid date range.'], 400);
        }

        // Limit to 60-day window to prevent abuse
        $diff = (strtotime($to) - strtotime($from)) / 86400;
        if ($diff > 60) {
            return $this->json($response, ['error' => 'Date range cannot exceed 60 days.'], 400);
        }

        $slots = $this->slots->getAvailableSlots((int)$host['id'], $from, $to);

        return $this->json($response, [
            'host'     => ['name' => $host['name'], 'slug' => $host['slug']],
            'timezone' => $host['timezone'],
            'slots'    => $slots,
        ]);
    }

    // ── POST /api/hosts/{slug}/bookings ────────────────────────────────────
    public function createBooking(Request $request, Response $response, array $args): Response
    {
        $db   = Connection::get();
        $host = $this->findHost($db, $args['slug'] ?? '');

        if (! $host) {
            return $this->json($response, ['error' => 'Host not found.'], 404);
        }

        $body = (array) $request->getParsedBody();

        // Validate input
        $errors = $this->validateBookingInput($body);
        if ($errors) {
            return $this->json($response, ['success' => false, 'errors' => $errors], 422);
        }

        $guestName  = trim($body['guest_name']);
        $guestEmail = trim($body['guest_email']);
        $guestNotes = trim($body['guest_notes'] ?? '');
        $slotStart  = $body['slot_start'];

        // Parse and compute end time
        $startDt = \DateTime::createFromFormat('Y-m-d H:i:s', $slotStart, new \DateTimeZone('UTC'));
        if (! $startDt) {
            return $this->json($response, ['error' => 'Invalid slot_start format. Use YYYY-MM-DD HH:MM:SS'], 400);
        }
        $endDt = clone $startDt;
        $endDt->modify('+30 minutes');
        $slotEnd = $endDt->format('Y-m-d H:i:s');

        // ── ATOMIC double-booking prevention ─────────────────────────────
        // The UNIQUE(host_id, slot_start) DB constraint is the ultimate guard,
        // but we check first to give a friendly error message.
        if (! $this->slots->isSlotAvailable((int)$host['id'], $slotStart)) {
            return $this->json($response, [
                'success' => false,
                'error'   => 'This slot was just booked by someone else. Please choose another time.',
            ], 409);
        }

        $cancelToken = bin2hex(random_bytes(24)); // 48-char random token

        try {
            $stmt = $db->prepare(
                "INSERT INTO bookings
                    (host_id, guest_name, guest_email, guest_notes,
                     slot_start, slot_end, duration_mins, cancel_token)
                 VALUES
                    (:host_id, :gn, :ge, :notes,
                     :start, :end, 30, :token)"
            );
            $stmt->execute([
                ':host_id' => $host['id'],
                ':gn'      => $guestName,
                ':ge'      => $guestEmail,
                ':notes'   => $guestNotes ?: null,
                ':start'   => $slotStart,
                ':end'     => $slotEnd,
                ':token'   => $cancelToken,
            ]);
        } catch (\PDOException $e) {
            // Constraint violation = race condition double-book
            if (str_contains($e->getMessage(), 'UNIQUE')) {
                return $this->json($response, [
                    'success' => false,
                    'error'   => 'This slot was just booked. Please choose another time.',
                ], 409);
            }
            throw $e;
        }

        $bookingId = (int) $db->lastInsertId();

        $booking = [
            'id'           => $bookingId,
            'guest_name'   => $guestName,
            'guest_email'  => $guestEmail,
            'guest_notes'  => $guestNotes,
            'slot_start'   => $slotStart,
            'slot_end'     => $slotEnd,
            'cancel_token' => $cancelToken,
        ];

        // Send confirmation emails (non-blocking)
        $this->mail->sendBookingConfirmation($booking, $host);

        return $this->json($response, [
            'success' => true,
            'booking' => [
                'id'         => $bookingId,
                'slot_start' => $slotStart,
                'slot_end'   => $slotEnd,
                'guest_name' => $guestName,
                'host_name'  => $host['name'],
                'cancel_url' => ($_ENV['APP_URL'] ?? 'http://localhost:8000')
                              . "/api/bookings/{$bookingId}/cancel?token={$cancelToken}",
            ],
        ], 201);
    }

    // ── POST /api/bookings/{id}/cancel?token=xxx ────────────────────────
    public function cancelBooking(Request $request, Response $response, array $args): Response
    {
        $db      = Connection::get();
        $id      = (int) ($args['id'] ?? 0);
        $token   = $request->getQueryParams()['token'] ?? '';

        $stmt = $db->prepare(
            "SELECT b.*, u.name as host_name, u.email as host_email
             FROM bookings b JOIN users u ON u.id = b.host_id
             WHERE b.id = :id AND b.cancel_token = :token"
        );
        $stmt->execute([':id' => $id, ':token' => $token]);
        $booking = $stmt->fetch();

        if (! $booking) {
            return $this->json($response, ['error' => 'Booking not found or invalid token.'], 404);
        }

        if ($booking['status'] !== 'confirmed') {
            return $this->json($response, ['error' => 'This booking is already cancelled.'], 400);
        }

        $db->prepare("UPDATE bookings SET status = 'cancelled' WHERE id = :id")
           ->execute([':id' => $id]);

        return $this->json($response, ['success' => true, 'message' => 'Booking cancelled.']);
    }

    // ── GET /api/admin/bookings (auth-protected) ───────────────────────────
    public function adminListBookings(Request $request, Response $response): Response
    {
        $auth   = $request->getAttribute('auth_user');
        $hostId = (int) $auth['sub'];
        $db     = Connection::get();

        $params = $request->getQueryParams();
        $status = $params['status'] ?? 'confirmed';

        $stmt = $db->prepare(
            "SELECT id, guest_name, guest_email, slot_start, slot_end, status, created_at
             FROM bookings
             WHERE host_id = :uid AND status = :status
             ORDER BY slot_start ASC"
        );
        $stmt->execute([':uid' => $hostId, ':status' => $status]);

        return $this->json($response, ['bookings' => $stmt->fetchAll()]);
    }

    // ── GET /api/admin/availability (auth-protected) ───────────────────────
    public function getAvailability(Request $request, Response $response): Response
    {
        $auth   = $request->getAttribute('auth_user');
        $hostId = (int) $auth['sub'];
        $db     = Connection::get();

        $stmt = $db->prepare(
            "SELECT id, day_of_week, start_time, end_time, is_active
             FROM availability_rules WHERE user_id = :uid ORDER BY day_of_week"
        );
        $stmt->execute([':uid' => $hostId]);
        $rules = $stmt->fetchAll();

        $blocked = $db->prepare(
            "SELECT id, blocked_date, reason FROM blocked_dates
             WHERE user_id = :uid AND blocked_date >= DATE('now') ORDER BY blocked_date"
        );
        $blocked->execute([':uid' => $hostId]);

        return $this->json($response, [
            'rules'   => $rules,
            'blocked' => $blocked->fetchAll(),
        ]);
    }

    // ── PUT /api/admin/availability (auth-protected) ──────────────────────
    public function saveAvailability(Request $request, Response $response): Response
    {
        $auth   = $request->getAttribute('auth_user');
        $hostId = (int) $auth['sub'];
        $db     = Connection::get();
        $body   = (array) $request->getParsedBody();
        $rules  = $body['rules'] ?? [];

        // Delete and re-insert for simplicity
        $db->prepare("DELETE FROM availability_rules WHERE user_id = :uid")
           ->execute([':uid' => $hostId]);

        $stmt = $db->prepare(
            "INSERT INTO availability_rules (user_id, day_of_week, start_time, end_time)
             VALUES (:uid, :dow, :start, :end)"
        );

        foreach ($rules as $rule) {
            $dow   = (int)($rule['day_of_week'] ?? 0);
            $start = $rule['start_time'] ?? '09:00';
            $end   = $rule['end_time']   ?? '17:00';

            if ($dow < 0 || $dow > 6) continue;
            if (! preg_match('/^\d{2}:\d{2}$/', $start)) continue;
            if (! preg_match('/^\d{2}:\d{2}$/', $end))   continue;
            if ($start >= $end) continue;

            $stmt->execute([':uid' => $hostId, ':dow' => $dow, ':start' => $start, ':end' => $end]);
        }

        return $this->json($response, ['success' => true, 'message' => 'Availability saved.']);
    }

    // ── Helpers ───────────────────────────────────────────────────────────

    private function findHost(\PDO $db, string $slug): array|false
    {
        $stmt = $db->prepare("SELECT * FROM users WHERE slug = :slug LIMIT 1");
        $stmt->execute([':slug' => $slug]);
        return $stmt->fetch();
    }

    private function validateBookingInput(array $body): array
    {
        $errors = [];

        if (strlen(trim($body['guest_name'] ?? '')) < 2) {
            $errors['guest_name'] = 'Name must be at least 2 characters.';
        }
        if (! filter_var(trim($body['guest_email'] ?? ''), FILTER_VALIDATE_EMAIL)) {
            $errors['guest_email'] = 'Valid email address required.';
        }
        if (empty($body['slot_start'])) {
            $errors['slot_start'] = 'Slot start time is required.';
        }

        return $errors;
    }

    private function validDate(string $date): bool
    {
        return (bool) \DateTime::createFromFormat('Y-m-d', $date);
    }

    private function json(Response $response, array $data, int $status = 200): Response
    {
        $response->getBody()->write(json_encode($data));
        return $response->withStatus($status)->withHeader('Content-Type', 'application/json');
    }
}
