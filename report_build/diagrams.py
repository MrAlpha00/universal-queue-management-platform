"""Generate TokenFlow report diagrams as PNG (matplotlib)."""
import os
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, Polygon
from matplotlib.lines import Line2D

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "figures")
os.makedirs(OUT, exist_ok=True)

NAVY = "#1f3864"; BLUE = "#2e5aa8"; LIGHT = "#eef3fb"; LIGHT2 = "#f7f9fc"
GREEN = "#e6f2e7"; GREEN_E = "#2e7d32"; AMBER = "#fdf0e1"; AMBER_E = "#b26a00"
RED = "#fbe9e7"; RED_E = "#b3261e"; GREY_E = "#6b7280"; PURPLE = "#efeaf8"; PURPLE_E = "#5b4a8a"

def canvas(w, ymax):
    fig, ax = plt.subplots(figsize=(6.5, 6.5 * ymax / 100.0), dpi=300)
    ax.set_xlim(0, 100); ax.set_ylim(0, ymax)
    ax.axis("off")
    return fig, ax

def save(fig, name):
    path = os.path.join(OUT, name)
    fig.savefig(path, bbox_inches="tight", pad_inches=0.08, facecolor="white")
    plt.close(fig)
    print("wrote", path)
    return path

def box(ax, x, y, w, h, text, fs=8.2, fc=LIGHT, ec=NAVY, bold=False, tc="#12233f", lw=1.1, style="round,pad=0.25,rounding_size=1.2"):
    p = FancyBboxPatch((x - w/2, y - h/2), w, h, boxstyle=style, fc=fc, ec=ec, lw=lw, zorder=3)
    ax.add_patch(p)
    ax.text(x, y, text, ha="center", va="center", fontsize=fs, color=tc, zorder=4,
            weight="bold" if bold else "normal", linespacing=1.25)
    return p

def diamond(ax, x, y, w, h, text, fs=7.8, fc=AMBER, ec=AMBER_E):
    pts = [(x, y + h/2), (x + w/2, y), (x, y - h/2), (x - w/2, y)]
    p = Polygon(pts, closed=True, fc=fc, ec=ec, lw=1.1, zorder=3)
    ax.add_patch(p)
    ax.text(x, y, text, ha="center", va="center", fontsize=fs, color="#4a3200", zorder=4, linespacing=1.2)
    return p

def arrow(ax, x1, y1, x2, y2, label=None, fs=7.2, color=NAVY, style="-", rad=0.0, lx=None, ly=None):
    ax.annotate("", xy=(x2, y2), xytext=(x1, y1),
                arrowprops=dict(arrowstyle="-|>", color=color, lw=1.15, linestyle=style,
                                shrinkA=1, shrinkB=1, connectionstyle=f"arc3,rad={rad}"), zorder=2)
    if label:
        ax.text(lx if lx is not None else (x1+x2)/2, ly if ly is not None else (y1+y2)/2,
                label, ha="center", va="center", fontsize=fs, color=color, zorder=5,
                bbox=dict(fc="white", ec="none", pad=0.8))

def line(ax, x1, y1, x2, y2, color=NAVY, style="-", lw=1.1):
    ax.add_line(Line2D([x1, x2], [y1, y2], color=color, lw=lw, linestyle=style, zorder=2))

# ---------------------------------------------------------------- Fig 3.1
def fig31():
    H = 62
    fig, ax = canvas(6.5, H/10*1.55)
    # actors top
    box(ax, 16, 88, 26, 9, "Customer\nbrowser / smartphone")
    box(ax, 50, 88, 26, 9, "Organization staff\nbrowser")
    box(ax, 85, 88, 26, 9, "Platform administrator\nbrowser")
    box(ax, 50, 72, 62, 11, "Next.js 16 application on Vercel  (React 19, TypeScript)\nProxy refreshes Supabase session cookies  |  Server Components  |  Route handlers  |  Server actions", fs=8.0, fc=PURPLE, ec=PURPLE_E)
    box(ax, 50, 57, 62, 10, "Application services & API  (src/services, src/lib)\nAuth context  |  Booking  |  Availability  |  Tokens  |  Notifications  |  Management  |  Platform", fs=7.8)
    # database
    box(ax, 34, 38, 46, 13, "Supabase\nPostgreSQL database  +  Row Level Security\nAuth (Supabase Auth)  |  RPC functions  |  Audit logs", fs=8.0, fc=GREEN, ec=GREEN_E)
    # integrations right-bottom
    box(ax, 78, 38, 34, 13, "External integrations\nResend + React Email (e-mail)\nTrigger.dev (reminders, expiry)\nVercel hosting", fs=7.8, fc=AMBER, ec=AMBER_E)
    box(ax, 50, 21, 66, 11, "QR verification path:  camera scan (@zxing/browser) or manual reference\nqrcode generation  |  Zod validation  |  React Hook Form  |  Recharts analytics", fs=7.8, fc=LIGHT2, ec=GREY_E)
    box(ax, 50, 7, 80, 8, "Trust boundary: browser uses publishable key under RLS; service-role key server-only", fs=7.8, fc="white", ec=GREY_E)
    for x in (16, 50, 85):
        arrow(ax, x, 83.5, 50 if x != 50 else 50, 78)
    arrow(ax, 50, 66.5, 50, 62.5)
    arrow(ax, 42, 52, 36, 45.5, "RPC / queries")
    arrow(ax, 62, 52, 72, 45.5)
    arrow(ax, 50, 31.5, 50, 27)
    arrow(ax, 50, 15.5, 50, 11.5)
    ax.text(56, 68.5, "HTTPS / RSC / JSON", fontsize=7.2, color=NAVY)
    save(fig, "fig31_architecture.png")

