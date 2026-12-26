# -*- coding: utf-8 -*-
"""Landscape ER + flat lifecycle diagram."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from diagrams import canvas, box, arrow, save, LIGHT, LIGHT2, GREEN, GREEN_E, AMBER, AMBER_E, RED, RED_E, NAVY, PURPLE, PURPLE_E, GREY_E, BLUE

def fig35():
    fig, ax = canvas(6.5, 74)
    ax.text(50, 71, "Principal entities and relationships (migrations 0001-0008)", ha="center", fontsize=8.4, weight="bold", color=NAVY)
    cols = [8.5, 25, 41.5, 58, 74.5, 90]
    rows = [62, 46, 30, 14]
    bw, bh = 15.5, 12.5
    tables = {
        "profiles": (0,0,"id PK; platform_role"),
        "organizations": (1,0,"id PK; owner FK; slug UQ"),
        "org. members": (2,0,"org+user UQ; role"),
        "branches": (3,0,"org FK; (org,slug) UQ"),
        "platform_settings": (4,0,"key PK; value"),
        "staff_assignments": (5,0,"org+user+branch UQ"),
        "services": (0,1,"org/branch FK; slug UQ"),
        "service_fields": (1,1,"service FK; type, req."),
        "working_hours": (2,1,"org/svc FK; weekday"),
        "schedule_exceptions": (3,1,"org/svc FK; date, type"),
        "availability_slots": (4,1,"svc+branch+date UQ"),
        "token_sequences": (5,1,"(service,date) PK"),
        "appointments": (0,2,"org/svc/cust FK; status"),
        "tokens": (1,2,"appointment UQ; number"),
        "qr_credentials": (2,2,"hash UQ; SHA-256"),
        "check_in_events": (3,2,"appointment FK; result"),
        "reminder_events": (4,2,"appointment FK; idem."),
        "notification_events": (5,2,"org/appointment FK"),
        "audit_logs": (0,3,"org FK (nullable)"),
    }
    def pos(k):
        c, r, _ = tables[k]; return cols[c], rows[r]
    rels = [
        ("profiles","organizations","1:N",0),
        ("organizations","org. members","1:N",0),
        ("organizations","branches","1:N",0),
        ("organizations","services","1:N",1),
        ("organizations","staff_assignments","1:N",1),
        ("branches","services","1:N opt.",1),
        ("services","service_fields","1:N",0),
        ("services","working_hours","1:N",1),
        ("services","availability_slots","1:N",1),
        ("services","token_sequences","1:N",1),
        ("availability_slots","appointments","1:N",1),
        ("services","appointments","1:N",1),
        ("appointments","tokens","1:1",0),
        ("appointments","qr_credentials","1:N",1),
        ("appointments","check_in_events","1:N",1),
        ("appointments","reminder_events","1:N",1),
        ("organizations","appointments","1:N",1),
        ("organizations","audit_logs","1:N",1),
    ]
    for a, b, lab, _k in rels:
        x1, y1 = pos(a); x2, y2 = pos(b)
        dx, dy = x2-x1, y2-y1
        if abs(dx) >= abs(dy) and dx != 0:
            sx = x1 + (bw/2 + 0.7) * (1 if dx > 0 else -1); sy = y1
            ex = x2 - (bw/2 + 0.7) * (1 if dx > 0 else -1); ey = y2
            ly = y1 - 7 if tables[a][1] == 0 else y1 + 7
            arrow(ax, sx, sy, ex, ey, label=lab, fs=5.8, color=BLUE, lx=(sx+ex)/2, ly=ly)
        else:
            sx = x1; sy = y1 - (bh/2 + 0.7) * (1 if dy > 0 else -1)
            ex = x2; ey = y2 + (bh/2 + 0.7) * (1 if dy > 0 else -1)
            arrow(ax, sx, sy, ex, ey, label=lab, fs=5.8, color=BLUE)
    for name, (c, r, keys) in tables.items():
        x, y = cols[c], rows[r]
        fc = LIGHT if r % 2 == 0 else LIGHT2
        ec = NAVY
        if name == "appointments": fc, ec = GREEN, GREEN_E
        if name == "organizations": fc, ec = PURPLE, PURPLE_E
        box(ax, x, y, bw, bh, f"{name}\n{keys}", fs=6.2, fc=fc, ec=ec)
    box(ax, 52, 14, 72, 12.5, "auth.users 1:1 profiles (trigger)\nEvery organization-owned row carries org_id; RLS gates access", fs=6.4, fc="white", ec=GREY_E)
    save(fig, "fig35_er.png")

def fig37():
    fig, ax = canvas(6.5, 62)
    bw, bh = 23, 11
    box(ax, 13, 44, bw, bh, "BOOKED\n(booking created)", fs=8.0, fc=GREEN, ec=GREEN_E, bold=True)
    box(ax, 38, 44, bw, bh, "CHECKED_IN\n(first valid scan)", fs=8.0)
    box(ax, 63, 44, bw, bh, "IN_PROGRESS\n(staff starts visit)", fs=8.0)
    box(ax, 88, 44, bw, bh, "COMPLETED\n(terminal)", fs=8.0, fc=LIGHT2, ec=GREY_E)
    box(ax, 13, 18, bw, bh, "RESCHEDULED\n(original closed)", fs=7.8, fc=PURPLE, ec=PURPLE_E)
    box(ax, 38, 18, bw, bh, "EXPIRED\n(past end + grace)", fs=8.0, fc=AMBER, ec=AMBER_E)
    box(ax, 63, 18, bw, bh, "CANCELLED\n(terminal)", fs=8.0, fc=RED, ec=RED_E)
    box(ax, 88, 18, bw, bh, "NO_SHOW\n(terminal)", fs=8.0, fc=LIGHT2, ec=GREY_E)
    arrow(ax, 25, 44, 26, 44, "verify_qr", fs=6.8)
    arrow(ax, 50, 44, 51, 44, "staff", fs=6.8)
    arrow(ax, 75, 44, 76, 44, "complete", fs=6.8)
    arrow(ax, 13, 38.3, 13, 24.2, "reschedule", fs=6.8, style=(0, (4, 2)), color=PURPLE_E, lx=7, ly=31)
    arrow(ax, 20, 38.8, 34, 24.6, "expire", fs=6.8)
    arrow(ax, 30, 39, 56, 24.6, "cancel", fs=6.8, rad=0.12)
    arrow(ax, 42, 38.5, 82, 24.6, "no-show", fs=6.8, rad=0.1)
    arrow(ax, 63, 38.3, 63, 24.2, "cancel", fs=6.8)
    arrow(ax, 50, 18, 76, 18, "no-show", fs=6.8)
    ax.text(50, 57, "Token mirrors appointment status (update_appointment_status)", ha="center", fontsize=8.2, weight="bold", color=NAVY)
    ax.text(50, 5, "Duplicate scan: DUPLICATE event, no state change. Terminal states revoke active QR. IN_PROGRESS may also be cancelled.", ha="center", fontsize=6.8, style="italic", color=GREY_E)
    save(fig, "fig37_lifecycle.png")

if __name__ == "__main__":
    fig35(); fig37()
    print("diagrams3 done")
