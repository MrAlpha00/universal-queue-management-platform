# -*- coding: utf-8 -*-
"""v6 diagram label repairs (same canvases as v5)."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from diagrams import canvas, box, diamond, arrow, save, LIGHT, LIGHT2, GREEN, GREEN_E, AMBER, AMBER_E, RED, RED_E, NAVY, PURPLE, PURPLE_E, GREY_E, BLUE

def fig32():
    fig, ax = canvas(6.5, 72)
    def sbox(x, y, t, fc=LIGHT, ec=NAVY, fs=8.2):
        box(ax, x, y, 23.5, 10, t, fs=fs, fc=fc, ec=ec, bold=True)
    sbox(13, 65, "START", GREEN, GREEN_E)
    sbox(38, 65, "Register / log in")
    sbox(63, 65, "Browse orgs.")
    sbox(88, 65, "Org + branch")
    sbox(88, 49, "Select service")
    sbox(63, 49, "Select date")
    sbox(38, 49, "Pick time slot")
    sbox(13, 49, "Fill fields")
    sbox(13, 33, "Confirm")
    sbox(38, 33, "Token + QR")
    sbox(63, 33, "Send e-mail")
    sbox(88, 33, "END \u2014 scan QR", GREEN, GREEN_E, fs=8.0)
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
    for x, t in [(13, "START"), (38, "Create org.\n(PENDING)"), (63, "Trigger: owner +\nbranch + hours"), (88, "Configure svcs.\n& schedules")]:
        box(ax, x, 66, 23.5, 10.5, t, fs=8.4, fc=GREEN if x == 13 else LIGHT, ec=GREEN_E if x == 13 else NAVY, bold=True)
    for x1, x2 in [(25.5, 26), (50.5, 51), (75.5, 76)]:
        arrow(ax, x1, 66, x2, 66)
    arrow(ax, 88, 60.5, 64, 52)
    diamond(ax, 50, 44, 42, 16, "Auto-approve\nsetting on?", fs=8.2)
    box(ax, 85, 44, 27, 10.5, "Yes \u2192 APPROVED\ndiscoverable", fs=8.2, fc=GREEN, ec=GREEN_E, bold=True)
    arrow(ax, 71, 44, 71, 44)
    arrow(ax, 50, 35.8, 50, 31.5)
    box(ax, 50, 25, 46, 11, "No \u2192 platform review", fs=8.6, fc=AMBER, ec=AMBER_E, bold=True)
    box(ax, 25, 12, 38, 11, "APPROVED\nbookable", fs=8.4, fc=GREEN, ec=GREEN_E, bold=True)
    box(ax, 68, 12, 38, 11, "REJECTED\nretained for trail", fs=8.4, fc=RED, ec=RED_E, bold=True)
    arrow(ax, 40, 19.3, 30, 18.2)
    arrow(ax, 60, 19.3, 64, 18.2)
    ax.text(50, 2.8, "SUSPENDED later: data kept, booking closed \u2192 may return to APPROVED", ha="center", fontsize=7.8, style="italic", color=NAVY)
    save(fig, "fig33_org_approval.png")

def fig35():
    fig, ax = canvas(6.5, 74)
    ax.text(50, 71, "Principal entities and relationships (migrations 0001-0008)", ha="center", fontsize=8.6, weight="bold", color=NAVY)
    cols = [8.3, 25, 41.7, 58.3, 75, 91.3]
    rows = [62, 46, 30, 14]
    bw, bh = 16.4, 11
    names = [
        (0,0,"profiles"), (1,0,"organizations"), (2,0,"org.\nmembers"), (3,0,"branches"), (4,0,"platform_\nsettings"), (5,0,"staff_\nassignments"),
        (0,1,"services"), (1,1,"service_\nfields"), (2,1,"working_\nhours"), (3,1,"schedule_\nexceptions"), (4,1,"availability_\nslots"), (5,1,"token_\nsequences"),
        (0,2,"appointments"), (1,2,"tokens"), (2,2,"qr_\ncredentials"), (3,2,"check_in_\nevents"), (4,2,"reminder_\nevents"), (5,2,"notification_\nevents"),
        (0,3,"audit_logs"),
    ]
    keys = {}
    for c, r, n in names:
        keys[n.replace("\n", "")] = n
    def pos_of(realname):
        for c, r, n in names:
            if n.replace("\n", "") == realname:
                return cols[c], rows[r], r
        raise KeyError(realname)
    rels = [
        ("profiles","organizations"), ("organizations","org.members"), ("organizations","branches"),
        ("organizations","services"), ("organizations","staff_assignments"), ("branches","services"),
        ("services","service_fields"), ("services","working_hours"), ("services","availability_slots"),
        ("services","token_sequences"), ("availability_slots","appointments"), ("services","appointments"),
        ("appointments","tokens"), ("appointments","qr_credentials"), ("appointments","check_in_events"),
        ("appointments","reminder_events"), ("organizations","appointments"), ("organizations","audit_logs"),
    ]
    for a, b in rels:
        x1, y1, ra = pos_of(a); x2, y2, rb = pos_of(b)
        dx, dy = x2-x1, y2-y1
        if abs(dx) >= abs(dy) and dx != 0:
            sx = x1 + (bw/2 + 0.5) * (1 if dx > 0 else -1); sy = y1
            ex = x2 - (bw/2 + 0.5) * (1 if dx > 0 else -1); ey = y2
            ly = y1 - 7.5 if ra == 0 else y1 + 7.5
            arrow(ax, sx, sy, ex, ey, label="1:N", fs=6.4, color=BLUE, lx=(sx+ex)/2, ly=ly)
        else:
            sx = x1; sy = y1 - (bh/2 + 0.5) * (1 if dy > 0 else -1)
            ex = x2; ey = y2 + (bh/2 + 0.5) * (1 if dy > 0 else -1)
            arrow(ax, sx, sy, ex, ey, label="1:N", fs=6.4, color=BLUE)
    for c, r, name in names:
        x, y = cols[c], rows[r]
        plain = name.replace("\n", "")
        fc = LIGHT if r % 2 == 0 else LIGHT2
        ec = NAVY
        if plain == "appointments": fc, ec = GREEN, GREEN_E
        if plain == "organizations": fc, ec = PURPLE, PURPLE_E
        box(ax, x, y, bw, bh, name, fs=7.4, fc=fc, ec=ec, bold=True)
    box(ax, 54, 14, 76, 11, "auth.users 1:1 profiles (trigger)\norg_id on tenant rows; RLS gates access", fs=7.6, fc="white", ec=GREY_E)
    save(fig, "fig35_er.png")

def fig38():
    fig, ax = canvas(6.5, 74)
    def sbox(x, y, t, fc=LIGHT, ec=NAVY, fs=8.2):
        box(ax, x, y, 23.5, 10.5, t, fs=fs, fc=fc, ec=ec, bold=True)
    sbox(13, 66, "START: scanner", GREEN, GREEN_E)
    sbox(38, 66, "Scan QR / type ref.")
    sbox(63, 66, "Extract tfq_ ref.")
    sbox(88, 66, "Hash \u2192 credential")
    sbox(88, 50, "Verify organization")
    sbox(63, 50, "Verify branch+status")
    sbox(38, 50, "Verify time window")
    sbox(13, 50, "Record check-in")
    sbox(13, 34, "CHECKED_IN", GREEN, GREEN_E)
    sbox(38, 34, "Show ticket summary")
    box(ax, 74, 34, 44, 10.5, "Repeat scan \u2192 ALREADY_CHECKED_IN\n(DUPLICATE event only)", fs=8.0, fc=AMBER, ec=AMBER_E, bold=True)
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
    def sbox(x, y, t, fs=8.0):
        box(ax, x, y, 23.5, 12.5, t, fs=fs, bold=True)
    sbox(13, 56, "1 Booking commits\n(PostgreSQL)")
    sbox(38, 56, "2 API sends\nconfirmation")
    sbox(63, 56, "3 Resend delivers\n(React Email)")
    sbox(88, 56, "4 Record SENT /\nFAILED / SKIPPED")
    sbox(88, 38, "5 Reminders created\n+ scheduled")
    sbox(63, 38, "6 Trigger.dev runs\ndelayed per offset")
    sbox(38, 38, "7 Re-check row\n+ appt. status")
    sbox(13, 38, "8 Send reminder\nexactly once")
    sbox(38, 20, "9 Record result;\nno duplicate send", fs=7.8)
    box(ax, 76, 20, 42, 12.5, "Cancel/reschedule\n\u2192 reminders cancelled", fs=7.8, fc=AMBER, ec=AMBER_E, bold=True)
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
    fig32(); fig33(); fig35(); fig38(); fig39()
    print("v6 done")
