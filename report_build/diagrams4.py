# -*- coding: utf-8 -*-
"""v4 diagrams: larger relative fonts, compact printed heights."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from diagrams import canvas, box, diamond, arrow, save, LIGHT, LIGHT2, GREEN, GREEN_E, AMBER, AMBER_E, RED, RED_E, NAVY, PURPLE, PURPLE_E, GREY_E, BLUE

def fig31():
    fig, ax = canvas(6.5, 64)
    ax.text(50, 61, "Overall system architecture", ha="center", fontsize=10.4, weight="bold", color=NAVY)
    box(ax, 16, 53, 27, 8, "Customer\nbrowser / phone", fs=9.8)
    box(ax, 50, 53, 27, 8, "Organization staff\nbrowser", fs=9.8)
    box(ax, 85, 53, 27, 8, "Platform administrator\nbrowser", fs=9.6)
    box(ax, 50, 42, 88, 9, "Next.js 16 on Vercel (React 19, TypeScript)\nproxy \u00b7 server components \u00b7 APIs \u00b7 actions", fs=9.8, fc=PURPLE, ec=PURPLE_E)
    box(ax, 50, 32, 88, 9, "Services & API (src/services, src/lib)\nauth \u00b7 booking \u00b7 availability \u00b7 tokens \u00b7 notifications", fs=9.6)
    box(ax, 27, 18, 44, 13, "Supabase\nPostgreSQL + RLS\nAuth \u00b7 RPCs \u00b7 audit", fs=9.8, fc=GREEN, ec=GREEN_E)
    box(ax, 75, 18, 42, 13, "Resend + React Email\nTrigger.dev jobs\nZXing QR scanner", fs=9.6, fc=AMBER, ec=AMBER_E)
    box(ax, 50, 6, 92, 7.5, "Browser: publishable key under RLS \u00b7 Server only: service-role key", fs=9.4, fc="white", ec=GREY_E)
    for x in (16, 50, 85):
        arrow(ax, x, 48.8, 50, 47.2)
    arrow(ax, 50, 37.3, 50, 37.1)
    arrow(ax, 38, 27.3, 32, 25.2, "RPC / queries", fs=8.6)
    arrow(ax, 63, 27.3, 70, 25.2)
    save(fig, "fig31_architecture.png")

def _serpentine(rows_boxes, ymax, fname, strip=None):
    fig, ax = canvas(6.5, ymax)
    # rows_boxes: list of (y, [(x,text,fc,ec,b fs)...]) arrows handled by caller via return
    return fig, ax

def fig32():
    fig, ax = canvas(6.5, 72)
    def sbox(x, y, t, fc=LIGHT, ec=NAVY, bold=False, fs=10.2):
        box(ax, x, y, 23.5, 10, t, fs=fs, fc=fc, ec=ec, bold=bold)
    sbox(13, 65, "START", GREEN, GREEN_E, True)
    sbox(38, 65, "Register / log in")
    sbox(63, 65, "Browse organizations")
    sbox(88, 65, "Select org. + branch")
    sbox(88, 49, "Select service")
    sbox(63, 49, "Select date")
    sbox(38, 49, "Select time slot")
    sbox(13, 49, "Complete fields")
    sbox(13, 33, "Confirm booking")
    sbox(38, 33, "Token + QR ticket")
    sbox(63, 33, "E-mail + reminders")
    sbox(88, 33, "END \u2014 scan QR at visit", GREEN, GREEN_E, True, fs=9.6)
    for x1, x2 in [(25.5, 26), (50.5, 51), (75.5, 76)]:
        arrow(ax, x1, 65, x2, 65)
    arrow(ax, 88, 59.8, 88, 54.6)
    for x1, x2 in [(75.5, 75), (50.5, 50), (25.5, 25)]:
        arrow(ax, x1, 49, x2, 49)
    arrow(ax, 13, 43.8, 13, 38.6)
    for x1, x2 in [(25.5, 26), (50.5, 51), (75.5, 76)]:
        arrow(ax, x1, 33, x2, 33)
    box(ax, 50, 17, 95, 14, "Failure paths: not logged in \u2192 login redirect \u00b7 invalid data \u2192 422 with field paths\nslot full \u2192 choose another \u00b7 organization unapproved \u2192 booking refused", fs=9.6, fc=RED, ec=RED_E)
    box(ax, 50, 6, 95, 7, "Validated in form, Zod API schema, and inside create_booking.", fs=9.4, fc="white", ec=GREY_E)
    arrow(ax, 38, 43.8, 38, 24.6)
    save(fig, "fig32_customer_flow.png")

def fig33():
    fig, ax = canvas(6.5, 74)
    for x, t in [(13, "START"), (38, "Create organization\n(PENDING)"), (63, "Trigger: owner +\nbranch + hours"), (88, "Configure services\n& schedules")]:
        box(ax, x, 66, 23.5, 10.5, t, fs=10.0, fc=GREEN if x == 13 else LIGHT, ec=GREEN_E if x == 13 else NAVY, bold=(x == 13))
    for x1, x2 in [(25.5, 26), (50.5, 51), (75.5, 76)]:
        arrow(ax, x1, 66, x2, 66)
    arrow(ax, 88, 60.5, 64, 52)
    diamond(ax, 50, 44, 42, 16, "Auto-approve\nsetting on?", fs=9.8)
    box(ax, 85, 44, 27, 10.5, "Yes \u2192 APPROVED\ndiscoverable", fs=9.8, fc=GREEN, ec=GREEN_E)
    arrow(ax, 71, 44, 71, 44)
    arrow(ax, 50, 35.8, 50, 31.5)
    box(ax, 50, 25, 46, 11, "No \u2192 platform review", fs=10.2, fc=AMBER, ec=AMBER_E)
    box(ax, 25, 11, 38, 11, "APPROVED\nbookable", fs=10.0, fc=GREEN, ec=GREEN_E)
    box(ax, 68, 11, 38, 11, "REJECTED\nretained for trail", fs=10.0, fc=RED, ec=RED_E)
    arrow(ax, 40, 19.3, 30, 17.2)
    arrow(ax, 60, 19.3, 64, 17.2)
    ax.text(50, 3.5, "SUSPENDED later: data kept, booking closed \u2192 may return to APPROVED", ha="center", fontsize=9.2, style="italic", color=NAVY)
    save(fig, "fig33_org_approval.png")

def fig34():
    fig, ax = canvas(6.5, 60)
    box(ax, 50, 52, 62, 10, "PLATFORM ADMINISTRATOR (cross-tenant)", fs=10.2, fc=PURPLE, ec=PURPLE_E, bold=True)
    for x, t in [(13, "OWNER\nowns org"), (38, "ADMIN\nsettings, staff"), (63, "MANAGER\nservices, schedules"), (88, "STAFF\nqueue, scanner")]:
        box(ax, x, 36, 23.5, 12, t, fs=10.0)
    arrow(ax, 32, 46.8, 16, 42.8)
    for x1, x2 in [(25.5, 26), (50.5, 51), (75.5, 76)]:
        arrow(ax, x1, 36, x2, 36)
    box(ax, 28, 16, 44, 12, "CUSTOMER / USER\ndiscovery, booking, tickets", fs=10.0, fc=GREEN, ec=GREEN_E)
    box(ax, 74, 16, 44, 12, "Platform role \u2260 membership role\nseparate scopes", fs=9.8, fc="white", ec=GREY_E)
    ax.text(50, 5, "Enforced by RLS + RPC checks in PostgreSQL.", ha="center", fontsize=9.2, style="italic", color=NAVY)
    save(fig, "fig34_roles.png")

def fig36():
    fig, ax = canvas(6.5, 66)
    steps = [
        (26, 56, "1  Slot discovery", "lazy generation; horizon\nin organization timezone"),
        (74, 56, "2  Validation", "session; APPROVED org;\nrequired fields valid"),
        (74, 36, "3  Atomic reservation", "slot locked FOR UPDATE;\ncapacity checked"),
        (26, 36, "4  Appointment + token", "BOOKED insert;\nper-service daily number"),
        (26, 16, "5  QR credential", "opaque tfq_ reference;\nSHA-256 hash stored"),
        (74, 16, "6  Post-commit effects", "audit; e-mail; reminder\nrows + delayed jobs"),
    ]
    for x, y, t, s in steps:
        box(ax, x, y, 46, 16, f"{t}\n{s}", fs=9.6)
    arrow(ax, 49.5, 56, 50.5, 56)
    arrow(ax, 74, 47.8, 74, 44.6)
    arrow(ax, 50.5, 36, 49.5, 36)
    arrow(ax, 26, 27.8, 26, 24.6)
    arrow(ax, 49.5, 16, 50.5, 16)
    ax.text(50, 3.5, "E-mail/job failure never rolls back a committed booking.", ha="center", fontsize=9.2, style="italic", color=NAVY)
    save(fig, "fig36_booking.png")

def fig38():
    fig, ax = canvas(6.5, 74)
    def sbox(x, y, t, fc=LIGHT, ec=NAVY, bold=False, fs=10.0):
        box(ax, x, y, 23.5, 10.5, t, fs=fs, fc=fc, ec=ec, bold=bold)
    sbox(13, 66, "START: scanner", GREEN, GREEN_E, True)
    sbox(38, 66, "Scan QR / type reference")
    sbox(63, 66, "Extract tfq_ reference")
    sbox(88, 66, "Hash \u2192 active credential")
    sbox(88, 50, "Verify organization")
    sbox(63, 50, "Verify branch + status")
    sbox(38, 50, "Verify time window")
    sbox(13, 50, "Record check-in event")
    sbox(13, 34, "CHECKED_IN", GREEN, GREEN_E, True)
    sbox(38, 34, "Show ticket summary")
    box(ax, 71, 34, 52, 10.5, "Repeat scan \u2192 ALREADY_CHECKED_IN\n(DUPLICATE event only)", fs=9.6, fc=AMBER, ec=AMBER_E)
    for x1, x2 in [(25.5, 26), (50.5, 51), (75.5, 76)]:
        arrow(ax, x1, 66, x2, 66)
    arrow(ax, 88, 60.5, 88, 56)
    for x1, x2 in [(75.5, 75), (50.5, 50), (25.5, 25)]:
        arrow(ax, x1, 50, x2, 50)
    arrow(ax, 13, 44.5, 13, 39.8)
    arrow(ax, 25.5, 34, 26, 34)
    box(ax, 50, 17, 95, 14, "Rejections: INVALID_QR \u00b7 WRONG_ORGANIZATION \u00b7 WRONG_BRANCH\nCANCELLED / RESCHEDULED / TERMINAL \u00b7 EXPIRED / NOT_OPEN", fs=9.6, fc=RED, ec=RED_E)
    ax.text(50, 5.5, "verify_qr returns structured codes; expected failures do not raise.", ha="center", fontsize=9.2, style="italic", color=GREY_E)
    save(fig, "fig38_qr_verify.png")

def fig39():
    fig, ax = canvas(6.5, 66)
    def sbox(x, y, t, fs=9.6):
        box(ax, x, y, 23.5, 12.5, t, fs=fs)
    sbox(13, 56, "1 Booking commits\n(PostgreSQL RPC)")
    sbox(38, 56, "2 API requests\nconfirmation e-mail")
    sbox(63, 56, "3 Resend delivers\n(React Email)")
    sbox(88, 56, "4 Record SENT /\nFAILED / SKIPPED")
    sbox(88, 38, "5 Reminder rows\ncreated + scheduled")
    sbox(63, 38, "6 Trigger.dev delayed\nruns per offset")
    sbox(38, 38, "7 Re-check row +\nappointment status")
    sbox(13, 38, "8 Send reminder\nexactly once")
    sbox(38, 20, "9 Record result;\nretries cannot duplicate", fs=9.4)
    box(ax, 76, 20, 42, 12.5, "Cancel / reschedule\n\u2192 pending reminders cancelled", fs=9.4, fc=AMBER, ec=AMBER_E)
    for x1, x2 in [(25.5, 26), (50.5, 51), (75.5, 76)]:
        arrow(ax, x1, 56, x2, 56)
    arrow(ax, 88, 49.5, 88, 45.2)
    for x1, x2 in [(75.5, 75), (50.5, 50), (25.5, 25)]:
        arrow(ax, x1, 38, x2, 38)
    arrow(ax, 13, 31.5, 26, 26.8)
    arrow(ax, 50.5, 20, 51, 20)
    ax.text(50, 7, "Every delivery attempt is logged in notification_events / reminder_events.", ha="center", fontsize=9.2, style="italic", color=NAVY)
    save(fig, "fig39_notifications.png")

def fig310():
    fig, ax = canvas(6.5, 62)
    ax.text(50, 59, "Deployment architecture", ha="center", fontsize=10.2, weight="bold", color=NAVY)
    box(ax, 50, 51, 84, 9.5, "Users (HTTPS): customer \u00b7 organization staff \u00b7 platform administrator", fs=9.6, fc=LIGHT2, ec=GREY_E)
    box(ax, 50, 40, 84, 10.5, "Vercel \u2014 Next.js 16: proxy \u00b7 pages \u00b7 APIs \u00b7 actions", fs=10.0, fc=PURPLE, ec=PURPLE_E)
    box(ax, 26, 22, 44, 15, "Supabase\nAuth + PostgreSQL + RLS\nRPCs \u00b7 audit logs", fs=9.8, fc=GREEN, ec=GREEN_E)
    box(ax, 74, 27, 42, 10.5, "Resend + React Email", fs=9.8, fc=AMBER, ec=AMBER_E)
    box(ax, 74, 17, 42, 10.5, "Trigger.dev: reminders, expiry", fs=9.6, fc=AMBER, ec=AMBER_E)
    box(ax, 50, 6, 92, 7.5, "Production: tokenassistant.vercel.app \u00b7 secrets server-only", fs=9.4, fc="white", ec=GREY_E)
    arrow(ax, 50, 46, 50, 45.8)
    arrow(ax, 36, 34.8, 30, 30.2)
    arrow(ax, 62, 36, 68, 33)
    arrow(ax, 58, 34.8, 66, 23)
    arrow(ax, 52, 17, 48, 22)
    save(fig, "fig310_deployment.png")

def fig35():
    fig, ax = canvas(6.5, 74)
    ax.text(50, 71, "Principal entities and relationships (migrations 0001-0008)", ha="center", fontsize=9.8, weight="bold", color=NAVY)
    cols = [8.3, 25, 41.7, 58.3, 75, 91.3]
    rows = [62, 46, 30, 14]
    bw, bh = 16, 12.5
    tables = {
        "profiles": (0,0,"id PK; platform_role"),
        "organizations": (1,0,"id PK; owner FK"),
        "org. members": (2,0,"org+user UQ; role"),
        "branches": (3,0,"org FK; slug UQ"),
        "platform_settings": (4,0,"key PK; value"),
        "staff_assignments": (5,0,"org+user+branch UQ"),
        "services": (0,1,"org/branch FK; slug UQ"),
        "service_fields": (1,1,"service FK; type"),
        "working_hours": (2,1,"org/svc FK; weekday"),
        "schedule_exceptions": (3,1,"org/svc FK; date"),
        "availability_slots": (4,1,"svc+branch+date UQ"),
        "token_sequences": (5,1,"(service,date) PK"),
        "appointments": (0,2,"org/svc/cust FK"),
        "tokens": (1,2,"appointment UQ"),
        "qr_credentials": (2,2,"hash UQ; SHA-256"),
        "check_in_events": (3,2,"appointment FK"),
        "reminder_events": (4,2,"appointment FK"),
        "notification_events": (5,2,"org/appointment FK"),
        "audit_logs": (0,3,"org FK nullable"),
    }
    def pos(k):
        c, r, _ = tables[k]; return cols[c], rows[r]
    rels = [
        ("profiles","organizations"), ("organizations","org. members"), ("organizations","branches"),
        ("organizations","services"), ("organizations","staff_assignments"), ("branches","services"),
        ("services","service_fields"), ("services","working_hours"), ("services","availability_slots"),
        ("services","token_sequences"), ("availability_slots","appointments"), ("services","appointments"),
        ("appointments","tokens"), ("appointments","qr_credentials"), ("appointments","check_in_events"),
        ("appointments","reminder_events"), ("organizations","appointments"), ("organizations","audit_logs"),
    ]
    for a, b in rels:
        x1, y1 = pos(a); x2, y2 = pos(b)
        dx, dy = x2-x1, y2-y1
        if abs(dx) >= abs(dy) and dx != 0:
            sx = x1 + (bw/2 + 0.6) * (1 if dx > 0 else -1); sy = y1
            ex = x2 - (bw/2 + 0.6) * (1 if dx > 0 else -1); ey = y2
            ly = y1 - 7 if tables[a][1] == 0 else y1 + 7
            arrow(ax, sx, sy, ex, ey, label="1:N", fs=7.6, color=BLUE, lx=(sx+ex)/2, ly=ly)
        else:
            sx = x1; sy = y1 - (bh/2 + 0.6) * (1 if dy > 0 else -1)
            ex = x2; ey = y2 + (bh/2 + 0.6) * (1 if dy > 0 else -1)
            arrow(ax, sx, sy, ex, ey, label="1:N", fs=7.6, color=BLUE)
    for name, (c, r, keys) in tables.items():
        x, y = cols[c], rows[r]
        fc = LIGHT if r % 2 == 0 else LIGHT2
        ec = NAVY
        if name == "appointments": fc, ec = GREEN, GREEN_E
        if name == "organizations": fc, ec = PURPLE, PURPLE_E
        box(ax, x, y, bw, bh, f"{name}\n{keys}", fs=8.2, fc=fc, ec=ec)
    box(ax, 54, 14, 76, 12.5, "auth.users 1:1 profiles (trigger); org_id on tenant rows; RLS gates access", fs=8.4, fc="white", ec=GREY_E)
    save(fig, "fig35_er.png")

if __name__ == "__main__":
    fig31(); fig32(); fig33(); fig34(); fig35(); fig36(); fig38(); fig39(); fig310()
    print("v4 done")