# ---------------------------------------------------------------- Fig 3.1 (corrected)
def fig31():
    fig, ax = canvas(6.5, 104)
    box(ax, 16, 95, 27, 10, "Customer\nbrowser / smartphone")
    box(ax, 50, 95, 27, 10, "Organization staff\nbrowser")
    box(ax, 85, 95, 27, 10, "Platform administrator\nbrowser", fs=7.8)
    box(ax, 50, 78, 84, 13, "Next.js 16 application on Vercel (React 19, TypeScript)\nProxy refreshes session cookies | Server Components\nRoute handlers | Server actions", fs=7.8, fc=PURPLE, ec=PURPLE_E)
    box(ax, 50, 62, 84, 13, "Application services & API (src/services, src/lib)\nAuth context | Booking | Availability | Tokens\nNotifications | Management | Platform", fs=7.8)
    box(ax, 30, 42, 44, 16, "Supabase\nPostgreSQL + Row Level Security\nAuth | RPC functions | Audit logs", fs=7.8, fc=GREEN, ec=GREEN_E)
    box(ax, 76, 42, 40, 16, "External integrations\nResend + React Email (e-mail)\nTrigger.dev (reminders, expiry)", fs=7.6, fc=AMBER, ec=AMBER_E)
    box(ax, 50, 24, 84, 13, "QR path: camera scan (@zxing/browser) or manual reference\nqrcode | Zod | React Hook Form | Recharts", fs=7.8, fc=LIGHT2, ec=GREY_E)
    box(ax, 50, 10, 88, 10, "Trust boundary: browser uses publishable key under RLS;\nservice-role key is server-only", fs=7.6, fc="white", ec=GREY_E)
    for x in (16, 50, 85):
        arrow(ax, x, 89.8, 50, 85.2)
    arrow(ax, 50, 71.3, 50, 69.2)
    arrow(ax, 36, 55.3, 32, 50.8, "RPC / queries", fs=7.0)
    arrow(ax, 64, 55.3, 72, 50.8)
    arrow(ax, 50, 33.8, 50, 31.2)
    arrow(ax, 50, 17.3, 50, 15.8)
    ax.text(83, 72, "HTTPS / RSC / JSON", fontsize=7.0, color=NAVY)
    ax.text(50, 100.5, "Overall system architecture", ha="center", fontsize=9, weight="bold", color=NAVY)
    save(fig, "fig31_architecture.png")

# ---------------------------------------------------------------- Fig 3.2 customer flow
def fig32():
    fig, ax = canvas(6.5, 118)
    mx = 34
    steps = [
        "START", "Register / log in\n(Supabase Auth session)",
        "Browse approved\norganizations", "Select organization\n& branch",
        "Select service", "Select date\n(within booking horizon)",
        "Select available\ntime slot", "Fill required service\nfields (dynamic form)",
        "Confirm booking\n(POST /api/bookings)", "Token allocated +\nQR ticket generated",
        "Confirmation e-mail\n+ reminders scheduled", "END \u2014 attend & scan QR",
    ]
    ys = [108, 99, 90, 81, 72, 63, 54, 45, 36, 27, 18, 9]
    for i, (s, y) in enumerate(zip(steps, ys)):
        fc = GREEN if i in (0, len(steps)-1) else LIGHT
        ec = GREEN_E if i in (0, len(steps)-1) else NAVY
        box(ax, mx, y, 42, 7.2, s, fs=8.0, fc=fc, ec=ec, bold=(i in (0, len(steps)-1)))
        if i < len(steps)-1:
            arrow(ax, mx, y-3.8, mx, ys[i+1]+3.8)
    # validation diamond between fill and confirm
    # failure boxes right
    fails = [
        (81, "Invalid / missing data\n\u2192 422 with field paths;\ncorrect & resubmit"),
        (54, "Slot unavailable /\ncapacity full \u2192 pick\nanother slot"),
        (99, "Unauthenticated release\n\u2192 redirect to /login?setup=1\nor /login?next=..."),
    ]
    for y, t in fails:
        box(ax, 79, y, 36, 8.4, t, fs=7.4, fc=RED, ec=RED_E)
        arrow(ax, mx+21, y, 61, y, style=(0, (4, 2)), color=RED_E)
    ax.text(79, 112, "Failure paths", ha="center", fontsize=8.5, weight="bold", color=RED_E)
    save(fig, "fig32_customer_flow.png")

