# -*- coding: utf-8 -*-
"""Compact (page-fitting) diagram variants."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from diagrams import canvas, box, diamond, arrow, save, LIGHT, LIGHT2, GREEN, GREEN_E, AMBER, AMBER_E, RED, RED_E, NAVY, PURPLE, PURPLE_E, GREY_E, BLUE

def fig31():
    fig, ax = canvas(6.5, 66)
    ax.text(50, 63, "Overall system architecture", ha="center", fontsize=8.8, weight="bold", color=NAVY)
    box(ax, 16, 55, 27, 8, "Customer\nbrowser / smartphone", fs=7.8)
    box(ax, 50, 55, 27, 8, "Organization staff\nbrowser", fs=7.8)
    box(ax, 85, 55, 27, 8, "Platform administrator\nbrowser", fs=7.6)
    box(ax, 50, 44, 86, 9, "Next.js 16 application on Vercel (React 19, TypeScript) \u2014 proxy, server components, APIs, actions", fs=7.6, fc=PURPLE, ec=PURPLE_E)
    box(ax, 50, 34, 86, 9, "Application services & API (src/services, src/lib): auth \u00b7 booking \u00b7 availability \u00b7 tokens \u00b7 notifications", fs=7.4)
    box(ax, 27, 19, 44, 13, "Supabase\nPostgreSQL + RLS \u00b7 Auth \u00b7 RPCs \u00b7 audit", fs=7.6, fc=GREEN, ec=GREEN_E)
    box(ax, 75, 19, 42, 13, "External: Resend + React Email; Trigger.dev jobs; ZXing scanner", fs=7.4, fc=AMBER, ec=AMBER_E)
    box(ax, 50, 7, 90, 8, "Trust boundary: publishable key under RLS in browser; service-role key server-only", fs=7.4, fc="white", ec=GREY_E)
    for x in (16, 50, 85):
        arrow(ax, x, 50.8, 50, 49.2)
    arrow(ax, 50, 39.3, 50, 39.1)
    arrow(ax, 38, 29.3, 32, 26.2, "RPC / queries", fs=6.8)
    arrow(ax, 63, 29.3, 70, 26.2)
    arrow(ax, 40, 12.3, 46, 11.6)
    save(fig, "fig31_architecture.png")

def fig32():
    fig, ax = canvas(6.5, 74)
    def sbox(x, y, t, fc=LIGHT, ec=NAVY, bold=False):
        box(ax, x, y, 23, 9.5, t, fs=7.4, fc=fc, ec=ec, bold=bold)
    sbox(13, 66, "START", GREEN, GREEN_E, True)
    sbox(38, 66, "Register / log in\n(Supabase Auth)")
    sbox(63, 66, "Browse approved\norganizations")
    sbox(88, 66, "Select organization\n+ branch")
    sbox(88, 50, "Select service")
    sbox(63, 50, "Select date\n(within horizon)")
    sbox(38, 50, "Select available\ntime slot")
    sbox(13, 50, "Fill dynamic\nservice fields")
    sbox(13, 34, "Confirm booking\nPOST /api/bookings")
    sbox(38, 34, "Token allocated\n+ QR ticket")
    sbox(63, 34, "Confirmation e-mail\n+ reminders")
    sbox(88, 34, "END \u2014 attend\n& scan QR", GREEN, GREEN_E, True)
    for x1, x2 in [(25, 26), (50, 51), (75, 76)]:
        arrow(ax, x1, 66, x2, 66)
    arrow(ax, 88, 61, 88, 55)
    for x1, x2 in [(76, 75), (51, 50), (26, 25)]:
        arrow(ax, x1, 50, x2, 50)
    arrow(ax, 13, 45, 13, 39)
    for x1, x2 in [(25, 26), (50, 51), (75, 76)]:
        arrow(ax, x1, 34, x2, 34)
    box(ax, 50, 16, 94, 13, "Failure paths: unauthenticated \u2192 login redirect \u00b7 invalid data \u2192 422 with field paths\nslot full / capacity reached \u2192 choose another slot \u00b7 organization unapproved \u2192 booking refused", fs=7.4, fc=RED, ec=RED_E)
    box(ax, 50, 5, 94, 6.5, "Validation occurs in the form, the Zod API schema, and again inside create_booking.", fs=7.2, fc="white", ec=GREY_E)
    arrow(ax, 38, 45, 38, 23)
    save(fig, "fig32_customer_flow.png")

def fig33():
    fig, ax = canvas(6.5, 76)
    tops = [(13, "START \u2014 org\nonboarding"), (38, "Create organization\n(PENDING default)"), (63, "Trigger: OWNER +\nmain branch + hours"), (88, "Configure services,\nbranches, schedules")]
    for x, t in tops:
        box(ax, x, 68, 23, 10, t, fs=7.4)
    for x1, x2 in [(25, 26), (50, 51), (75, 76)]:
        arrow(ax, x1, 68, x2, 68)
    arrow(ax, 88, 62.8, 62, 54)
    diamond(ax, 50, 46, 40, 15, "Platform setting\nauto_approve?", fs=7.6)
    box(ax, 84, 46, 28, 10, "Yes \u2192 APPROVED\ndiscoverable, bookable", fs=7.4, fc=GREEN, ec=GREEN_E)
    arrow(ax, 70, 46, 70, 46)
    arrow(ax, 50, 38.5, 50, 34)
    box(ax, 50, 28, 44, 11, "No \u2192 platform review (platform console)", fs=7.8, fc=AMBER, ec=AMBER_E)
    box(ax, 26, 12, 36, 11, "APPROVED\npublic discovery + booking", fs=7.6, fc=GREEN, ec=GREEN_E)
    box(ax, 66, 12, 32, 11, "REJECTED\nretained for review trail", fs=7.6, fc=RED, ec=RED_E)
    arrow(ax, 42, 22.5, 30, 18)
    arrow(ax, 60, 22.5, 64, 18)
    ax.text(50, 3.5, "SUSPENDED (later platform action): data retained, discovery/booking closed \u2192 may return to APPROVED", ha="center", fontsize=7.2, style="italic", color=NAVY)
    save(fig, "fig33_org_approval.png")

def fig34():
    fig, ax = canvas(6.5, 62)
    box(ax, 50, 54, 56, 10, "PLATFORM ADMINISTRATOR \u2014 profiles.platform_role (cross-tenant)", fs=7.8, fc=PURPLE, ec=PURPLE_E, bold=True)
    roles = [(13, "OWNER", "one per org"), (38, "ADMIN", "settings, staff"), (63, "MANAGER", "services, schedules"), (87, "STAFF", "queue, scanner")]
    for x, t, s in roles:
        box(ax, x, 38, 23, 12, f"{t}\n{s}", fs=7.6)
    arrow(ax, 34, 48.8, 16, 44.6)
    for x1, x2 in [(25, 27), (50, 52), (75, 76)]:
        arrow(ax, x1, 38, x2, 38)
    box(ax, 30, 18, 42, 12, "CUSTOMER / USER\nseparate account category\n(not under organization staff)", fs=7.6, fc=GREEN, ec=GREEN_E)
    box(ax, 74, 18, 42, 12, "Scopes independent:\nplatform_role \u2260 membership role\nNeither implies the other", fs=7.4, fc="white", ec=GREY_E)
    ax.text(50, 6, "Enforced in PostgreSQL RLS + SECURITY DEFINER RPCs, not only in the UI.", ha="center", fontsize=7.4, style="italic", color=NAVY)
    save(fig, "fig34_roles.png")

def fig36():
    fig, ax = canvas(6.5, 68)
    steps = [
        (26, 58, "1  Slot discovery", "lazy generation; horizon\nin organization timezone"),
        (74, 58, "2  Validation", "session; APPROVED org;\nfields required & valid"),
        (74, 38, "3  Atomic reservation", "slot FOR UPDATE lock;\ncapacity & duplicate checks"),
        (26, 38, "4  Appointment + token", "BOOKED insert; per-service\ndaily number, e.g. TK-014"),
        (26, 18, "5  QR credential", "opaque tfq_ reference;\nSHA-256 hash stored only"),
        (74, 18, "6  Post-commit effects", "audit; e-mail best-effort;\nreminder rows + delayed jobs"),
    ]
    for x, y, t, s in steps:
        box(ax, x, y, 45, 15, f"{t}\n{s}", fs=7.4)
    arrow(ax, 49, 58, 51, 58)
    arrow(ax, 74, 50.3, 74, 46.2)
    arrow(ax, 51, 38, 49, 38)
    arrow(ax, 26, 30.3, 26, 26.2)
    arrow(ax, 49, 18, 51, 18)
    ax.text(50, 3.5, "Database transaction is the source of truth; e-mail/job failure never rolls back a booking.", ha="center", fontsize=7.2, style="italic", color=NAVY)
    save(fig, "fig36_booking.png")

def fig38():
    fig, ax = canvas(6.5, 76)
    def sbox(x, y, t, fc=LIGHT, ec=NAVY, bold=False):
        box(ax, x, y, 23, 10, t, fs=7.3, fc=fc, ec=ec, bold=bold)
    sbox(13, 68, "START \u2014 staff scanner", GREEN, GREEN_E, True)
    sbox(38, 68, "Scan QR or type\nmanual reference")
    sbox(63, 68, "Extract opaque\ntfq_ reference")
    sbox(88, 68, "SHA-256 hash \u2192 find\nactive credential")
    sbox(88, 52, "Verify organization\n(membership scope)")
    sbox(63, 52, "Verify branch +\nappointment status")
    sbox(38, 52, "Verify time window\n(early / grace)")
    sbox(13, 52, "Record\ncheck_in_event")
    sbox(13, 36, "STATUS \u2192\nCHECKED_IN", GREEN, GREEN_E, True)
    sbox(38, 36, "Return ticket\nsummary")
    box(ax, 71, 36, 52, 10, "Repeat scan \u2192 ALREADY_CHECKED_IN\n(DUPLICATE event, no state change)", fs=7.3, fc=AMBER, ec=AMBER_E)
    for x1, x2 in [(25, 26), (50, 51), (75, 76)]:
        arrow(ax, x1, 68, x2, 68)
    arrow(ax, 88, 62.8, 88, 57.5)
    for x1, x2 in [(76, 75), (51, 50), (26, 25)]:
        arrow(ax, x1, 52, x2, 52)
    arrow(ax, 13, 46.8, 13, 41.6)
    arrow(ax, 25, 36, 26, 36)
    box(ax, 50, 18, 94, 13, "Rejections (structured verify_qr codes): INVALID_QR \u00b7 WRONG_ORGANIZATION \u00b7 WRONG_BRANCH\nCANCELLED / RESCHEDULED / TERMINAL \u00b7 EXPIRED / NOT_OPEN (stale token expires lazily)", fs=7.3, fc=RED, ec=RED_E)
    ax.text(50, 6, "Expected failures return JSON codes; they do not raise exceptions.", ha="center", fontsize=7.2, style="italic", color=GREY_E)
    save(fig, "fig38_qr_verify.png")

def fig39():
    fig, ax = canvas(6.5, 104)
    lanes = [("Customer", 9), ("Next.js API", 28), ("PostgreSQL\nRPC / RLS", 48), ("Notification\nservice", 69), ("Resend /\nTrigger.dev", 90)]
    top, bot = 94, 12
    for name, x in lanes:
        box(ax, x, 101, 16, 10, name, fs=7.0, bold=True)
        from matplotlib.lines import Line2D
        ax.add_line(Line2D([x, x], [top, bot], color=GREY_E, lw=1.0, linestyle=(0, (4, 3)), zorder=2))
    msgs = [
        (88, 9, 28, "1 POST /api/bookings"),
        (81, 28, 48, "2 rpc create_booking (atomic)"),
        (74, 48, 28, "3 appointment + token + QR hash"),
        (67, 28, 69, "4 booking confirmed \u2192 send e-mail"),
        (60, 69, 90, "5 Resend deliver (React Email)"),
        (53, 69, 48, "6 notification_events row written"),
        (46, 28, 69, "7 reminder_events (idempotency keys)"),
        (39, 69, 90, "8 Trigger.dev delayed runs"),
        (32, 90, 69, "9 re-check row + status, then send"),
        (25, 69, 90, "10 reminder e-mail (once)"),
        (18, 69, 48, "11 result recorded; no duplicate"),
    ]
    for y, x1, x2, lab in msgs:
        arrow(ax, x1, y, x2, y)
        ax.text((x1+x2)/2, y+2.2, lab, ha="center", va="bottom", fontsize=6.6, color=NAVY, bbox=dict(fc="white", ec="none", pad=0.6))
    ax.text(50, 5, "Cancel/reschedule cancels pending reminders (best-effort Trigger.dev cancel).", ha="center", fontsize=7.2, style="italic", color=GREY_E)
    save(fig, "fig39_notifications.png")

def fig310():
    fig, ax = canvas(6.5, 64)
    ax.text(50, 61, "Deployment architecture \u2014 tokenassistant.vercel.app", ha="center", fontsize=8.4, weight="bold", color=NAVY)
    box(ax, 50, 53, 78, 9, "Users \u2014 browsers & smartphones (HTTPS): customer \u00b7 staff \u00b7 platform administrator", fs=7.4, fc=LIGHT2, ec=GREY_E)
    box(ax, 50, 42, 78, 10, "Vercel \u2014 Next.js 16 (single deployment): proxy \u00b7 server components \u00b7 APIs \u00b7 actions", fs=7.4, fc=PURPLE, ec=PURPLE_E)
    box(ax, 26, 24, 42, 15, "Supabase\nAuth + PostgreSQL + RLS\nRPCs, triggers, audit logs", fs=7.6, fc=GREEN, ec=GREEN_E)
    box(ax, 73, 29, 42, 10, "Resend + React Email \u2014 e-mail", fs=7.4, fc=AMBER, ec=AMBER_E)
    box(ax, 73, 19, 42, 10, "Trigger.dev \u2014 reminders + expiry cron", fs=7.4, fc=AMBER, ec=AMBER_E)
    box(ax, 50, 7, 90, 8, "Secrets server-only (service-role, Resend, Trigger); publishable keys in browser under RLS", fs=7.2, fc="white", ec=GREY_E)
    arrow(ax, 50, 48.3, 50, 47.6)
    arrow(ax, 36, 37, 30, 32.2)
    arrow(ax, 62, 38, 68, 34.6)
    arrow(ax, 58, 37, 64, 24.6)
    arrow(ax, 52, 19, 48, 24)
    arrow(ax, 38, 16.3, 44, 11.6)
    save(fig, "fig310_deployment.png")

def fig37():
    fig, ax = canvas(6.5, 100)
    bw, bh = 27, 12
    box(ax, 17, 80, bw, bh, "BOOKED\n(booking created)", fs=8.4, fc=GREEN, ec=GREEN_E, bold=True)
    box(ax, 50, 80, bw, bh, "CHECKED_IN\n(first valid scan)", fs=8.4)
    box(ax, 83, 80, bw, bh, "IN_PROGRESS\n(staff starts visit)", fs=8.4)
    box(ax, 17, 46, bw, bh, "EXPIRED\n(past end + grace)", fs=8.4, fc=AMBER, ec=AMBER_E)
    box(ax, 50, 46, bw, bh, "CANCELLED\n(terminal)", fs=8.4, fc=RED, ec=RED_E)
    box(ax, 83, 46, bw, bh, "COMPLETED\n(terminal)", fs=8.4, fc=LIGHT2, ec=GREY_E)
    box(ax, 30, 14, bw, bh, "RESCHEDULED\n(original closed)", fs=8.0, fc=PURPLE, ec=PURPLE_E)
    box(ax, 72, 14, bw, bh, "NO_SHOW\n(terminal)", fs=8.4, fc=LIGHT2, ec=GREY_E)
    arrow(ax, 31, 80, 36, 80, "verify_qr", fs=7.0)
    arrow(ax, 64, 80, 69, 80, "staff", fs=7.0)
    arrow(ax, 83, 73.8, 83, 52.6, "complete", fs=7.0)
    arrow(ax, 72, 74, 60, 53, "cancel", fs=7.0, rad=0.15)
    arrow(ax, 50, 73.8, 50, 52.6, "cancel", fs=7.0)
    arrow(ax, 58, 74, 68, 21, "no-show", fs=7.0, rad=-0.12, lx=68, ly=32)
    arrow(ax, 17, 73.8, 17, 52.6, "expire", fs=7.0)
    arrow(ax, 24, 74, 42, 53, "cancel", fs=7.0, rad=0.1)
    arrow(ax, 8, 78, 20, 21, "reschedule", fs=6.8, style=(0, (4, 2)), color=PURPLE_E, rad=0.08, lx=5, ly=28)
    arrow(ax, 31, 40, 60, 21, "no-show", fs=7.0, rad=0.08)
    ax.text(50, 94, "Token mirrors appointment status (update_appointment_status)", ha="center", fontsize=8.2, weight="bold", color=NAVY)
    ax.text(50, 3, "Duplicate scan: DUPLICATE event, no state change. Terminal states revoke active QR.", ha="center", fontsize=7.0, style="italic", color=GREY_E)
    save(fig, "fig37_lifecycle.png")

if __name__ == "__main__":
    fig31(); fig32(); fig33(); fig34(); fig36(); fig37(); fig38(); fig39(); fig310()
    print("compact done")
