# -*- coding: utf-8 -*-
"""v5 diagram repairs: fitted labels/fonts, same canvas sizes as v4."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from diagrams import canvas, box, diamond, arrow, save, LIGHT, LIGHT2, GREEN, GREEN_E, AMBER, AMBER_E, RED, RED_E, NAVY, PURPLE, PURPLE_E, GREY_E, BLUE

def fig31():
    fig, ax = canvas(6.5, 64)
    ax.text(50, 61, "Overall system architecture", ha="center", fontsize=9.0, weight="bold", color=NAVY)
    box(ax, 15, 53, 29, 8, "Customer\nbrowser / phone", fs=8.2)
    box(ax, 50, 53, 29, 8, "Organization staff\nbrowser", fs=8.2)
    box(ax, 85, 53, 29, 8, "Platform admin\nbrowser", fs=8.2)
    box(ax, 50, 42, 88, 9, "Next.js 16 on Vercel (React 19, TypeScript)\nproxy \u00b7 server components \u00b7 APIs \u00b7 actions", fs=8.4, fc=PURPLE, ec=PURPLE_E)
    box(ax, 50, 32, 88, 9, "Services & API (src/services, src/lib)\nauth \u00b7 booking \u00b7 availability \u00b7 tokens \u00b7 notifications", fs=8.2)
    box(ax, 27, 18, 44, 13, "Supabase\nPostgreSQL + RLS\nAuth \u00b7 RPCs \u00b7 audit", fs=8.4, fc=GREEN, ec=GREEN_E)
    box(ax, 75, 18, 42, 13, "Resend + React Email\nTrigger.dev jobs\nZXing QR scanner", fs=8.2, fc=AMBER, ec=AMBER_E)
    box(ax, 50, 6, 92, 7.5, "Browser: publishable key under RLS \u00b7 Server only: service-role key", fs=8.0, fc="white", ec=GREY_E)
    for x in (15, 50, 85):
        arrow(ax, x, 48.8, 50, 47.2)
    arrow(ax, 50, 37.3, 50, 37.1)
    arrow(ax, 38, 27.3, 32, 25.2, "RPC / queries", fs=7.2)
    arrow(ax, 63, 27.3, 70, 25.2)
    save(fig, "fig31_architecture.png")

def fig32():
    fig, ax = canvas(6.5, 72)
    def sbox(x, y, t, fc=LIGHT, ec=NAVY, bold=False, fs=8.8):
        box(ax, x, y, 23.5, 10, t, fs=fs, fc=fc, ec=ec, bold=True)
    sbox(13, 65, "START", GREEN, GREEN_E, True)
    sbox(38, 65, "Register / log in")
    sbox(63, 65, "Browse orgs.")
    sbox(88, 65, "Select org + branch")
    sbox(88, 49, "Select service")
    sbox(63, 49, "Select date")
    sbox(38, 49, "Select time slot")
    sbox(13, 49, "Complete fields")
    sbox(13, 33, "Confirm booking")
    sbox(38, 33, "Token + QR ticket")
    sbox(63, 33, "E-mail + reminders")
    sbox(88, 33, "END \u2014 scan QR", GREEN, GREEN_E, True, fs=8.4)
    for x1, x2 in [(25.5, 26), (50.5, 51), (75.5, 76)]:
        arrow(ax, x1, 65, x2, 65)
    arrow(ax, 88, 59.8, 88, 54.6)
    for x1, x2 in [(75.5, 75), (50.5, 50), (25.5, 25)]:
        arrow(ax, x1, 49, x2, 49)
    arrow(ax, 13, 43.8, 13, 38.6)
    for x1, x2 in [(25.5, 26), (50.5, 51), (75.5, 76)]:
        arrow(ax, x1, 33, x2, 33)
    box(ax, 50, 17, 95, 14, "Failure paths: not logged in \u2192 login redirect \u00b7 invalid data \u2192 422 with field paths\nslot full \u2192 choose another \u00b7 unapproved org. \u2192 booking refused", fs=8.0, fc=RED, ec=RED_E)
    box(ax, 50, 6, 95, 7, "Validated in form, Zod API schema, and inside create_booking.", fs=8.0, fc="white", ec=GREY_E)
    arrow(ax, 38, 43.8, 38, 24.6)
    save(fig, "fig32_customer_flow.png")

def fig33():
    fig, ax = canvas(6.5, 74)
    for x, t in [(13, "START"), (38, "Create org.\n(PENDING)"), (63, "Trigger: owner +\nbranch + hours"), (88, "Configure services\n& schedules")]:
        box(ax, x, 66, 23.5, 10.5, t, fs=8.8, fc=GREEN if x == 13 else LIGHT, ec=GREEN_E if x == 13 else NAVY, bold=True)
    for x1, x2 in [(25.5, 26), (50.5, 51), (75.5, 76)]:
        arrow(ax, x1, 66, x2, 66)
    arrow(ax, 88, 60.5, 64, 52)
    diamond(ax, 50, 44, 42, 16, "Auto-approve\nsetting on?", fs=8.4)
    box(ax, 85, 44, 27, 10.5, "Yes \u2192 APPROVED\ndiscoverable", fs=8.4, fc=GREEN, ec=GREEN_E, bold=True)
    arrow(ax, 71, 44, 71, 44)
    arrow(ax, 50, 35.8, 50, 31.5)
    box(ax, 50, 25, 46, 11, "No \u2192 platform review", fs=8.8, fc=AMBER, ec=AMBER_E, bold=True)
    box(ax, 25, 11, 38, 11, "APPROVED\nbookable", fs=8.6, fc=GREEN, ec=GREEN_E, bold=True)
    box(ax, 68, 11, 38, 11, "REJECTED\nretained for trail", fs=8.6, fc=RED, ec=RED_E, bold=True)
    arrow(ax, 40, 19.3, 30, 17.2)
    arrow(ax, 60, 19.3, 64, 17.2)
    ax.text(50, 3.5, "SUSPENDED later: data kept, booking closed \u2192 may return to APPROVED", ha="center", fontsize=7.8, style="italic", color=NAVY)
    save(fig, "fig33_org_approval.png")

def fig34():
    fig, ax = canvas(6.5, 60)
    box(ax, 50, 52, 58, 11, "PLATFORM ADMINISTRATOR\n(cross-tenant scope)", fs=8.8, fc=PURPLE, ec=PURPLE_E, bold=True)
    for x, t in [(13, "OWNER\nowns org"), (38, "ADMIN\nsettings, staff"), (63, "MANAGER\nservices, sched."), (88, "STAFF\nqueue, scanner")]:
        box(ax, x, 36, 23.5, 12, t, fs=8.6, bold=True)
    arrow(ax, 32, 46.3, 16, 42.8)
    for x1, x2 in [(25.5, 26), (50.5, 51), (75.5, 76)]:
        arrow(ax, x1, 36, x2, 36)
    box(ax, 28, 16, 44, 12, "CUSTOMER / USER\ndiscovery, booking, tickets", fs=8.6, fc=GREEN, ec=GREEN_E, bold=True)
    box(ax, 74, 16, 44, 12, "Platform \u2260 org. role\nseparate scopes", fs=8.6, fc="white", ec=GREY_E, bold=True)
    ax.text(50, 5, "Enforced by RLS + RPC checks in PostgreSQL.", ha="center", fontsize=7.8, style="italic", color=NAVY)
    save(fig, "fig34_roles.png")

def fig35():
    fig, ax = canvas(6.5, 74)
    ax.text(50, 71, "Principal entities and relationships (migrations 0001-0008)", ha="center", fontsize=8.6, weight="bold", color=NAVY)
    cols = [8.3, 25, 41.7, 58.3, 75, 91.3]
    rows = [62, 46, 30, 14]
    bw, bh = 16, 11
    names = [
        (0,0,"profiles"), (1,0,"organizations"), (2,0,"org. members"), (3,0,"branches"), (4,0,"platform_settings"), (5,0,"staff_assignments"),
        (0,1,"services"), (1,1,"service_fields"), (2,1,"working_hours"), (3,1,"schedule_exceptions"), (4,1,"availability_slots"), (5,1,"token_sequences"),
        (0,2,"appointments"), (1,2,"tokens"), (2,2,"qr_credentials"), (3,2,"check_in_events"), (4,2,"reminder_events"), (5,2,"notification_events"),
        (0,3,"audit_logs"),
    ]
    posmap = {n: (cols[c], rows[r]) for c, r, n in names}
    rowmap = {n: r for c, r, n in names}
    rels = [
        ("profiles","organizations"), ("organizations","org. members"), ("organizations","branches"),
        ("organizations","services"), ("organizations","staff_assignments"), ("branches","services"),
        ("services","service_fields"), ("services","working_hours"), ("services","availability_slots"),
        ("services","token_sequences"), ("availability_slots","appointments"), ("services","appointments"),
        ("appointments","tokens"), ("appointments","qr_credentials"), ("appointments","check_in_events"),
        ("appointments","reminder_events"), ("organizations","appointments"), ("organizations","audit_logs"),
    ]
    for a, b in rels:
        x1, y1 = posmap[a]; x2, y2 = posmap[b]
        dx, dy = x2-x1, y2-y1
        if abs(dx) >= abs(dy) and dx != 0:
            sx = x1 + (bw/2 + 0.6) * (1 if dx > 0 else -1); sy = y1
            ex = x2 - (bw/2 + 0.6) * (1 if dx > 0 else -1); ey = y2
            ly = y1 - 7.5 if rowmap[a] == 0 else y1 + 7.5
            arrow(ax, sx, sy, ex, ey, label="1:N", fs=6.4, color=BLUE, lx=(sx+ex)/2, ly=ly)
        else:
            sx = x1; sy = y1 - (bh/2 + 0.6) * (1 if dy > 0 else -1)
            ex = x2; ey = y2 + (bh/2 + 0.6) * (1 if dy > 0 else -1)
            arrow(ax, sx, sy, ex, ey, label="1:N", fs=6.4, color=BLUE)
    for c, r, name in names:
        x, y = cols[c], rows[r]
        fc = LIGHT if r % 2 == 0 else LIGHT2
        ec = NAVY
        if name == "appointments": fc, ec = GREEN, GREEN_E
        if name == "organizations": fc, ec = PURPLE, PURPLE_E
        box(ax, x, y, bw, bh, name, fs=7.6, fc=fc, ec=ec, bold=True)
    box(ax, 54, 14, 76, 11, "auth.users 1:1 profiles (trigger)\norg_id on tenant rows; RLS gates access", fs=7.6, fc="white", ec=GREY_E)
    save(fig, "fig35_er.png")

def fig37():
    fig, ax = canvas(6.5, 62)
    bw, bh = 23, 11
    box(ax, 13, 44, bw, bh, "BOOKED\n(created)", fs=8.2, fc=GREEN, ec=GREEN_E, bold=True)
    box(ax, 38, 44, bw, bh, "CHECKED_IN\n(first scan)", fs=8.2, bold=True)
    box(ax, 63, 44, bw, bh, "IN_PROGRESS\n(in service)", fs=8.2, bold=True)
    box(ax, 88, 44, bw, bh, "COMPLETED\n(terminal)", fs=8.2, fc=LIGHT2, ec=GREY_E, bold=True)
    box(ax, 13, 18, bw, bh, "RESCHEDULED\n(orig. closed)", fs=8.2, fc=PURPLE, ec=PURPLE_E, bold=True)
    box(ax, 38, 18, bw, bh, "EXPIRED\n(past end + grace)", fs=8.2, fc=AMBER, ec=AMBER_E, bold=True)
    box(ax, 63, 18, bw, bh, "CANCELLED\n(terminal)", fs=8.2, fc=RED, ec=RED_E, bold=True)
    box(ax, 88, 18, bw, bh, "NO_SHOW\n(terminal)", fs=8.2, fc=LIGHT2, ec=GREY_E, bold=True)
    arrow(ax, 25.5, 44, 26.5, 44, "", fs=7.4)
    ax.text(32, 48.5, "verify_qr", ha="center", fontsize=7.4, color=NAVY, bbox=dict(fc="white", ec="none", pad=0.7))
    arrow(ax, 50.5, 44, 51.5, 44, "", fs=7.4)
    ax.text(57, 48.5, "staff", ha="center", fontsize=7.4, color=NAVY, bbox=dict(fc="white", ec="none", pad=0.7))
    arrow(ax, 75.5, 44, 76.5, 44, "", fs=7.4)
    ax.text(82, 48.5, "complete", ha="center", fontsize=7.4, color=NAVY, bbox=dict(fc="white", ec="none", pad=0.7))
    arrow(ax, 13, 38.3, 13, 24.2, "", fs=7.4, style=(0, (4, 2)), color=PURPLE_E)
    ax.text(19, 31, "reschedule", ha="left", fontsize=7.4, color=PURPLE_E, bbox=dict(fc="white", ec="none", pad=0.7))
    arrow(ax, 20, 38.8, 34, 24.6, "", fs=7.4)
    ax.text(22, 34, "expire", ha="center", fontsize=7.4, color=NAVY, bbox=dict(fc="white", ec="none", pad=0.7))
    arrow(ax, 30, 39, 56, 24.6, "cancel", fs=7.4, rad=0.12, lx=36, ly=34)
    arrow(ax, 42, 38.5, 82, 24.6, "no-show", fs=7.4, rad=0.1, lx=70, ly=35)
    arrow(ax, 63, 38.3, 63, 24.2, "cancel", fs=7.4, lx=68, ly=31)
    arrow(ax, 50, 18, 76, 18, "no-show", fs=7.4, ly=21.5)
    ax.text(50, 57, "Token mirrors appointment status (update_appointment_status)", ha="center", fontsize=8.2, weight="bold", color=NAVY)
    ax.text(50, 5, "Duplicate scan: DUPLICATE event, no state change. Terminal states revoke active QR.", ha="center", fontsize=7.0, style="italic", color=GREY_E)
    save(fig, "fig37_lifecycle.png")

def fig38():
    fig, ax = canvas(6.5, 74)
    def sbox(x, y, t, fc=LIGHT, ec=NAVY, bold=False, fs=8.8):
        box(ax, x, y, 23.5, 10.5, t, fs=fs, fc=fc, ec=ec, bold=True)
    sbox(13, 66, "START: scanner", GREEN, GREEN_E, True)
    sbox(38, 66, "Scan QR / type ref.")
    sbox(63, 66, "Extract tfq_ ref.")
    sbox(88, 66, "Hash \u2192 credential")
    sbox(88, 50, "Verify organization")
    sbox(63, 50, "Verify branch+status")
    sbox(38, 50, "Verify time window")
    sbox(13, 50, "Record check-in")
    sbox(13, 34, "CHECKED_IN", GREEN, GREEN_E, True)
    sbox(38, 34, "Show ticket summary")
    box(ax, 71, 34, 52, 10.5, "Repeat scan \u2192 ALREADY_CHECKED_IN\n(DUPLICATE event only)", fs=8.4, fc=AMBER, ec=AMBER_E, bold=True)
    for x1, x2 in [(25.5, 26), (50.5, 51), (75.5, 76)]:
        arrow(ax, x1, 66, x2, 66)
    arrow(ax, 88, 60.5, 88, 56)
    for x1, x2 in [(75.5, 75), (50.5, 50), (25.5, 25)]:
        arrow(ax, x1, 50, x2, 50)
    arrow(ax, 13, 44.5, 13, 39.8)
    arrow(ax, 25.5, 34, 26, 34)
    box(ax, 50, 17, 95, 14, "Rejections: INVALID_QR \u00b7 WRONG_ORGANIZATION \u00b7 WRONG_BRANCH\nCANCELLED \u00b7 RESCHEDULED \u00b7 TERMINAL \u00b7 EXPIRED \u00b7 NOT_OPEN", fs=8.2, fc=RED, ec=RED_E, bold=True)
    ax.text(50, 5.5, "verify_qr returns structured codes; expected failures do not raise.", ha="center", fontsize=8.0, style="italic", color=GREY_E)
    save(fig, "fig38_qr_verify.png")

def fig39():
    fig, ax = canvas(6.5, 66)
    def sbox(x, y, t, fs=8.6):
        box(ax, x, y, 23.5, 12.5, t, fs=fs, bold=True)
    sbox(13, 56, "1 Booking commits\n(PostgreSQL)")
    sbox(38, 56, "2 API sends\nconfirmation")
    sbox(63, 56, "3 Resend delivers\n(React Email)")
    sbox(88, 56, "4 Record SENT /\nFAILED / SKIPPED")
    sbox(88, 38, "5 Reminders created\n+ scheduled")
    sbox(63, 38, "6 Trigger.dev runs\ndelayed per offset")
    sbox(38, 38, "7 Re-check row\n+ appt. status")
    sbox(13, 38, "8 Send reminder\nexactly once")
    sbox(38, 20, "9 Record result;\nno duplicate send", fs=8.2)
    box(ax, 76, 20, 42, 12.5, "Cancel/reschedule\n\u2192 reminders cancelled", fs=8.2, fc=AMBER, ec=AMBER_E, bold=True)
    for x1, x2 in [(25.5, 26), (50.5, 51), (75.5, 76)]:
        arrow(ax, x1, 56, x2, 56)
    arrow(ax, 88, 49.5, 88, 45.2)
    for x1, x2 in [(75.5, 75), (50.5, 50), (25.5, 25)]:
        arrow(ax, x1, 38, x2, 38)
    arrow(ax, 13, 31.5, 26, 26.8)
    arrow(ax, 50.5, 20, 51, 20)
    ax.text(50, 7, "Every delivery attempt is logged in notification_events / reminder_events.", ha="center", fontsize=8.0, style="italic", color=NAVY)
    save(fig, "fig39_notifications.png")

def fig310():
    fig, ax = canvas(6.5, 62)
    ax.text(50, 59, "Deployment architecture", ha="center", fontsize=9.0, weight="bold", color=NAVY)
    box(ax, 50, 51, 84, 9.5, "Users (HTTPS): customer \u00b7 staff \u00b7 administrator", fs=8.6, fc=LIGHT2, ec=GREY_E, bold=True)
    box(ax, 50, 40, 84, 10.5, "Vercel \u2014 Next.js 16: proxy \u00b7 pages \u00b7 APIs \u00b7 actions", fs=8.8, fc=PURPLE, ec=PURPLE_E, bold=True)
    box(ax, 26, 22, 44, 15, "Supabase\nAuth + PostgreSQL + RLS\nRPCs \u00b7 audit logs", fs=8.6, fc=GREEN, ec=GREEN_E, bold=True)
    box(ax, 74, 27, 42, 10.5, "Resend + React Email", fs=8.6, fc=AMBER, ec=AMBER_E, bold=True)
    box(ax, 74, 17, 42, 10.5, "Trigger.dev: reminders, expiry", fs=8.4, fc=AMBER, ec=AMBER_E, bold=True)
    box(ax, 50, 6, 92, 7.5, "Production: tokenassistant.vercel.app \u00b7 secrets server-only", fs=8.2, fc="white", ec=GREY_E)
    arrow(ax, 50, 46, 50, 45.8)
    arrow(ax, 36, 34.8, 30, 30.2)
    arrow(ax, 62, 36, 68, 33)
    arrow(ax, 58, 34.8, 66, 23)
    arrow(ax, 52, 17, 48, 22)
    save(fig, "fig310_deployment.png")

if __name__ == "__main__":
    fig31(); fig32(); fig33(); fig34(); fig35(); fig37(); fig38(); fig39(); fig310()
    print("v5 done")