# ---------------------------------------------------------------- Fig 3.3 org approval
def fig33():
    fig, ax = canvas(6.5, 112)
    mx = 32
    steps = [
        ("START \u2014 organization onboarding", GREEN, GREEN_E),
        ("Create organization\n(PENDING by default)", LIGHT, NAVY),
        ("Trigger: OWNER membership +\nMain branch + weekday hours", LIGHT, NAVY),
        ("Configure services, branches,\nschedules & dynamic fields", LIGHT, NAVY),
    ]
    ys = [102, 92, 82, 72]
    for (s, fc, ec), y in zip(steps, ys):
        box(ax, mx, y, 46, 8, s, fs=8.0, fc=fc, ec=ec)
    for i in range(len(ys)-1):
        arrow(ax, mx, ys[i]-4.2, mx, ys[i+1]+4.2)
    diamond(ax, mx, 60, 44, 13, "Platform setting\nauto_approve ?")
    arrow(ax, mx, 67.8, mx, 66.8)
    box(ax, 80, 60, 32, 9, "Yes \u2192 APPROVED\ndiscoverable & bookable", fs=7.8, fc=GREEN, ec=GREEN_E)
    arrow(ax, mx+22, 60, 64, 60, "yes")
    box(ax, mx, 46, 46, 8, "No \u2192 platform review\n(platform console)", fs=8.0, fc=AMBER, ec=AMBER_E)
    arrow(ax, mx, 53.5, mx, 50.5, "no")
    box(ax, mx-13, 32, 38, 9, "APPROVED\npublic discovery + booking", fs=8.0, fc=GREEN, ec=GREEN_E)
    box(ax, mx+26, 32, 30, 9, "REJECTED\nretained for review trail", fs=8.0, fc=RED, ec=RED_E)
    arrow(ax, mx-6, 42, mx-13, 37)
    arrow(ax, mx+14, 42, mx+26, 37)
    acc = [("SUSPENDED (later)\nno new bookings; data kept", 17)]
    box(ax, 50, 16, 66, 10, "SUSPENDED (platform action): data retained,\ndiscovery / booking closed \u2192 may return to APPROVED", fs=7.6, fc="white", ec=GREY_E)
    arrow(ax, mx-13, 27.5, 38, 20.8)
    arrow(ax, mx+26, 27.5, 62, 20.8)
    ax.text(50, 7, "Status changes only via audited platform RPC  set_organization_status", ha="center", fontsize=7.6, style="italic", color=NAVY)
    save(fig, "fig33_org_approval.png")

# ---------------------------------------------------------------- Fig 3.4 roles
def fig34():
    fig, ax = canvas(6.5, 118)
    box(ax, 26, 108, 44, 11, "PLATFORM ADMINISTRATOR\nprofiles.platform_role = PLATFORM_ADMIN\n(cross-tenant scope)", fs=8.0, fc=PURPLE, ec=PURPLE_E, bold=True)
    chain = [
        ("ORGANIZATION OWNER", "one per organization; owns settings & membership"),
        ("ORGANIZATION ADMIN", "settings, staff roles, platform-inspection access"),
        ("MANAGER", "services, schedules, branches, appointments"),
        ("STAFF", "queue operation, QR scanner, status updates"),
    ]
    ys = [90, 73, 56, 39]
    for (t, sub), y in zip(chain, ys):
        box(ax, 26, y, 48, 12.5, f"{t}\n{sub}", fs=7.8)
    for i in range(len(ys)-1):
        arrow(ax, 26, ys[i]-6.4, 26, ys[i+1]+6.4)
    arrow(ax, 26, 102.5, 26, 96.8)
    box(ax, 78, 73, 38, 16, "CUSTOMER / USER\nseparate customer-facing\naccount category\n(not under org. staff)", fs=8.0, fc=GREEN, ec=GREEN_E)
    box(ax, 78, 39, 38, 16, "Scopes are independent:\nplatform_role \u2260 membership role\nNeither implies the other.", fs=7.6, fc="white", ec=GREY_E)
    line(ax, 50, 90, 59, 81, style=(0, (3, 2)), color=GREY_E)
    ax.text(50, 20, "Role checks enforced in PostgreSQL RLS + SECURITY DEFINER RPCs, not only in the UI.", ha="center", fontsize=7.8, style="italic", color=NAVY)
    save(fig, "fig34_roles.png")

