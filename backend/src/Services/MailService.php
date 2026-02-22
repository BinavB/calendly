<?php

namespace App\Services;

use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\Exception;

class MailService
{
    /**
     * Send confirmation emails to both guest and host.
     */
    public function sendBookingConfirmation(array $booking, array $host): void
    {
        // Guest email
        $this->send(
            to: $booking['guest_email'],
            toName: $booking['guest_name'],
            subject: "Your booking is confirmed ✅",
            html: $this->guestConfirmationHtml($booking, $host)
        );

        // Host notification
        $this->send(
            to: $host['email'],
            toName: $host['name'],
            subject: "New booking: {$booking['guest_name']}",
            html: $this->hostNotificationHtml($booking, $host)
        );
    }

    public function sendCancellationNotice(array $booking, array $host): void
    {
        $this->send(
            to: $booking['guest_email'],
            toName: $booking['guest_name'],
            subject: "Your booking has been cancelled",
            html: $this->cancellationHtml($booking, $host)
        );
    }

    // ── Private ───────────────────────────────────────────────────────────

    private function send(
        string $to,
        string $toName,
        string $subject,
        string $html
    ): void {
        // If mail is not configured, just log and return
        if (empty($_ENV['MAIL_USER'])) {
            error_log("Mail not configured. Would send to {$to}: {$subject}");
            return;
        }

        try {
            $mail = new PHPMailer(true);
            $mail->isSMTP();
            $mail->Host       = $_ENV['MAIL_HOST'];
            $mail->SMTPAuth   = true;
            $mail->Username   = $_ENV['MAIL_USER'];
            $mail->Password   = $_ENV['MAIL_PASS'];
            $mail->Port       = (int)($_ENV['MAIL_PORT'] ?? 2525);
            $mail->setFrom($_ENV['MAIL_FROM'], $_ENV['MAIL_FROM_NAME'] ?? 'Scheduler');
            $mail->addAddress($to, $toName);
            $mail->isHTML(true);
            $mail->Subject = $subject;
            $mail->Body    = $html;
            $mail->send();
        } catch (Exception $e) {
            // Log but don't crash the booking flow
            error_log("Mail failed: {$e->getMessage()}");
        }
    }

    private function guestConfirmationHtml(array $b, array $host): string
    {
        $slot  = date('l, F j Y \a\t g:i A', strtotime($b['slot_start']));
        $name  = htmlspecialchars($host['name']);
        $guest = htmlspecialchars($b['guest_name']);
        $cancelUrl = ($_ENV['APP_URL'] ?? 'http://localhost:8000')
                   . "/api/bookings/{$b['id']}/cancel?token={$b['cancel_token']}";

        return <<<HTML
        <div style="font-family:Inter,sans-serif;max-width:540px;margin:0 auto;color:#111">
          <div style="background:#006BFF;padding:24px 32px;border-radius:8px 8px 0 0">
            <h1 style="color:#fff;margin:0;font-size:22px">Booking Confirmed ✅</h1>
          </div>
          <div style="background:#fff;padding:32px;border:1px solid #e5e7eb;border-radius:0 0 8px 8px">
            <p>Hi <strong>{$guest}</strong>,</p>
            <p>Your meeting with <strong>{$name}</strong> is confirmed.</p>
            <div style="background:#f9fafb;border-left:4px solid #006BFF;padding:16px;border-radius:4px;margin:20px 0">
              <strong>📅 {$slot}</strong>
            </div>
            <p style="font-size:13px;color:#6b7280">
              Need to cancel?
              <a href="{$cancelUrl}" style="color:#ef4444">Cancel this booking</a>
            </p>
          </div>
        </div>
        HTML;
    }

    private function hostNotificationHtml(array $b, array $host): string
    {
        $slot  = date('l, F j Y \a\t g:i A', strtotime($b['slot_start']));
        $guest = htmlspecialchars($b['guest_name']);
        $email = htmlspecialchars($b['guest_email']);
        $notes = htmlspecialchars($b['guest_notes'] ?? '—');

        return <<<HTML
        <div style="font-family:Inter,sans-serif;max-width:540px;margin:0 auto;color:#111">
          <div style="background:#111827;padding:24px 32px;border-radius:8px 8px 0 0">
            <h1 style="color:#fff;margin:0;font-size:22px">New Booking 🎉</h1>
          </div>
          <div style="background:#fff;padding:32px;border:1px solid #e5e7eb;border-radius:0 0 8px 8px">
            <p><strong>Guest:</strong> {$guest}</p>
            <p><strong>Email:</strong> {$email}</p>
            <p><strong>When:</strong> {$slot}</p>
            <p><strong>Notes:</strong> {$notes}</p>
          </div>
        </div>
        HTML;
    }

    private function cancellationHtml(array $b, array $host): string
    {
        $slot = date('l, F j Y \a\t g:i A', strtotime($b['slot_start']));
        return <<<HTML
        <div style="font-family:Inter,sans-serif;max-width:540px;margin:0 auto;color:#111">
          <p>Your booking on <strong>{$slot}</strong> has been cancelled.</p>
          <p>The time slot is now available again for others to book.</p>
        </div>
        HTML;
    }
}
