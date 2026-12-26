# -*- coding: utf-8 -*-
"""v7: fig38/fig39 label fits."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from diagrams import canvas, box, arrow, save, LIGHT, GREEN, GREEN_E, AMBER, AMBER_E, RED, RED_E, NAVY, GREY_E

def fig38():
    fig, ax = canvas(6.5, 74)
    def sbox(x, y, t, fc=LIGHT, ec=NAVY, fs=7.8):
        box(ax, x, y, 23.5, 10.5, t, fs=fs, fc=fc, ec=ec, bold=True)
    sbox(13, 66, "START: scanner", GREEN, GREEN_E)
    sbox(38, 66, "Scan QR / manual")
    sbox(63, 66, "Extract tfq_ ref.")
    sbox(88, 66, "Hash \u2192 credential")
    sbox(88, 50, "Verify org.")
    sbox(63, 50, "Branch + status")
    sbox(38, 50, "Verify time window")
    sbox(13, 50, "Record check-in")
    sbox(13, 34, "CHECKED_IN", GREEN, GREEN_E)
    sbox(38, 34, "Ticket summary")
    box(ax, 74, 34, 44, 10.5, "Repeat scan \u2192 ALREADY_CHECKED_IN\n(DUPLICATE event only)", fs=7.8, fc=AMBER, ec=AMBER_E, bold=True)
    for x1, x2 in [(25.5, 26), (50.5, 51), (75.5, 76)]:
        arrow(ax, x1, 66, x2, 66)
    arrow(ax, 88, 60.5, 88, 56)
    for x1, x2 in [(75.5, 75), (50.5, 50), (25.5, 25)]:
        arrow(ax, x1, 50, x2, 50)
    arrow(ax, 13, 44.5, 13, 39.8)
    arrow(ax, 25.5, 34, 26, 34)
    box(ax, 50, 17, 95, 14, "Rejections: INVALID_QR \u00b7 WRONG_ORGANIZATION \u00b7 WRONG_BRANCH\nCANCELLED \u00b7 RESCHEDULED \u00b7 TERMINAL \u00b7 EXPIRED \u00b7 NOT_OPEN", fs=8.0, fc=RED, ec=RED_E, bold=True)
    ax.text(50, 5.5, "verify_qr returns structured codes; expected failures do not raise.", ha="center", fontsize=8.0, style="italic", color=GREY_E)
    save(fig, "fig38_qr_verify.png")

def fig39():
    fig, ax = canvas(6.5, 66)
    def sbox(x, y, t, fs=7.8):
        box(ax, x, y, 23.5, 12.5, t, fs=fs, bold=True)
    sbox(13, 56, "1 Commits\n(PostgreSQL)")
    sbox(38, 56, "2 API sends\nconfirmation")
    sbox(63, 56, "3 Resend delivers\n(React Email)")
    sbox(88, 56, "4 Record SENT /\nFAILED / SKIPPED")
    sbox(88, 38, "5 Reminder rows\ncreated")
    sbox(63, 38, "6 Trigger.dev runs\ndelayed per offset")
    sbox(38, 38, "7 Re-check row\n+ appt. status")
    sbox(13, 38, "8 Send reminder\nexactly once")
    sbox(38, 20, "9 Record result;\nno duplicate send", fs=7.6)
    box(ax, 76, 20, 42, 12.5, "Cancel/reschedule\n\u2192 reminders cancelled", fs=7.6, fc=AMBER, ec=AMBER_E, bold=True)
    for x1, x2 in [(25.5, 26), (50.5, 51), (75.5, 76)]:
        arrow(ax, x1, 56, x2, 56)
    arrow(ax, 88, 49.5, 88, 45.2)
    for x1, x2 in [(75.5, 75), (50.5, 50), (25.5, 25)]:
        arrow(ax, x1, 38, x2, 38)
    arrow(ax, 13, 31.5, 26, 26.8)
    arrow(ax, 50.5, 20, 51, 20)
    ax.text(50, 7, "Every delivery attempt is logged in notification_events / reminder_events.", ha="center", fontsize=8.0, style="italic", color=NAVY)
    save(fig, "fig39_notifications.png")

if __name__ == "__main__":
    fig38(); fig39()
    print("v7 done")