# ---------------------------------------------------------------- Fig 3.5 ER
def fig35():
    fig, ax = canvas(6.5, 192)
    # cols x centers, rows y centers (top to bottom)
    cols = [13, 38, 63, 88]
    rows = [168, 140, 112, 84, 56, 28]
    # table: name -> (col,row, keyfields)
    tables = {
        "profiles": (0,0,"id PK\nplatform_role"),
        "organizations": (1,0,"id PK  owner_id FK\nstatus, slug UQ"),
        "org. members": (2,0,"org_id+user_id UQ\nrole, branch_id"),
        "branches": (3,0,"org_id FK\n(org_id,slug) UQ"),
        "platform_settings": (0,1,"key PK\nvalue"),
        "staff_assignments": (1,1,"org+user+branch UQ\nis_active"),
        "services": (2,1,"org_id, branch_id FK\n(org,slug) UQ"),
        "service_fields": (3,1,"service_id FK\nfield_type, required"),
        "working_hours": (0,2,"org/branch/service FK\nweekday, times"),
        "schedule_exceptions": (1,2,"org/branch/service FK\ndate, type"),
        "availability_slots": (2,2,"service+branch+date UQ\ncapacity, booked"),
        "appointments": (3,2,"org/branch/svc/cust FK\nstatus, responses"),
        "token_sequences": (0,3,"(scope_key,date) PK\nper-service daily"),
        "tokens": (1,3,"appointment_id UQ\ntoken_number"),
        "qr_credentials": (2,3,"reference_hash UQ\nSHA-256, active"),
        "check_in_events": (3,3,"appointment_id FK\nresult, source"),
        "reminder_events": (1,4,"appointment_id FK\nidempotency_key UQ"),
        "notification_events": (2,4,"org/appointment FK\nchannel, status"),
        "audit_logs": (3,4,"org_id nullable FK\nactor, action"),
    }
    def pos(k):
        c, r, _ = tables[k]
        return cols[c], rows[r]
    rels = [
        ("profiles","organizations","1:N owner"),
        ("profiles","org. members","1:N member"),
        ("organizations","branches","1:N"),
        ("organizations","org. members","1:N"),
        ("organizations","services","1:N"),
        ("organizations","working_hours","1:N"),
        ("organizations","schedule_exceptions","1:N"),
        ("organizations","appointments","1:N"),
        ("branches","services","1:N (opt.)"),
        ("services","service_fields","1:N"),
        ("services","availability_slots","1:N"),
        ("services","appointments","1:N"),
        ("appointments","tokens","1:1"),
        ("appointments","qr_credentials","1:N"),
        ("appointments","check_in_events","1:N"),
        ("appointments","reminder_events","1:N"),
        ("organizations","notification_events","1:N"),
        ("organizations","audit_logs","1:N"),
        ("organizations","token_sequences","via service"),
        ("branches","appointments","1:N"),
    ]
    for a, b, lab in rels:
        x1, y1 = pos(a); x2, y2 = pos(b)
        if a == b: continue
        rad = 0.12 if (abs(x2-x1) > 26 and abs(y2-y1) < 5) else 0.0
        arrow(ax, x1, y1, x2, y2, label=lab, fs=5.6, color=BLUE, rad=rad)
    for name, (c, r, keys) in tables.items():
        x, y = cols[c], rows[r]
        fc = LIGHT if r % 2 == 0 else LIGHT2
        if name == "appointments": fc = GREEN
        if name == "organizations": fc = PURPLE
        box(ax, x, y, 23, 19, f"{name}\n{keys}", fs=6.6, fc=fc, ec=NAVY if name not in ("appointments","organizations") else (GREEN_E if name=="appointments" else PURPLE_E), bold=False)
    ax.text(50, 186, "Principal entities and relationships (verified against supabase/migrations 0001\u20130008)", ha="center", fontsize=8.6, weight="bold", color=NAVY)
    ax.text(50, 8, "auth.users 1:1 profiles (trigger).  Every organization-owned row carries org_id.  RLS limits access by membership.", ha="center", fontsize=7.2, style="italic", color=GREY_E)
    save(fig, "fig35_er.png")

