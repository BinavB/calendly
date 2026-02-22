<?php

namespace App\Services;

use App\Database\Connection;
use DateInterval;
use DateTime;
use DateTimeZone;

/**
 * SlotService
 *
 * Given a host and a date range, computes all available 30-minute
 * time slots by:
 *   1. Loading the host's weekly availability rules
 *   2. Subtracting blocked dates
 *   3. Subtracting already-confirmed bookings
 *
 * All times are stored/returned in UTC. The frontend converts to
 * the visitor's local timezone using the Intl API.
 */
class SlotService
{
    private const SLOT_DURATION_MINS = 30;

    private \PDO $db;

    public function __construct()
    {
        $this->db = Connection::get();
    }

    // ── Public API ────────────────────────────────────────────────────────

    /**
     * Return all open slots for the given host in [from, to] inclusive.
     *
     * @return array<array{start: string, end: string, available: bool}>
     */
    public function getAvailableSlots(int $hostId, string $from, string $to): array
    {
        $rules       = $this->loadRules($hostId);
        $blocked     = $this->loadBlockedDates($hostId, $from, $to);
        $booked      = $this->loadBookedSlots($hostId, $from, $to);

        $slots = [];
        $cursor = new DateTime($from . ' 00:00:00', new DateTimeZone('UTC'));
        $end    = new DateTime($to   . ' 23:59:59', new DateTimeZone('UTC'));

        while ($cursor <= $end) {
            $dateStr    = $cursor->format('Y-m-d');
            $dayOfWeek  = (int) $cursor->format('w'); // 0=Sun

            // Skip dates with no availability rule
            if (! isset($rules[$dayOfWeek])) {
                $cursor->modify('+1 day');
                continue;
            }

            // Skip blocked dates
            if (in_array($dateStr, $blocked, true)) {
                $cursor->modify('+1 day');
                continue;
            }

            // Skip past dates
            $today = new DateTime('today', new DateTimeZone('UTC'));
            $cursorDay = new DateTime($dateStr, new DateTimeZone('UTC'));
            if ($cursorDay < $today) {
                $cursor->modify('+1 day');
                continue;
            }

            foreach ($rules[$dayOfWeek] as $rule) {
                $daySlots = $this->generateDaySlots(
                    $dateStr,
                    $rule['start_time'],
                    $rule['end_time'],
                    $booked
                );
                $slots = array_merge($slots, $daySlots);
            }

            $cursor->modify('+1 day');
        }

        return $slots;
    }

    /**
     * Check if a specific slot is still available (used before confirming a booking).
     */
    public function isSlotAvailable(int $hostId, string $slotStart): bool
    {
        $stmt = $this->db->prepare(
            "SELECT COUNT(*) FROM bookings
             WHERE host_id = :host_id
               AND slot_start = :slot_start
               AND status = 'confirmed'"
        );
        $stmt->execute([':host_id' => $hostId, ':slot_start' => $slotStart]);
        return (int) $stmt->fetchColumn() === 0;
    }

    // ── Private helpers ───────────────────────────────────────────────────

    /**
     * Returns [ dayOfWeek => [ [start_time, end_time], ... ] ]
     */
    private function loadRules(int $hostId): array
    {
        $stmt = $this->db->prepare(
            "SELECT day_of_week, start_time, end_time
             FROM availability_rules
             WHERE user_id = :uid AND is_active = 1"
        );
        $stmt->execute([':uid' => $hostId]);

        $map = [];
        foreach ($stmt->fetchAll() as $row) {
            $map[(int)$row['day_of_week']][] = $row;
        }
        return $map;
    }

    /** Returns array of blocked date strings "YYYY-MM-DD". */
    private function loadBlockedDates(int $hostId, string $from, string $to): array
    {
        $stmt = $this->db->prepare(
            "SELECT blocked_date FROM blocked_dates
             WHERE user_id = :uid
               AND blocked_date BETWEEN :from AND :to"
        );
        $stmt->execute([':uid' => $hostId, ':from' => $from, ':to' => $to]);
        return array_column($stmt->fetchAll(), 'blocked_date');
    }

    /** Returns set of booked slot_start strings. */
    private function loadBookedSlots(int $hostId, string $from, string $to): array
    {
        $stmt = $this->db->prepare(
            "SELECT slot_start FROM bookings
             WHERE host_id = :uid
               AND status = 'confirmed'
               AND DATE(slot_start) BETWEEN :from AND :to"
        );
        $stmt->execute([':uid' => $hostId, ':from' => $from, ':to' => $to]);
        return array_column($stmt->fetchAll(), 'slot_start');
    }

    /**
     * Chop one day's availability rule into N×30-min slots,
     * marking each as available or booked.
     */
    private function generateDaySlots(
        string $date,
        string $startTime,
        string $endTime,
        array  $booked
    ): array {
        $slotStart = new DateTime("{$date} {$startTime}", new DateTimeZone('UTC'));
        $slotEnd   = new DateTime("{$date} {$endTime}",   new DateTimeZone('UTC'));
        $duration  = new DateInterval('PT' . self::SLOT_DURATION_MINS . 'M');

        $slots = [];

        while ($slotStart < $slotEnd) {
            $next       = clone $slotStart;
            $next->add($duration);

            if ($next > $slotEnd) break;

            $startStr = $slotStart->format('Y-m-d H:i:s');
            $endStr   = $next->format('Y-m-d H:i:s');

            $slots[] = [
                'start'     => $startStr,
                'end'       => $endStr,
                'available' => ! in_array($startStr, $booked, true),
            ];

            $slotStart->add($duration);
        }

        return $slots;
    }
}