# ---------------------------------------------------------------- Fig 3.5 ER (corrected)
def fig35():
    fig, ax = canvas(6.5, 150)
    cols = [12.5, 37.5, 62.5, 87.5]
    rows = [128, 100, 72, 44, 18]
    tables = {
        "profiles": (0,0,"id PK, platform_role"),
        "organizations": (1,0,"id PK, owner_id FK\nstatus, slug UQ"),
        "org. members": (2,0,"org_id+user_id UQ\nrole, branch_id"),
        "branches": (3,0,"org_id FK\n(org,slug) UQ"),
        "platform_settings": (0,1,"key PK, value"),
        "staff_assignments": (1,1,"org+user+branch UQ\nis_active"),
        "services": (2,1,"org/branch FK\n(org,slug) UQ"),
        "service_fields": (3,1,"service_id FK\ntype, required"),
        "working_hours": (0,2,"org/branch/svc FK\nweekday, times"),
        "schedule_exceptions": (1,2,"org/branch/svc FK\ndate, type"),
        "availability_slots": (2,2,"svc+branch+date UQ\ncapacity, booked"),
        "appointments": (3,2,"org/branch/svc/cust FK\nstatus, responses"),
        "token_sequences": (0,3,"(service,date) PK\ndaily counter"),
        "tokens": (1,3,"appointment_id UQ\ntoken_number"),
        "qr_credentials": (2,3,"reference_hash UQ\nSHA-256, active"),
        "check_in_events": (3,3,"appointment_id FK\nresult, source"),
        "reminder_events": (1,4,"appointment_id FK\nidempotency_key UQ"),
        "notification_events": (2,4,"org/appointment FK\nchannel, status"),
        "audit_logs": (3,4,"org_id FK (nullable)\nactor, action"),
    }
    def pos(k):
        c, r, _ = tables[k]
        return cols[c], rows[r]
    rels = [
        ("profiles","organizations","1:N"),
        ("profiles","org. members","1:N"),
        ("organizations","org. members","1:N"),
        ("organizations","branches","1:N"),
        ("organizations","services","1:N"),
        ("organizations","staff_assignments","1:N"),
        ("branches","services","1:N opt."),
        ("branches","appointments","1:N"),
        ("services","service_fields","1:N"),
        ("services","availability_slots","1:N"),
        ("services","appointments","1:N"),
        ("services","token_sequences","1:N"),
        ("organizations","working_hours","1:N"),
        ("organizations","schedule_exceptions","1:N"),
        ("organizations","appointments","1:N"),
        ("organizations","audit_logs","1:N"),
        ("organizations","notification_events","1:N"),
        ("appointments","tokens","1:1"),
        ("appointments","qr_credentials","1:N"),
        ("appointments","check_in_events","1:N"),
        ("appointments","reminder_events","1:N"),
    ]
    bw, bh = 24, 15
    for a, b, lab in rels:
        x1, y1 = pos(a); x2, y2 = pos(b)
        dx, dy = x2-x1, y2-y1
        # trim endpoints to box edges approx
        if abs(dx) >= abs(dy) and dx != 0:
            sx = x1 + (bw/2 + 1) * (1 if dx > 0 else -1); sy = y1
            ex = x2 - (bw/2 + 1) * (1 if dx > 0 else -1); ey = y2
        else:
            sx = x1; sy = y1 - (bh/2 + 1) * (1 if dy > 0 else -1)
            ex = x2; ey = y2 + (bh/2 + 1) * (1 if dy > 0 else -1)
        if abs(dx) >= abs(dy) and dx != 0:
            ly = y1 - 10 if tables[a][1] == 0 else y1 + 10
            arrow(ax, sx, sy, ex, ey, label=lab, fs=6.2, color=BLUE, lx=(sx+ex)/2, ly=ly)
        else:
            arrow(ax, sx, sy, ex, ey, label=lab, fs=6.2, color=BLUE)
    for name, (c, r, keys) in tables.items():
        x, y = cols[c], rows[r]
        fc = LIGHT if r % 2 == 0 else LIGHT2
        ec = NAVY
        if name == "appointments": fc, ec = GREEN, GREEN_E
        if name == "organizations": fc, ec = PURPLE, PURPLE_E
        box(ax, x, y, bw, bh, f"{name}\n{keys}", fs=6.8, fc=fc, ec=ec)
    ax.text(50, 145, "Principal entities and relationships (migrations 0001-0008)", ha="center", fontsize=8.4, weight="bold", color=NAVY)
    ax.text(50, 7, "auth.users 1:1 profiles (trigger). Every organization-owned row carries org_id; RLS gates access.", ha="center", fontsize=7.0, style="italic", color=GREY_E)
    save(fig, "fig35_er.png")

# ---------------------------------------------------------------- Fig 3.6 booking sequence (steps)
def fig36():
    fig, ax = canvas(6.5, 118)
    mx = 36
    steps = [
        ("1  Slot discovery", "get_available_slots: lazy generation from working hours, breaks, exceptions, duration & buffer; horizon checked in org timezone"),
        ("2  Validation", "authenticated session; organization APPROVED; maintenance off; service/branch active; required dynamic fields present"),
        ("3  Atomic reservation", "create_booking locks slot row FOR UPDATE, checks capacity & duplicate active booking, increments booked_count"),
        ("4  Appointment + token", "insert appointment (BOOKED); allocate next number from token_sequences (per service, per day); prefix e.g. TK-014"),
        ("5  QR credential", "opaque tfq_ reference generated; only SHA-256 hash stored in qr_credentials; plaintext returned once"),
        ("6  Post-commit effects", "audit log; confirmation e-mail (best effort); reminder rows + Trigger.dev delayed runs; failures never roll back booking"),
    ]
    ys = [100, 83, 66, 49, 32, 15]
    for (t, sub), y in zip(steps, ys):
        box(ax, mx, y, 44, 13.5, f"{t}\n{sub}", fs=7.4, fc=LIGHT)
        ax.text(mx+24, y, "", fontsize=7)
    for i in range(len(ys)-1):
        arrow(ax, mx, ys[i]-7, mx, ys[i+1]+7)
    notes = ["anon may read slots;\nbooking needs login", "Zod in API +\nre-checked in SQL", "concurrent requests\ncannot oversell", "atomic upsert\non conflict", "hash at rest;\nreissue rotates", "SKIPPED rows if\nprovider absent"]
    for (y, n) in zip(ys, notes):
        box(ax, 82, y, 30, 11, n, fs=7.2, fc=AMBER, ec=AMBER_E)
        arrow(ax, mx+22, y, 67, y, style=(0, (4, 2)), color=AMBER_E)
    ax.text(50, 112, "Booking and token generation \u2014 database transaction is the source of truth", ha="center", fontsize=8.4, weight="bold", color=NAVY)
    save(fig, "fig36_booking.png")

# ---------------------------------------------------------------- Fig 3.7 lifecycle
def fig37():
    fig, ax = canvas(6.5, 112)
    box(ax, 20, 78, 26, 13, "BOOKED\n(booking created)", fs=8.4, fc=GREEN, ec=GREEN_E, bold=True)
    box(ax, 52, 78, 28, 13, "CHECKED_IN\n(first valid scan)", fs=8.4)
    box(ax, 84, 78, 28, 13, "IN_PROGRESS\n(staff starts visit)", fs=8.4)
    box(ax, 84, 42, 28, 13, "COMPLETED\n(terminal)", fs=8.4, fc=LIGHT2, ec=GREY_E)
    box(ax, 52, 42, 28, 13, "CANCELLED\n(terminal)", fs=8.4, fc=RED, ec=RED_E)
    box(ax, 20, 42, 26, 13, "EXPIRED\n(past end + grace)", fs=8.4, fc=AMBER, ec=AMBER_E)
    box(ax, 52, 14, 28, 13, "NO_SHOW\n(terminal)", fs=8.4, fc=LIGHT2, ec=GREY_E)
    box(ax, 20, 14, 26, 13, "RESCHEDULED\n(original closed)", fs=8.4, fc=PURPLE, ec=PURPLE_E)
    arrow(ax, 33, 78, 38, 78, "verify_qr")
    arrow(ax, 66, 78, 70, 78, "staff action")
    arrow(ax, 84, 71.5, 84, 56, "complete")
    arrow(ax, 26, 71.5, 40, 49.5, "cancel")
    arrow(ax, 14, 71.5, 17, 56, "expire_stale /\nlazy on scan")
    arrow(ax, 38, 42, 44, 21, "no-show")
    arrow(ax, 20, 35.5, 20, 21.5, "replaced by\nnew booking")
    arrow(ax, 38, 78, 46, 49, "cancel after\ncheck-in", rad=0.15)
    # fix endpoint of last: from CHECKED_IN bottom to CANCELLED top-right
    ax.text(50, 104, "Token mirrors appointment status; enforced by update_appointment_status", ha="center", fontsize=8.4, weight="bold", color=NAVY)
    ax.text(50, 5, "Terminal states revoke the active QR credential.  Duplicate scan: no state change (DUPLICATE event).", ha="center", fontsize=7.4, style="italic", color=GREY_E)
    save(fig, "fig37_lifecycle.png")


# ---------------------------------------------------------------- Fig 3.7 (corrected v2)
def fig37():
    fig, ax = canvas(6.5, 112)
    bw, bh = 27, 14
    box(ax, 17, 86, bw, bh, "BOOKED\n(booking created)", fs=8.6, fc=GREEN, ec=GREEN_E, bold=True)
    box(ax, 50, 86, bw, bh, "CHECKED_IN\n(first valid scan)", fs=8.6)
    box(ax, 83, 86, bw, bh, "IN_PROGRESS\n(staff starts visit)", fs=8.6)
    box(ax, 17, 50, bw, bh, "EXPIRED\n(past end + grace)", fs=8.6, fc=AMBER, ec=AMBER_E)
    box(ax, 50, 50, bw, bh, "CANCELLED\n(terminal)", fs=8.6, fc=RED, ec=RED_E)
    box(ax, 83, 50, bw, bh, "COMPLETED\n(terminal)", fs=8.6, fc=LIGHT2, ec=GREY_E)
    box(ax, 30, 16, bw, bh, "RESCHEDULED\n(original closed)", fs=8.2, fc=PURPLE, ec=PURPLE_E)
    box(ax, 72, 16, bw, bh, "NO_SHOW\n(terminal)", fs=8.6, fc=LIGHT2, ec=GREY_E)
    # BOOKED -> CHECKED_IN
    arrow(ax, 31, 86, 36, 86, "verify_qr", fs=7.2)
    # CHECKED_IN -> IN_PROGRESS
    arrow(ax, 64, 86, 69, 86, "staff", fs=7.2)
    # IN_PROGRESS -> COMPLETED, CANCELLED (curved left-down)
    arrow(ax, 83, 79, 83, 58, "complete", fs=7.2)
    arrow(ax, 72, 80, 60, 58, "cancel", fs=7.2, rad=0.18)
    # CHECKED_IN -> CANCELLED, NO_SHOW
    arrow(ax, 50, 79, 50, 58, "cancel", fs=7.2)
    arrow(ax, 58, 80, 68, 24, "no-show", fs=7.2, rad=-0.15, lx=67, ly=34)
    # BOOKED -> EXPIRED, CANCELLED, NO_SHOW, RESCHEDULED(dashed)
    arrow(ax, 17, 79, 17, 58, "expire", fs=7.2)
    arrow(ax, 24, 80, 42, 58, "cancel", fs=7.2, rad=0.12)
    arrow(ax, 8, 84, 20, 24, "reschedule", fs=6.8, style=(0, (4, 2)), color=PURPLE_E, rad=0.1, lx=5, ly=30)
    # EXPIRED -> NO_SHOW
    arrow(ax, 31, 46, 60, 24, "no-show", fs=7.2, rad=0.1)
    ax.text(50, 104, "Token mirrors appointment status (update_appointment_status)", ha="center", fontsize=8.4, weight="bold", color=NAVY)
    ax.text(50, 4, "Duplicate scan: DUPLICATE event, no state change. Terminal states revoke active QR.", ha="center", fontsize=7.2, style="italic", color=GREY_E)
    save(fig, "fig37_lifecycle.png")

# ---------------------------------------------------------------- Fig 3.8 QR verify
def fig38():
    fig, ax = canvas(6.5, 120)
    mx = 30
    steps = [
        "Scan QR (camera) or\ntype manual reference",
        "Extract opaque tfq_ reference",
        "SHA-256 hash \u2192 find\nactive credential",
        "Verify organization\n(membership / scope)",
        "Verify branch (if scoped)\n+ appointment status",
        "Verify time window\n(early / grace minutes)",
        "Record check_in_event",
        "STATUS \u2192 CHECKED_IN\nreturn ticket summary",
    ]
    ys = [104, 92, 80, 68, 56, 44, 32, 20]
    for s, y in zip(steps, ys):
        fc = GREEN if "CHECKED_IN" in s and "STATUS" in s else LIGHT
        box(ax, mx, y, 40, 9.4, s, fs=7.8, fc=fc, ec=GREEN_E if fc==GREEN else NAVY)
    for i in range(len(ys)-1):
        arrow(ax, mx, ys[i]-5, mx, ys[i+1]+5)
    fails = [
        (80, "INVALID_QR\nno active credential"),
        (68, "WRONG_ORGANIZATION"),
        (56, "CANCELLED / WRONG_BRANCH\nRESCHEDULED / TERMINAL"),
        (44, "EXPIRED / NOT_OPEN\n(stale token expires lazily)"),
    ]
    box(ax, 80, 104, 36, 9.4, "START \u2014 staff scanner\n/manage/[org]/scanner", fs=7.8, fc=GREEN, ec=GREEN_E)
    for y, t in fails:
        h = 11 if y == 20 else 9.4
        box(ax, 80, y, 36, h, t, fs=7.4, fc=RED, ec=RED_E)
        arrow(ax, mx+20, y, 62, y, style=(0, (4, 2)), color=RED_E)
    arrow(ax, 62, 104, mx+20, 104)
    box(ax, 80, 20, 36, 11, "Already checked in \u2192\nALREADY_CHECKED_IN\n(DUPLICATE event, no change)", fs=7.4, fc=AMBER, ec=AMBER_E)
    arrow(ax, mx+20, 20, 62, 20, style=(0, (4, 2)), color=AMBER_E)
    ax.text(50, 8, "verify_qr returns structured JSON; expected failures do not raise exceptions.", ha="center", fontsize=7.4, style="italic", color=GREY_E)
    save(fig, "fig38_qr_verify.png")

# ---------------------------------------------------------------- Fig 3.9 sequence
def fig39():
    fig, ax = canvas(6.5, 124)
    lanes = [("Customer", 9), ("Next.js API", 28), ("PostgreSQL\nRPC / RLS", 48), ("Notification\nservice", 69), ("Resend /\nTrigger.dev", 90)]
    top, bot = 104, 14
    for name, x in lanes:
        box(ax, x, 112, 16, 11, name, fs=7.2, bold=True)
        line(ax, x, top, x, bot, color=GREY_E, style=(0, (4, 3)))
    msgs = [
        (98, 9, 28, "1 POST /api/bookings"),
        (90, 28, 48, "2 rpc create_booking (atomic)"),
        (82, 48, 28, "3 appointment + token + QR hash"),
        (74, 28, 69, "4 booking confirmed \u2192 send e-mail"),
        (66, 69, 90, "5 Resend deliver (React Email)"),
        (58, 69, 48, "6 write notification_events row"),
        (50, 28, 69, "7 create reminder_events (idempotency)"),
        (42, 69, 90, "8 Trigger.dev delayed runs"),
        (34, 90, 69, "9 re-check row + status, then send"),
        (26, 69, 90, "10 reminder e-mail (once)"),
        (18, 69, 48, "11 record result; no duplicate send"),
    ]
    for y, x1, x2, lab in msgs:
        dashed = y in (34,)
        arrow(ax, x1, y, x2, y, style=(0, (4, 2)) if dashed else "-", rad=0)
        # label at midpoint, offset up
        mxp = (x1+x2)/2
        ax.text(mxp, y+2.6, lab, ha="center", va="bottom", fontsize=6.8, color=NAVY,
                bbox=dict(fc="white", ec="none", pad=0.7))
    ax.text(50, 6, "Cancellation/reschedule cancels pending reminders (best-effort Trigger.dev cancel).", ha="center", fontsize=7.4, style="italic", color=GREY_E)
    save(fig, "fig39_notifications.png")

# ---------------------------------------------------------------- Fig 3.10 deployment
def fig310():
    fig, ax = canvas(6.5, 118)
    box(ax, 50, 88, 74, 13, "Users \u2014 browsers & smartphones (HTTPS)\nCustomer  |  Organization staff  |  Platform administrator", fs=8.0, fc=LIGHT2, ec=GREY_E)
    box(ax, 50, 66, 74, 15, "Vercel \u2014 Next.js 16 application (single deployment)\nProxy (session refresh)  |  Server Components  |  Route handlers  |  Server actions", fs=8.0, fc=PURPLE, ec=PURPLE_E)
    box(ax, 24, 38, 40, 18, "Supabase\nAuth + PostgreSQL + RLS\nRPCs, triggers, audit logs", fs=8.0, fc=GREEN, ec=GREEN_E)
    box(ax, 62, 44, 34, 10, "Resend + React Email\ntransactional e-mail", fs=7.8, fc=AMBER, ec=AMBER_E)
    box(ax, 62, 29, 34, 10, "Trigger.dev\nreminders + 5-min expiry cron", fs=7.8, fc=AMBER, ec=AMBER_E)
    box(ax, 50, 10, 84, 10, "Environment: NEXT_PUBLIC_SUPABASE_URL / publishable key (browser)  |  service-role, Resend & Trigger secrets (server only)", fs=7.2, fc="white", ec=GREY_E)
    arrow(ax, 50, 81.5, 50, 74.5)
    arrow(ax, 38, 58.5, 28, 48)
    arrow(ax, 58, 58.5, 62, 50)
    arrow(ax, 50, 58.5, 60, 35)
    arrow(ax, 24, 29, 40, 16)
    arrow(ax, 50, 23.5, 50, 15.5)
    ax.text(50, 108, "Production topology (tokenassistant.vercel.app)", ha="center", fontsize=8.6, weight="bold", color=NAVY)
    save(fig, "fig310_deployment.png")


# ---------------------------------------------------------------- Fig 3.6 (corrected v2)
def fig36():
    fig, ax = canvas(6.5, 120)
    mx = 34
    steps = [
        ("1  Slot discovery", "get_available_slots: lazy generation from\nworking hours, breaks, exceptions,\nduration & buffer; horizon in org timezone"),
        ("2  Validation", "authenticated session; organization\nAPPROVED; maintenance off; service /\nbranch active; required fields present"),
        ("3  Atomic reservation", "create_booking locks slot FOR UPDATE,\nchecks capacity & duplicates,\nincrements booked_count"),
        ("4  Appointment + token", "insert appointment (BOOKED); next\nnumber from token_sequences\n(per service, per day), e.g. TK-014"),
        ("5  QR credential", "opaque tfq_ reference generated;\nonly SHA-256 hash stored;\nplaintext returned once"),
        ("6  Post-commit effects", "audit log; confirmation e-mail\n(best effort); reminder rows +\nTrigger.dev delayed runs"),
    ]
    ys = [102, 85, 68, 51, 34, 17]
    for (t, sub), y in zip(steps, ys):
        box(ax, mx, y, 46, 14.5, f"{t}\n{sub}", fs=7.4, fc=LIGHT)
    for i in range(len(ys)-1):
        arrow(ax, mx, ys[i]-7.5, mx, ys[i+1]+7.5)
    notes = ["anon may read slots;\nbooking needs login", "Zod in API +\nre-checked in SQL", "concurrent requests\ncannot oversell", "atomic upsert\non conflict do update", "hash at rest;\nreissue rotates", "SKIPPED rows if\nprovider absent"]
    for (y, n) in zip(ys, notes):
        box(ax, 81, y, 32, 11, n, fs=7.2, fc=AMBER, ec=AMBER_E)
        arrow(ax, mx+23, y, 65, y, style=(0, (4, 2)), color=AMBER_E)
    ax.text(50, 114, "Booking and token generation \u2014 database transaction is source of truth", ha="center", fontsize=8.2, weight="bold", color=NAVY)
    save(fig, "fig36_booking.png")

# ---------------------------------------------------------------- Fig 3.10 (corrected v2)
def fig310():
    fig, ax = canvas(6.5, 104)
    box(ax, 50, 92, 80, 12, "Users \u2014 browsers & smartphones (HTTPS)\nCustomer | Organization staff | Platform administrator", fs=7.8, fc=LIGHT2, ec=GREY_E)
    box(ax, 50, 74, 80, 14, "Vercel \u2014 Next.js 16 application (single deployment)\nProxy | Server Components | Route handlers | Server actions", fs=7.8, fc=PURPLE, ec=PURPLE_E)
    box(ax, 28, 50, 44, 20, "Supabase\nAuth + PostgreSQL + RLS\nRPCs, triggers, audit logs", fs=8.0, fc=GREEN, ec=GREEN_E)
    box(ax, 74, 56, 40, 11, "Resend + React Email\ntransactional e-mail", fs=7.8, fc=AMBER, ec=AMBER_E)
    box(ax, 74, 42, 40, 11, "Trigger.dev\nreminders + expiry cron (5 min)", fs=7.8, fc=AMBER, ec=AMBER_E)
    box(ax, 50, 20, 88, 12, "Environment: publishable keys in browser (RLS applies);\nservice-role, Resend & Trigger secrets server-only", fs=7.4, fc="white", ec=GREY_E)
    box(ax, 50, 6, 88, 7, "Production: tokenassistant.vercel.app", fs=7.6, fc="white", ec=GREY_E)
    arrow(ax, 50, 85.8, 50, 81.8)
    arrow(ax, 36, 67, 30, 61)
    arrow(ax, 62, 68, 70, 63)
    arrow(ax, 58, 67, 66, 48.5)
    arrow(ax, 54, 42, 50, 47)
    arrow(ax, 38, 40, 44, 27)
    arrow(ax, 62, 36, 58, 27)
    ax.text(50, 101, "Deployment architecture", ha="center", fontsize=8.8, weight="bold", color=NAVY)
    save(fig, "fig310_deployment.png")

if __name__ == "__main__":
    fig31(); fig32(); fig33(); fig34(); fig35(); fig36(); fig37(); fig38(); fig39(); fig310()
    print("done")
