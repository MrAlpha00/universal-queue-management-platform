# -*- coding: utf-8 -*-
"""Build TokenFlow VTU project report DOCX."""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from content import ABSTRACT_PARAS, CHAPTERS, APPENDIX_SECTIONS
from docx import Document
from docx.shared import Pt, Inches, RGBColor, Emu
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn, nsdecls
from docx.oxml import parse_xml
from PIL import Image

BASE = os.path.dirname(os.path.abspath(__file__))
FIGDIR = os.path.join(BASE, "figures")
OUT = os.path.join(BASE, "..", "TokenFlow_Universal_Token_Management_System_Project_Report.docx")

NAVY = RGBColor(0x1F, 0x38, 0x64)
GREY = RGBColor(0x59, 0x59, 0x59)

# ---------------- trimmer ----------------
BUDGETS = {1: 555, 2: 720, 3: 750, 4: 535, 5: 1470, 6: 735, 7: 672}
def sentences(text):
    parts = re.split(r'(?<=[.!?])\s+(?=[A-Z0-9“"])', text)
    return [p.strip() for p in parts if p.strip()]
def trim_paras(paras, budget):
    out, used = [], 0
    skipped = []
    done = False
    for p in paras:
        if done: break
        sents = sentences(p)
        cur = []
        for s in sents:
            if used >= budget:
                done = True; break
            w = len(s.split())
            if used + w <= budget + 12:
                cur.append(s); used += w
            else:
                skipped.append(s)
        if cur:
            out.append(" ".join(cur))
        if used >= budget:
            done = True
    if used < budget * 0.82 and skipped:
        fill = []
        for s in skipped:
            if used >= budget * 0.9: break
            fill.append(s); used += len(s.split())
        if fill:
            if out: out[-1] = out[-1] + " " + " ".join(fill)
            else: out.append(" ".join(fill))
    return out, used
def trimmed_chapter(chnum, sections):
    total = BUDGETS[chnum]
    n = len(sections)
    base = total // n
    rem = total - base * n
    result = []
    for i, (no, title, paras) in enumerate(sections):
        b = base + (1 if i < rem else 0)
        tp, used = trim_paras(paras, b)
        result.append((no, title, tp, used))
    return result

# ---------------- toc pages ----------------
TOC_FILE = os.path.join(BASE, "toc_pages.json")
defaults = {
    "ch": {"1":1,"2":5,"3":9,"4":13,"5":16,"6":23,"7":27,"REF":29,"APP":31},
    "fig": {"3.1":9,"3.2":10,"3.3":11,"3.4":11,"3.5":12,"3.6":13,"3.7":20,"3.8":19,"3.9":21,"3.10":22,
            "5.1":17,"5.2":17,"5.3":18,"5.4":18,"5.5":18,"5.6":19,"5.7":20,"5.8":20,"5.9":20,"5.10":21,"5.11":22,"5.12":22},
    "tab": {"1.1":2,"1.2":3,"1.3":4,"2.1":7,"4.1":13,"4.2":13,"4.3":14,"4.4":14,"4.5":15,"4.6":15,"4.7":16,
            "5.1":18,"5.2":19,"5.3":20,"5.4":21,"5.5":22,"5.6":23,"6.1":25,"6.2":28},
    "sec": {},
}
if os.path.exists(TOC_FILE):
    try:
        defaults.update(json.load(open(TOC_FILE, encoding="utf-8")))
    except Exception:
        pass

# ---------------- helpers ----------------
def set_cell_shading(cell, color_hex):
    cell._tc.get_or_add_tcPr().append(parse_xml(f'<w:shd {nsdecls("w")} w:fill="{color_hex}"/>'))
def set_table_borders(table, val="single", sz="6", color="808080"):
    tbl = table._tbl
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        + "".join(f'<w:{e} w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/>' for e in ("top","left","bottom","right","insideH","insideV"))
        + "</w:tblBorders>")
    tbl.tblPr.append(borders)
def no_borders(table):
    tbl = table._tbl
    borders = parse_xml(f'<w:tblBorders {nsdecls("w")}>' + "".join(f'<w:{e} w:val="nil" w:sz="0" w:space="0" w:color="auto"/>' for e in ("top","left","bottom","right","insideH","insideV")) + "</w:tblBorders>")
    tbl.tblPr.append(borders)
def set_repeat_header(row):
    trPr = row._tr.get_or_add_trPr()
    trPr.append(parse_xml(f'<w:tblHeader {nsdecls("w")} w:val="true"/>'))
def set_row_keep(row):
    trPr = row._tr.get_or_add_trPr()
    trPr.append(parse_xml(f'<w:cantSplit {nsdecls("w")} w:val="true"/>'))
def para(doc, text, style="Normal", align=None, bold=False, size=None, italic=False, caps=False, space_after=None, space_before=None, keep_next=False, color=None):
    p = doc.add_paragraph(style=style)
    if align is not None: p.alignment = align
    pf = p.paragraph_format
    if space_after is not None: pf.space_after = Pt(space_after)
    if space_before is not None: pf.space_before = Pt(space_before)
    pf.keep_with_next = keep_next
    pf.widow_control = True
    r = p.add_run(text)
    r.bold = bold; r.italic = italic
    if size: r.font.size = Pt(size)
    if caps: r.font.all_caps = True
    if color: r.font.color.rgb = color
    return p
def rich_para(doc, runs_spec, style="Normal", align=None, space_after=6, keep_next=False):
    p = doc.add_paragraph(style=style)
    if align is not None: p.alignment = align
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.keep_with_next = keep_next
    p.paragraph_format.widow_control = True
    for text, kw in runs_spec:
        r = p.add_run(text)
        for k, v in kw.items():
            if k == "size": r.font.size = Pt(v)
            elif k == "color": r.font.color.rgb = v
            elif k == "caps": r.font.all_caps = True
            else: setattr(r, k, v)
    return p
def add_page_field(paragraph, fmt=None):
    def _run(el=None, text=None):
        r = paragraph.add_run(text or "")
        r.font.name = "Times New Roman"; r.font.size = Pt(11)
        if el is not None: r._r.append(el)
        return r
    _run(parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="begin"/>'))
    instr = f' PAGE {("\\* "+fmt) if fmt else ""} '
    _run(parse_xml(f'<w:instrText {nsdecls("w")} xml:space="preserve">{instr}</w:instrText>'))
    _run(parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="separate"/>'))
    _run(text="1")
    _run(parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="end"/>'))
def set_pgnum(section, start, fmt):
    sectPr = section._sectPr
    pg = parse_xml(f'<w:pgNumType {nsdecls("w")} w:start="{start}" w:fmt="{fmt}"/>')
    sectPr.append(pg)

def add_caption_table(doc, number_label, headers, rows, widths=None, fontsize=10, header_shade="D9E2F3"):
    cap = para(doc, number_label, style="TableCaption", align=WD_ALIGN_PARAGRAPH.CENTER, keep_next=True)
    cap.paragraph_format.space_before = Pt(8); cap.paragraph_format.space_after = Pt(4)
    t = doc.add_table(rows=1, cols=len(headers))
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    total = 6.5
    if widths is None: widths = [total / len(headers)] * len(headers)
    for i, w in enumerate(widths): t.columns[i].width = Inches(w)
    hdr = t.rows[0]
    set_repeat_header(hdr)
    for i, h in enumerate(headers):
        c = hdr.cells[i]
        c.text = ""
        p = c.paragraphs[0]; p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_after = Pt(0.5); p.paragraph_format.space_before = Pt(0.5)
        r = p.add_run(h); r.bold = True; r.font.size = Pt(fontsize); r.font.name = "Times New Roman"
        set_cell_shading(c, header_shade)
    for ri, row in enumerate(rows):
        _r = t.add_row(); set_row_keep(_r)
        cells = _r.cells
        for i, val in enumerate(row):
            c = cells[i]; c.text = ""
            p = c.paragraphs[0]
            p.paragraph_format.space_after = Pt(0.5); p.paragraph_format.space_before = Pt(0.5)
            p.paragraph_format.line_spacing = 1.0
            r = p.add_run(str(val)); r.font.size = Pt(fontsize); r.font.name = "Times New Roman"
            if ri % 2 == 1: set_cell_shading(c, "F2F6FC")
    set_table_borders(t)
    doc.add_paragraph().paragraph_format.space_after = Pt(2)
    return t

def add_figure(doc, image_name, caption, width_in):
    path = os.path.join(FIGDIR, image_name)
    with Image.open(path) as im:
        handled = im.size[1] / im.size[0]
    p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(6); p.paragraph_format.space_after = Pt(2)
    p.paragraph_format.keep_with_next = True
    run = p.add_run()
    run.add_picture(path, width=Inches(width_in))
    cap = para(doc, caption, style="Caption", align=WD_ALIGN_PARAGRAPH.CENTER, keep_next=False)
    cap.paragraph_format.space_after = Pt(8)
    return handled

def add_placeholder(doc, figno, title, route, guidance):
    t = doc.add_table(rows=1, cols=1)
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    t.columns[0].width = Inches(6.3)
    cell = t.cell(0, 0)
    cell.width = Inches(6.3)
    tr = t.rows[0]._tr
    trPr = tr.get_or_add_trPr()
    trPr.append(parse_xml(f'<w:trHeight {nsdecls("w")} w:val="{int(0.72*1440)}" w:hRule="atLeast"/>'))
    cell.text = ""
    p = cell.paragraphs[0]; p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(8); p.paragraph_format.space_after = Pt(2)
    r = p.add_run("SCREENSHOT TO BE INSERTED"); r.bold = True; r.font.size = Pt(11); r.font.color.rgb = NAVY; r.font.name = "Times New Roman"
    p2 = cell.add_paragraph(); p2.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p2.paragraph_format.space_after = Pt(1)
    r = p2.add_run(route); r.font.size = Pt(10); r.font.name = "Times New Roman"
    p3 = cell.add_paragraph(); p3.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p3.paragraph_format.space_after = Pt(8)
    r = p3.add_run(guidance); r.italic = True; r.font.size = Pt(9); r.font.color.rgb = GREY; r.font.name = "Times New Roman"
    set_cell_shading(cell, "F2F2F2")
    set_table_borders(t, val="single", sz="8", color="808080")
    cap = para(doc, f"Figure {figno}: {title}", style="Caption", align=WD_ALIGN_PARAGRAPH.CENTER)
    cap.paragraph_format.space_before = Pt(3); cap.paragraph_format.space_after = Pt(6)

STUDENTS = [("NAYANA G", "1GG23EC031"), ("SHRUTHI H", "1GG23EC050"), ("POORNIMA V", "1GG23EC036"), ("PREM STANDLY", "1GG23EC038")]

# ---------------- tables data ----------------
TABLES = {
 ("1","1.5"): ("Table 1.1: Project objectives and their evidence", ["Objective", "Evidence of fulfilment"], [
   ["Multi-organization publishing", "Organization registration and approval lifecycle (Table 5.1), with services and branches managed entirely as data under platform governance"],
   ["Customer booking without a visit", "Guided booking flow at /book/[slug] with slot discovery and atomic capacity reservation (Sections 5.4 and 5.8) without visiting the premises in person"],
   ["One token and one QR ticket per booking", "One tokens row plus a single active qr_credentials row, both created inside the booking transaction"],
   ["Single-use, tenant-scoped check-in", "verify_qr organization, branch, status and time-window checks; a duplicate scan returns ALREADY_CHECKED_IN without changing state"],
   ["Auditable governance", "Complete audit_logs entries for privileged actions and a platform console whose every mutation uses audited RPCs"],
 ], [2.2, 4.3]),
 ("1","1.7"): ("Table 1.2: Comparison of existing (manual) and proposed systems", ["Aspect", "Existing system", "TokenFlow (proposed)"], [
   ["Availability knowledge", "Known only by visiting or telephoning; changes unrecorded", "Published available slots with remaining capacity, generated lazily for the requested date"],
   ["Booking promise", "Verbal or paper; same capacity can be promised twice", "Locked database transaction; capacity cannot be oversold"],
   ["Order of service", "Handwritten token; disputes unresolvable", "Per-service daily token number bound to the appointment record and check-in events"],
   ["Arrival evidence", "Register entry, amendable and often absent", "Append-only check_in_events recording scan source, result and the scanning staff member"],
   ["Reminders", "None, or manual telephone calls", "Idempotent e-mail reminders at organization-configured offsets with every delivery logged"],
   ["Scale", "Each branch repeats registers and reconciliation", "One shared multi-tenant platform where a new organization is configured entirely as data"],
 ], [1.3, 2.6, 2.6]),
 ("1","1.9"): ("Table 1.3: Advantages of the proposed system by beneficiary", ["Beneficiary", "Advantage"], [
   ["Citizens / customers", "See live availability before travelling, hold a queue place by booking, and carry the ticket on their phone"],
   ["Front-office staff", "One live view of bookings, arrivals and service state, with no paper registers to reconcile"],
   ["Organization managers", "Comparable branch and service records showing peak periods, volumes and no-show patterns from recorded events"],
   ["Platform operator", "Audited organization approval, suspension and role governance, with tenant data isolated by Row Level Security"],
 ], [1.9, 4.6]),
 ("2","2.7"): ("Table 2.1: Comparative study of reviewed approaches and relevance to TokenFlow", ["Author / year", "Approach", "Principal findings", "Relevance to TokenFlow"], [
   ["Bailey (1952) [1]", "Queueing-theoretic analysis of appointment rules versus walk-in arrivals", "Waiting time and provider idle time depend jointly on arrival variability and service-time variability", "Explicit slot capacity with recorded check-in events as operational evidence"],
   ["Cayirli & Veral (2003) [2]", "Review and taxonomy of outpatient scheduling", "Design choices span booking horizon, slot templates, patient mix and conflicting performance measures such as waiting, utilization, access and overtime", "Booking horizon, slot capacity and cancellation policy treated as organization configuration"],
   ["Cayirli et al. (2006) [3]", "Structured design of ambulatory scheduling systems", "Balanced scheduling systems outperform single-metric optimization in practice", "Slot templates encoded directly as lazy slot generation"],
   ["Gupta & Denton (2008) [4]", "Review of healthcare appointment challenges", "Stochastic service times, heterogeneous patients and no-shows are intrinsic challenges", "Records actual arrivals and check-in times instead of claiming predictive scheduling accuracy"],
   ["Zeng et al. (2009) [5]", "Overbooking models with heterogeneous patient no-show probabilities", "Deliberate overbooking can be rational and beneficial when patient absence is predictable in advance, provided absence risk can be estimated per patient group", "Per-slot capacity as organizational policy"],
   ["Car et al. (2008) [6]", "Cochrane review of mobile reminders", "Mobile reminders improve attendance compared with no reminder", "E-mail reminders sent at organization-configured offsets, idempotent and fully delivery-logged"],
 ], [1.25, 1.75, 1.85, 1.65]),
 ("4","4.1"): ("Table 4.1: Hardware requirements", ["Actor / use", "Minimum", "Recommended"], [
   ["Development workstation", "Laptop or desktop capable of running Node.js 22 with a modern browser", "8 GB+ RAM; second terminal for Trigger.dev local runtime"],
   ["Customer device", "Smartphone or computer with current browser and internet", "Smartphone for displaying the QR ticket at the venue"],
   ["Staff scanning device", "Browser device; camera optional", "Smartphone camera on HTTPS for one-tap scanning"],
   ["Production hosting", "None operated by the project (managed services)", "Vercel + Supabase + Trigger.dev managed tiers"],
 ], [1.6, 2.45, 2.45]),
 ("4","4.2"): ("Table 4.2: Software stack (versions from package.json)", ["Layer", "Technology", "Version / note"], [
   ["Framework", "Next.js (App Router, proxy convention)", "16.4.6"],
   ["UI library", "React + TypeScript (strict)", "React 19.3.1; TypeScript 5.9.3 strict mode"],
   ["Styling / UI", "Tailwind CSS v4, Radix UI, Motion, Lucide", "Tailwind CSS 4.3.5 with design tokens"],
   ["Data & auth", "Supabase PostgreSQL, Supabase Auth, @supabase/ssr, RLS", "supabase-js 2.119.2; ssr 0.12.7"],
   ["E-mail", "Resend + React Email", "resend 6.39.0; React Email components 1.0.12"],
   ["Background jobs", "Trigger.dev SDK", "4.8.6"],
   ["QR", "qrcode generation; @zxing/browser scanning", "qrcode 1.5.4; ZXing browser 0.2.1"],
   ["Forms / validation / charts", "React Hook Form, Zod, Recharts, date-fns(-tz)", "7.92.0; 4.6.7; 3.11.0; 4.4.0/3.2.0"],
   ["Testing / hosting", "Vitest, Playwright; Vercel", "Vitest 5.1.1 with Testing Library; Playwright 1.65.1"],
 ], [1.7, 2.9, 1.], 9.5),
 ("4","4.3"): ("Table 4.3: Principal functional requirements", ["ID", "Requirement (summary)", "Primary actor"], [
   ["FR-1", "Discover only approved organizations with branches and bookable services", "Customer / anonymous"],
   ["FR-2", "Book a slot answering dynamic fields; receive exactly one token and QR ticket", "Customer"],
   ["FR-3", "Cancel within policy; reschedule by replacement booking retaining the original on failure", "Customer / staff override"],
   ["FR-4", "Configure services, dynamic fields, branches, working hours, breaks and exceptions", "Owner/Admin/Manager"],
   ["FR-5", "Operate appointments, live queue, QR scanner and tokens", "Staff and above"],
   ["FR-6", "Review notification delivery, analytics and audit history", "Manager and above"],
   ["FR-7", "Approve, reject and suspend organizations with audited notes", "Platform administrator"],
   ["FR-8", "Manage user platform roles and govern the four platform settings", "Platform administrator"],
 ], [0.7, 4.1, 1.7]),
 ("4","4.4"): ("Table 4.4: Non-functional requirements and design responses", ["Category", "Requirement", "Design response"], [
   ["Correctness", "No overselling, duplicate tokens or double check-in under concurrency", "Locks, atomic upserts, unique constraints"],
   ["Security", "Tenant data invisible across organizations; QR not guessable or replayable", "RLS on all tables; hashed QR credentials; audited SECURITY DEFINER RPCs"],
   ["Graceful degradation", "Missing providers must not corrupt bookings", "SKIPPED notification rows; persisted reminder rows; lazy token expiry"],
   ["Usability", "Explainable refusals with reasons; honest empty states everywhere; field-level validation errors", "Typed 422 responses; result cards; explicit setup guidance instead of crashes"],
   ["Maintainability", "Variation by configuration, not schema change", "Dynamic fields and settings JSONB; governed platform keys; forward-only migrations"],
   ["Observability", "Every privileged act and delivery attempt reconstructable", "audit_logs, notification_events, reminder_events, check_in_events"],
 ], [1.35, 2.5, 2.6], 9.5),
 ("4","4.5"): ("Table 4.5: Roles and permissions matrix (enforced in the database)", ["Capability", "Owner/Admin", "Manager", "Staff", "Customer", "Platform admin"], [
   ["Organization settings & staff roles", "Yes", "No", "No", "No", "Inspect / audited controls"],
   ["Services, schedules, branches", "Yes", "Yes", "No", "Read published", "Inspect"],
   ["Appointments: cancel / reschedule", "Yes", "Yes (override)", "Status only", "Within policy", "Inspect"],
   ["Queue & QR scanner", "Yes", "Yes", "Yes", "Present ticket", "Inspect"],
   ["Analytics, notifications, audit", "Yes", "Yes", "No", "Own only", "Platform-wide"],
   ["Platform console & approvals", "No", "No", "No", "No", "Yes (audited)"],
 ], [2.0, 1.05, 1.05, 0.85, 1.0, 1.05]),
 ("4","4.6"): ("Table 4.6: Database requirements and where each is satisfied", ["Requirement", "Satisfied by"], [
   ["Schema of 19 principal tables with org_id tenancy", "Migration 0001 (enums, tables, indexes, triggers)"],
   ["Booking, QR, scheduling and platform RPCs", "Migrations 0002, 0004, 0005; policy enforcement in 0007"],
   ["RLS on every public table; hardened function grants", "Migrations 0003 (policies) and 0006 (grants)"],
   ["Dynamics without schema change", "service_fields rows, organizations.settings JSONB and governed platform_settings keys"],
 ], [3.1, 3.4]),
 ("4","4.8"): ("Table 4.7: External integrations and behaviour when absent", ["Service", "Purpose", "If not configured"], [
   ["Supabase (required)", "Auth, PostgreSQL, RLS, RPCs", "Public pages still render; protected routes redirect with setup guidance"],
   ["Resend + React Email", "Booking confirmation, reminder, cancellation and status e-mail", "Deliveries recorded SKIPPED; bookings unaffected"],
   ["Trigger.dev", "Delayed reminder tasks and the five-minute token expiry cron", "Reminder rows persist; no delayed runs/cron; lazy expiry at scan"],
   ["Vercel", "Stateless Next.js hosting", "Application unreachable; see the deployment guide in Section 5.18 and docs/deployment.md"],
 ], [1.5, 2.5, 2.5]),
 ("5","5.5"): ("Table 5.1: Organization approval lifecycle", ["Transition", "Actor / condition", "Effect"], [
   ["(creation) -> PENDING", "Applicant (registration open)", "Configurable by its members; not publicly discoverable; booking refused"],
   ["(creation) -> APPROVED", "auto_approve_organizations = true", "Immediately publicly discoverable and bookable"],
   ["PENDING -> APPROVED", "Platform administrator via set_organization_status", "Approval metadata, approver identity and audit entry written"],
   ["PENDING -> REJECTED", "Platform administrator with note", "Record retained for the platform review trail"],
   ["APPROVED -> SUSPENDED", "Platform administrator", "All data retained; discovery and new bookings closed"],
   ["SUSPENDED -> APPROVED", "Platform administrator", "Public discovery and booking are restored"],
 ], [1.9, 2.2, 2.4]),
 ("5","5.8"): ("Table 5.2: Major API endpoints", ["Endpoint", "Method", "Purpose", "Authorization"], [
   ["/api/organizations", "POST", "Create organization (pending approval)", "Authenticated; registration gate in DB"],
   ["/api/organizations/[slug]/availability", "GET", "Public available-slot discovery for a requested date and branch", "anon / authenticated (approved orgs)"],
   ["/api/bookings", "POST", "Create a booking and issue its token and QR reference", "Authenticated customer"],
   ["/api/bookings/[id]/cancel", "POST", "Cancel a booking (policy-checked)", "Owning customer; staff override"],
   ["/api/bookings/[id]/reschedule", "POST", "Replace booking at a new slot", "Owning customer / manager+"],
   ["/api/tokens/verify", "POST", "Staff QR token verification, manual reference entry and check-in", "Organization member (staff+)"],
   ["/api/tokens/[id]/reissue", "POST", "Rotate the active QR credential", "Owning customer / staff variant"],
   ["/api/schedules/generate", "POST", "Generate slots for a service range", "Manager+ or platform admin"],
 ], [2.2, 0.75, 2.1, 1.45]),
 ("5","5.10"): ("Table 5.3: Token and QR credential lifecycle", ["Event", "Token row", "QR credential"], [
   ["Booking confirmed", "Created in BOOKED state with its allocated daily number", "One active credential (hash only)"],
   ["Ticket page opened", "Unchanged", "Reissue rotates: old revoked, new active"],
   ["First valid scan", "BOOKED -> CHECKED_IN", "Remains the checked-in credential; event recorded"],
   ["Repeat scan", "Unchanged", "DUPLICATE event; no state change"],
   ["Cancel / reschedule / complete / expire / no-show", "Status mirrors appointment", "Active credential revoked"],
 ], [2.0, 2.2, 2.3]),
 ("5","5.12"): ("Table 5.4: Appointment status transitions (update_appointment_status)", ["From", "Allowed transitions", "Notes"], [
   ["BOOKED", "CANCELLED, EXPIRED, NO_SHOW", "RESCHEDULED via reschedule_booking, which closes the original booking"],
   ["CHECKED_IN", "IN_PROGRESS, CANCELLED, NO_SHOW", "Entered only by the first valid verify_qr"],
   ["IN_PROGRESS", "COMPLETED, CANCELLED", "Staff-operated live queue"],
   ["EXPIRED", "NO_SHOW", "Reached by sweep or lazily at scan"],
   ["COMPLETED, CANCELLED, RESCHEDULED, NO_SHOW", "None (terminal)", "Active QR credential revoked on entry"],
 ], [1.8, 2.2, 2.5]),
 ("5","5.16"): ("Table 5.5: Database tables and purposes", ["Table", "Purpose and key relationships"], [
   ["profiles", "One row per authenticated user with platform_role; created by trigger on sign-up"],
   ["organizations", "Tenant root carrying slug, timezone, lifecycle status and booking settings"],
   ["branches", "Organization branch locations; a main branch is seeded automatically"],
   ["organization_members", "Membership; role + optional branch scope"],
   ["staff_assignments", "Optional branch staffing record"],
   ["services", "Bookable offerings with duration, buffer, capacity and cancellation policy"],
   ["service_fields", "Dynamic per-service booking questions"],
   ["working_hours", "Recurring weekly working hours; the most specific scope wins"],
   ["schedule_exceptions", "Closed/holiday/special dates; precedence applied"],
   ["availability_slots", "Materialized slots; RPC-only, row-locked"],
   ["appointments", "Bookings with local and timezone-aware times, dynamic responses and lifecycle timestamps"],
   ["tokens", "Exactly one token per appointment with its daily token number"],
   ["token_sequences", "Atomic per-service daily counter"],
   ["qr_credentials", "SHA-256 reference hashes; one active credential per appointment"],
   ["check_in_events", "Append-only QR scan and check-in history"],
   ["reminder_events", "Scheduled reminder rows with unique idempotency keys"],
   ["notification_events", "Every e-mail delivery attempt and its recorded outcome"],
   ["audit_logs", "Append-only privileged-action audit trail"],
   ["platform_settings", "The four governed global platform keys"],
 ], [1.85, 4.65],),
 ("5","5.17"): ("Table 5.6: Security layers and controls", ["Layer", "Controls"], [
   ["Edge / proxy", "Security headers (nosniff, DENY framing, camera-only permissions); whole-segment route gating with session refresh"],
   ["Application", "Zod validation at every handler (422 field paths); sanitized error envelope; request-scoped RLS client; safe post-login redirects"],
   ["Database", "RLS on all tables; SECURITY DEFINER RPCs re-checking authorization; explicit EXECUTE grants (migration 0006); protective triggers"],
   ["Credentials", "Opaque QR references, SHA-256 at rest, single active credential, tenant+branch+status+window checks, duplicate rejection"],
   ["Secrets / operations", "Server-only service-role, Resend and Trigger keys; edge rate limiting and backup restore as operator duties"],
 ], [1.5, 5.0]),
 ("6","6.10"): ("Table 6.1: Test cases and recorded outcomes", ["Test ID", "Area and expected outcome", "Status"], [
   ["TC-A1", "Redirect sanitization: absolute, protocol-relative and encoded-separator tricks safely fall back to /dashboard", "PASS (executed, Vitest)"],
   ["TC-A2", "Route gating by whole segment: /platform-capabilities stays public while /platform and /manage prefixes are protected", "PASS (executed, Vitest)"],
   ["TC-A3", "Booking-day timezone: organization timezone drives booking days at a fixed UTC clock near midnight UTC rather than the server or runner timezone", "PASS (executed, Vitest)"],
   ["TC-A4", "Cancellation cutoff boundary arithmetic, the allow_cancellation switch and status guards", "PASS (executed, Vitest)"],
   ["TC-A5", "API validation: invalid booking, availability and token payloads return HTTP 422 with field paths", "PASS (executed, Vitest + Playwright)"],
   ["TC-A6", "Public site rendering, client-side login validation and anonymous /dashboard redirect to login; landing and documentation pages return success", "PASS (executed, Playwright)"],
   ["TC-B1", "Concurrent booking requests racing for the last place in a capacity-one slot: exactly one success and booked_count remains at 1", "REQUIRES MANUAL VERIFICATION"],
   ["TC-B2", "Reschedule reserves the new slot before closing the original appointment as RESCHEDULED", "REQUIRES MANUAL VERIFICATION"],
   ["TC-B3", "QR lifecycle including duplicate scanning, credential rotation, wrong-organization rejection and expired outcomes", "REQUIRES MANUAL VERIFICATION"],
   ["TC-B4", "RLS cross-tenant read denial for appointments, tokens and credentials; internal helper grants closed to anon", "REQUIRES MANUAL VERIFICATION"],
   ["TC-B5", "Registration gate and organization approval lifecycle including audit entries", "REQUIRES MANUAL VERIFICATION"],
   ["TC-C1", "With Resend configured a SENT notification row is recorded; without Resend a SKIPPED row is recorded and the booking itself still succeeds", "NOT EXECUTED (no provider credentials)"],
   ["TC-C2", "Trigger.dev reminder sends exactly once on re-run; 5-minute expiry cron visible", "NOT EXECUTED (no provider credentials)"],
 ], [0.75, 4.05, 1.], 9.5),
 ("6","6.12"): ("Table 6.2: Current limitations and their bounds", ["Limitation", "Bound it sets", "Future direction (Sec. 7.5)"], [
   ["E-mail only notifications", "Citizens without reliable e-mail access or connectivity receive no reminder at all", "SMS/messaging adapter; multi-language templates"],
   ["No live-provider execution here", "Live Resend delivery and Trigger.dev cron behaviour remains unverified in this report", "Disposable-project exercise after configuration"],
   ["Hardware-free operation", "No lobby display board, kiosk check-in, printed token or dedicated scanner fleet", "Optional lobby displays and kiosk terminals; phone ticket still retained as fallback"],
   ["No payments; no native app", "Deposits, invoicing and push notification channels unavailable", "Payment integration; progressive/native apps"],
   ["No in-process rate limiter", "Edge rate limiting is an operator duty before launch", "Vercel Firewall rules or durable Redis-backed counters"],
   ["Descriptive analytics only", "No waiting-time prediction, demand forecasting or staff roster optimization", "Forecasting waiting times from recorded check-in and status events"],
 ], [1.85, 2.4, 2.2], 9.5),
}

FIGURES = {
 ("3","3.3"): ("fig31_architecture.png", "Figure 3.1: Overall system architecture block diagram.", 3.5),
 ("3","3.5"): ("fig32_customer_flow.png", "Figure 3.2: Customer registration and booking flowchart.", 3.3),
 ("3","3.6"): ("fig33_org_approval.png", "Figure 3.3: Organization registration and approval flowchart.", 3.4),
 ("3","3.7"): ("fig34_roles.png", "Figure 3.4: Multi-level user and role hierarchy (separate authorization scopes).", 3.6),
 ("3","3.8"): ("fig35_er.png", "Figure 3.5: Database entity-relationship diagram (principal entities, migrations 0001-0008).", 4.9),
 ("3","3.11"): ("fig36_booking.png", "Figure 3.6: Appointment booking and token generation sequence.", 3.3),
 ("5","5.11"): ("fig38_qr_verify.png", "Figure 3.8: QR verification and check-in flowchart.", 3.5),
 ("5","5.12"): ("fig37_lifecycle.png", "Figure 3.7: Appointment and token status lifecycle.", 4.4),
 ("5","5.14"): ("fig39_notifications.png", "Figure 3.9: Notification and reminder sequence diagram.", 3.9),
 ("5","5.18"): ("fig310_deployment.png", "Figure 3.10: Deployment architecture.", 3.9),
}
PLACEHOLDERS = {
 ("5","5.2"): [("5.1", "TokenFlow landing page", "Public site: / (hero, capabilities, footer)", "Capture at desktop width showing header, hero and primary calls to action.")],
 ("5","5.3"): [("5.2", "Login interface", "Authentication: /login", "Capture the sign-in form and, where shown, the setup notice state.")],
 ("5","5.4"): [
   ("5.3", "Organization discovery page", "Customer: /organizations (approved organizations only)", "Capture with at least one approved organization and its service count."),
   ("5.4", "Appointment booking interface", "Customer: /book/[slug] (service, branch, date, slot, dynamic fields)", "Capture mid-flow with slot remaining-capacity labels visible."),
   ("5.5", "Booking confirmation and QR ticket", "Customer: /appointments/[id]/ticket", "Capture with the QR image rendered; redact the live reference if required by the institution.")],
 ("5","5.6"): [("5.6", "Organization dashboard (overview)", "Workspace: /manage/[orgSlug]/overview", "Capture today's bookings, queue health and setup checklist for a configured organization.")],
 ("5","5.7"): [("5.7", "Service management interface", "Workspace: /manage/[orgSlug]/services", "Capture services with duration, capacity, cancellation policy and dynamic fields editor.")],
 ("5","5.11"): [("5.9", "QR scanner interface", "Workspace: /manage/[orgSlug]/scanner", "Capture the camera view with manual-entry fallback and a result card.")],
 ("5","5.12"): [("5.8", "Live queue management", "Workspace: /manage/[orgSlug]/queue", "Capture CHECKED_IN / IN_PROGRESS visits with next-action controls.")],
 ("5","5.15"): [("5.10", "Organization approval management", "Console: /platform/organizations", "Capture pending organizations with approve / reject / suspend actions.")],
}

REFS = [
 "[1] N. T. J. Bailey, \"A study of queues and appointment systems in hospital out-patient departments, with special reference to waiting-times,\" J. Roy. Statist. Soc. B, vol. 14, no. 2, pp. 185-199, 1952. DOI: 10.1111/j.2517-6161.1952.tb00112.x.",
 "[2] T. Cayirli and E. Veral, \"Outpatient scheduling in health care: A review of literature,\" Prod. Oper. Manag., vol. 12, no. 4, pp. 519-549, 2003. DOI: 10.1111/j.1937-5956.2003.tb00218.x.",
 "[3] T. Cayirli, E. Veral and H. Rosen, \"Designing appointment scheduling systems for ambulatory care services,\" Health Care Manag. Sci., vol. 9, no. 1, pp. 47-58, 2006. DOI: 10.1007/s10729-006-6279-5.",
 "[4] D. Gupta and B. Denton, \"Appointment scheduling in health care: Challenges and opportunities,\" IIE Trans., vol. 40, no. 9, pp. 800-819, 2008. DOI: 10.1080/07408170802165880.",
 "[5] B. Zeng, A. Turkcan, J. Lin and M. Lawley, \"Clinic scheduling models with overbooking for patients with heterogeneous no-show probabilities,\" Ann. Oper. Res., vol. 178, no. 1, pp. 121-144, 2009. DOI: 10.1007/s10479-009-0569-5.",
 "[6] J. Car, I. Gurol-Urganci, T. de Jongh, V. Vodopivec-Jamsek and R. Atun, \"Mobile phone messaging reminders for attendance at scheduled healthcare appointments,\" Cochrane Database Syst. Rev., no. 3, Art. CD007458, 2008. DOI: 10.1002/14651858.CD007458.",
 "[7] D. Gross, C. M. Harris and J. F. Shortle, Fundamentals of Queueing Theory, 5th ed. Hoboken, NJ, USA: Wiley, 2014.",
 "[8] A. Nseir, N. Hirzallah and M. Aqel, \"A secure mobile payment system using QR code,\" in Proc. 5th Int. Conf. Comput. Sci. Inf. Technol. (CSIT), 2013, pp. 111-114. DOI: 10.1109/CSIT.2013.6588767.",
 "[9] ISO/IEC 18004:2015, Information technology - Automatic identification and data capture techniques - QR Code bar code symbology specification. Geneva, Switzerland: ISO, 2015.",
 "[10] Next.js documentation. [Online]. Available: https://nextjs.org/docs (accessed 26 Dec. 2026).",
 "[11] React documentation. [Online]. Available: https://react.dev (accessed 26 Dec. 2026).",
 "[12] Supabase documentation. [Online]. Available: https://supabase.com/docs (accessed 26 Dec. 2026).",
 "[13] PostgreSQL documentation. [Online]. Available: https://www.postgresql.org/docs/ (accessed 26 Dec. 2026).",
 "[14] Resend documentation. [Online]. Available: https://resend.com/docs (accessed 26 Dec. 2026).",
 "[15] Trigger.dev documentation. [Online]. Available: https://trigger.dev/docs (accessed 26 Dec. 2026).",
 "[16] Vercel documentation. [Online]. Available: https://vercel.com/docs (accessed 26 Dec. 2026).",
]

def setup_styles(doc):
    st = doc.styles["Normal"]
    st.font.name = "Times New Roman"; st.font.size = Pt(12)
    st.element.rPr.rFonts.set(qn("w:eastAsia"), "Times New Roman")
    pf = st.paragraph_format
    pf.line_spacing = 1.5; pf.space_after = Pt(5); pf.space_before = Pt(0)
    pf.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    pf.widow_control = True
    for name, size, caps, align, before, after in [
        ("Heading 1", 16, True, WD_ALIGN_PARAGRAPH.CENTER, 0, 12),
        ("Heading 2", 14, False, WD_ALIGN_PARAGRAPH.LEFT, 3, 2),
        ("Heading 3", 12, False, WD_ALIGN_PARAGRAPH.LEFT, 10, 4),
    ]:
        h = doc.styles[name]
        h.font.name = "Times New Roman"; h.font.size = Pt(size); h.font.bold = True
        h.font.all_caps = caps; h.font.color.rgb = RGBColor(0,0,0)
        h.paragraph_format.alignment = align
        h.paragraph_format.space_before = Pt(before); h.paragraph_format.space_after = Pt(after)
        h.paragraph_format.keep_with_next = True
        h.paragraph_format.line_spacing = 1.15
    try:
        cap = doc.styles["Caption"]
    except KeyError:
        cap = doc.styles.add_style("Caption", 1)
    cap.font.name = "Times New Roman"; cap.font.size = Pt(10.5); cap.font.italic = True; cap.font.color.rgb = RGBColor(0,0,0)
    cap.paragraph_format.space_after = Pt(5); cap.paragraph_format.line_spacing = 1.0
    try:
        tc = doc.styles.add_style("TableCaption", 1)
    except Exception:
        tc = doc.styles["TableCaption"]
    tc.font.name = "Times New Roman"; tc.font.size = Pt(11); tc.font.bold = True
    tc.paragraph_format.line_spacing = 1.0; tc.paragraph_format.space_after = Pt(4)

def sig_block(doc, label, name_line=None):
    para(doc, "", space_after=2)
    p = para(doc, "[Signature]", align=WD_ALIGN_PARAGRAPH.LEFT, italic=True, size=10, color=GREY, space_after=0)
    pPr = p._p.get_or_add_pPr()
    pPr.append(parse_xml(f'<w:pBdr {nsdecls("w")}><w:bottom w:val="single" w:sz="6" w:space="1" w:color="000000"/></w:pBdr>'))
    rich_para(doc, [(label, {"bold": True, "size": 11})], space_after=0)
    if name_line:
        para(doc, name_line, size=11, space_after=0)

def students_table(doc, font=11):
    t = doc.add_table(rows=1, cols=2)
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    hdr = t.rows[0].cells
    for i, h in enumerate(["Student Name", "USN"]):
        hdr[i].text = ""
        p = hdr[i].paragraphs[0]; p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = p.add_run(h); r.bold = True; r.font.size = Pt(font); r.font.name = "Times New Roman"
        set_cell_shading(hdr[i], "D9E2F3")
    for name, usn in STUDENTS:
        row = t.add_row().cells
        for i, v in enumerate([name, usn]):
            row[i].text = ""
            p = row[i].paragraphs[0]; p.alignment = WD_ALIGN_PARAGRAPH.CENTER if i == 1 else WD_ALIGN_PARAGRAPH.LEFT
            r = p.add_run(v); r.font.size = Pt(font); r.font.name = "Times New Roman"
    set_table_borders(t)
    t.columns[0].width = Inches(3.2); t.columns[1].width = Inches(2.2)
    return t

def build():
    doc = Document()
    setup_styles(doc)
    sec = doc.sections[0]
    sec.page_width = Inches(8.27); sec.page_height = Inches(11.69)
    for m in ("top_margin","bottom_margin","left_margin","right_margin"):
        setattr(sec, m, Inches(1.0))
    sec.different_first_page_header_footer = True
    set_pgnum(sec, 1, "lowerRoman")
    ftr = sec.footer.paragraphs[0]; ftr.alignment = WD_ALIGN_PARAGRAPH.CENTER
    add_page_field(ftr, "roman")

    # ---------- COVER ----------
    outer = doc.add_table(rows=1, cols=1)
    outer.alignment = WD_TABLE_ALIGNMENT.CENTER
    outer.autofit = False; outer.columns[0].width = Inches(6.5)
    set_table_borders(outer, val="double", sz="18", color="1F3864")
    cell = outer.cell(0, 0); cell.text = ""
    # emblem placeholders are rendered as labelled text placeholders (no fabricated logos)
    def cpara(text, **kw):
        p = cell.add_paragraph() if text != "__first__" else cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        pf = p.paragraph_format; pf.space_after = Pt(kw.get("after", 4)); pf.space_before = Pt(kw.get("before", 0)); pf.line_spacing = 1.0
        r = p.add_run(text); r.bold = kw.get("bold", False); r.italic = kw.get("italic", False)
        r.font.size = Pt(kw.get("size", 12)); r.font.name = "Times New Roman"
        if kw.get("color"): r.font.color.rgb = kw["color"]
        if kw.get("caps"): r.font.all_caps = True
        return p
    cpara("", size=1, after=2)
    cpara("[ VTU EMBLEM ]        [ COLLEGE EMBLEM ]", size=10, color=GREY, italic=True, after=10)
    cpara("VISVESVARAYA TECHNOLOGICAL UNIVERSITY", bold=True, size=15, caps=True, after=2)
    cpara("\u201cJNANASANGAMA\u201d, BELAGAVI\u2013590018", size=12, after=8)
    cpara("GOVERNMENT ENGINEERING COLLEGE", bold=True, size=14, caps=True, after=2)
    cpara("B.M. ROAD, RAMANAGARA\u2013562159", size=12, after=6)
    cpara("DEPARTMENT OF ELECTRONICS AND COMMUNICATION ENGINEERING", bold=True, size=12, caps=True, after=14)
    cpara("A COMMUNITY / SOCIETAL PROJECT REPORT ON", size=12, caps=True, after=4)
    cpara("\u201cUNIVERSAL TOKEN MANAGEMENT SYSTEM\u201d", bold=True, size=16, after=4)
    cpara("(TokenFlow)", italic=True, size=13, after=12)
    cpara("Submitted in partial fulfilment of the requirements for the award of the degree of", size=12, after=2)
    cpara("BACHELOR OF ENGINEERING", bold=True, size=13, caps=True, after=2)
    cpara("in", italic=True, size=12, after=2)
    cpara("ELECTRONICS AND COMMUNICATION ENGINEERING", bold=True, size=12, caps=True, after=12)
    cpara("Academic Year 2026\u20132027", bold=True, size=12, after=10)
    # students table inside cell via doc-level table would break border; emulate text lines
    for nm, us in STUDENTS:
        cpara(f"{nm} \u2014 {us}", size=11, after=1)
    cpara("", after=6)
    cpara("Under the guidance of", italic=True, size=12, after=2)
    cpara("Prof. VEENA YADAV S", bold=True, size=12, caps=True, after=1)
    cpara("Assistant Professor, Department of E&C", size=11, after=1)
    p = cell.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER; p.paragraph_format.space_after = Pt(10)
    r = p.add_run("[Signature of the Guide]"); r.italic = True; r.font.size = Pt(9); r.font.color.rgb = GREY; r.font.name = "Times New Roman"
    doc.add_page_break()

    # ---------- CERTIFICATE ----------
    para(doc, "CERTIFICATE", style="Heading 1", keep_next=True)
    para(doc, "This is to certify that the project work titled \u201cUNIVERSAL TOKEN MANAGEMENT SYSTEM\u201d (TokenFlow) is a bonafide work carried out by the students listed below, in partial fulfilment of the requirements for the award of the degree of Bachelor of Engineering in Electronics and Communication Engineering of Visvesvaraya Technological University, Belagavi, during the academic year 2026\u20132027. It is certified that all corrections and suggestions indicated for internal assessment have been incorporated in the report.", space_after=10)
    students_table(doc)
    para(doc, "", space_after=6)
    para(doc, "The project report has been approved as it satisfies the academic requirements in respect of the project work prescribed for the award of the degree of Bachelor of Engineering.", space_after=10)
    sig_block(doc, "Signature of the Internal Guide", "Prof. VEENA YADAV S, Assistant Professor")
    para(doc, "", space_after=8)
    sig_block(doc, "Signature of the Head of the Department", "Prof. SUMITHRA C V")
    para(doc, "", space_after=8)
    sig_block(doc, "Signature of the Principal", "Dr. VASANTH G")
    doc.add_page_break()

    # ---------- DECLARATION ----------
    para(doc, "DECLARATION", style="Heading 1", keep_next=True)
    para(doc, "We, the undersigned students of Government Engineering College, Ramanagara, declare that the project work entitled \u201cUNIVERSAL TOKEN MANAGEMENT SYSTEM\u201d (TokenFlow), submitted herewith in partial fulfilment of the requirements for the award of the degree of Bachelor of Engineering in Electronics and Communication Engineering, is a record of original work carried out by us during the academic year 2026\u20132027 under the guidance of Prof. VEENA YADAV S, Assistant Professor, Department of Electronics and Communication Engineering, Government Engineering College, Ramanagara.", space_after=10)
    para(doc, "We further declare that this work has not been submitted previously, in part or in full, to this University or any other University or Institution for the award of any degree or diploma, and that all sources of information and data used in this report have been duly acknowledged in the references. The implementation described herein is the work of this team on the repository and deployment identified in the report, and statements concerning execution results are limited to the evidence recorded in Chapter 6.", space_after=12)
    students_table(doc)
    para(doc, "", space_after=8)
    sigt = doc.add_table(rows=2, cols=2)
    sigt.alignment = WD_TABLE_ALIGNMENT.CENTER
    no_borders(sigt)
    for idx, (nm, us) in enumerate(STUDENTS):
        c = sigt.cell(idx // 2, idx % 2)
        c.text = ""
        pp = c.paragraphs[0]; pp.paragraph_format.space_after = Pt(10); pp.paragraph_format.line_spacing = 1.0
        rr = pp.add_run("[Signature]"); rr.italic = True; rr.font.size = Pt(10); rr.font.color.rgb = GREY; rr.font.name = "Times New Roman"
        pp2 = c.add_paragraph(); pp2.paragraph_format.space_after = Pt(1); pp2.paragraph_format.line_spacing = 1.0
        rr = pp2.add_run(f"{nm} ({us})"); rr.font.size = Pt(11); rr.font.name = "Times New Roman"
    rich_para(doc, [("Note for final verification before binding: ", {"bold": True, "size": 9, "italic": True}),
                    ("the Prem Standly USN is recorded as 1GG23EC038 on the cover and in this declaration; the reference certificate supplied during drafting duplicated 1GG23EC031 and must be confirmed against college records.", {"size": 9, "italic": True})], space_after=0)
    doc.add_page_break()

    # ---------- ACKNOWLEDGEMENT ----------
    para(doc, "ACKNOWLEDGEMENT", style="Heading 1", keep_next=True)
    para(doc, "We express our sincere gratitude to Prof. VEENA YADAV S, Assistant Professor, Department of Electronics and Communication Engineering, Government Engineering College, Ramanagara, our internal guide, for her guidance, encouragement and valuable suggestions throughout the course of this project. Her supervision at every stage, from the formulation of the problem to the verification of the implementation, has been instrumental in bringing this work to completion.", space_after=10)
    para(doc, "We thank Prof. SUMITHRA C V, Head of the Department, and Dr. VASANTH G, Principal, Government Engineering College, Ramanagara, for providing the institutional facilities and academic environment that made this community and societal project possible. We also thank the teaching and non-teaching staff of the Department of Electronics and Communication Engineering for their support, and our families and friends for their constant encouragement.", space_after=10)
    para(doc, "Finally, we thank the citizens and organizations whose everyday experience of queues, tokens and waiting informed the problem addressed by TokenFlow. This project was undertaken in the hope that a carefully engineered, secure and honest digital system can return time and certainty to the people our institutions serve.", space_after=14)
    for nm, us in STUDENTS:
        para(doc, f"{nm} \u2014 {us}", align=WD_ALIGN_PARAGRAPH.LEFT, space_after=1)
    doc.add_page_break()

    # ---------- ABSTRACT ----------
    para(doc, "ABSTRACT", style="Heading 1", keep_next=True)
    abs_paras, _ = trim_paras(ABSTRACT_PARAS, 268)
    for ptxt in abs_paras:
        para(doc, ptxt, space_after=8)
    rich_para(doc, [("Keywords: ", {"bold": True}), ("appointment scheduling; digital token; QR verification; multi-tenant system; Next.js; Supabase PostgreSQL; Row Level Security; automated reminders.", {})], space_after=0)
    doc.add_page_break()

    # ---------- CONTENTS ----------
    para(doc, "TABLE OF CONTENTS", style="Heading 1", keep_next=True)
    chpages = defaults.get("ch", {})
    secpages = defaults.get("sec", {})
    entries = []
    def E(text, page, bold=False, indent=0):
        entries.append((text, page, bold, indent))
    E("Certificate", "ii"); E("Declaration", "iii"); E("Acknowledgement", "iv")
    E("Abstract", "v"); E("List of Figures", "vii"); E("List of Tables", "vii"); E("Abbreviations", "vii")
    for chnum, chtitle, sections in CHAPTERS:
        E(f"Chapter {chnum}: {chtitle.title()}", chpages.get(str(chnum), ""), bold=True)
        trimmed = trimmed_chapter(chnum, sections)
        for no, title, _p, _u in trimmed:
            E(f"{no}  {title}", secpages.get(no, chpages.get(str(chnum), "")), indent=1)
    E("References", chpages.get("REF", ""), bold=True)
    E("Appendices", chpages.get("APP", ""), bold=True)
    for _at, _st, _pp in APPENDIX_SECTIONS:
        E(_at, chpages.get("APP", ""), indent=1)
    half = (len(entries) + 1) // 2
    left, right = entries[:half], entries[half:]
    toct = doc.add_table(rows=1, cols=2)
    toct.alignment = WD_TABLE_ALIGNMENT.CENTER
    toct.autofit = False
    toct.columns[0].width = Inches(3.25); toct.columns[1].width = Inches(3.25)
    no_borders(toct)
    def cell_entries(cell, ents, first=False):
        for idx, (text, page, bold, indent) in enumerate(ents):
            pp = cell.paragraphs[0] if (idx == 0 and first) else cell.add_paragraph()
            pf = pp.paragraph_format
            pf.space_after = Pt(1); pf.space_before = Pt(0); pf.line_spacing = 1.0
            pf.left_indent = Inches(0.16 * indent)
            pf.tab_stops.add_tab_stop(Inches(2.8))
            r = pp.add_run(text); r.bold = bold; r.font.size = Pt(9.5); r.font.name = "Times New Roman"
            r = pp.add_run(f"	{page}"); r.bold = bold; r.font.size = Pt(9.5); r.font.name = "Times New Roman"
    cell_entries(toct.cell(0, 0), left, first=True)
    cell_entries(toct.cell(0, 1), right, first=True)
    doc.add_page_break()

    # ---------- LISTS ----------
    para(doc, "LIST OF FIGURES", style="Heading 1", keep_next=True)
    figpages = defaults.get("fig", {})
    fig_entries = [
        ("3.1", "Figure 3.1: Overall system architecture block diagram."),
        ("3.2", "Figure 3.2: Customer registration and booking flowchart."),
        ("3.3", "Figure 3.3: Organization registration and approval flowchart."),
        ("3.4", "Figure 3.4: Multi-level user and role hierarchy."),
        ("3.5", "Figure 3.5: Database entity-relationship diagram."),
        ("3.6", "Figure 3.6: Appointment booking and token generation sequence."),
        ("3.7", "Figure 3.7: Appointment and token status lifecycle."),
        ("3.8", "Figure 3.8: QR verification and check-in flowchart."),
        ("3.9", "Figure 3.9: Notification and reminder sequence diagram."),
        ("3.10", "Figure 3.10: Deployment architecture."),
        ("5.1", "Figure 5.1: TokenFlow landing page. (screenshot to be inserted)"),
        ("5.2", "Figure 5.2: Login interface. (screenshot to be inserted)"),
        ("5.3", "Figure 5.3: Organization discovery page. (screenshot to be inserted)"),
        ("5.4", "Figure 5.4: Appointment booking interface. (screenshot to be inserted)"),
        ("5.5", "Figure 5.5: Booking confirmation and QR ticket. (screenshot to be inserted)"),
        ("5.6", "Figure 5.6: Organization dashboard. (screenshot to be inserted)"),
        ("5.7", "Figure 5.7: Service management interface. (screenshot to be inserted)"),
        ("5.8", "Figure 5.8: Live queue management. (screenshot to be inserted)"),
        ("5.9", "Figure 5.9: QR scanner interface. (screenshot to be inserted)"),
        ("5.10", "Figure 5.10: Organization approval management. (screenshot to be inserted)"),
    ]
    for no, label in fig_entries:
        p = doc.add_paragraph()
        p.paragraph_format.space_after = Pt(1); p.paragraph_format.line_spacing = 1.0
        p.paragraph_format.tab_stops.add_tab_stop(Inches(6.5))
        r = p.add_run(label); r.font.size = Pt(9.5); r.font.name = "Times New Roman"
        r = p.add_run(f"\t{figpages.get(no,'')}"); r.font.size = Pt(9.5); r.font.name = "Times New Roman"
    para(doc, "LIST OF TABLES", style="Heading 2", keep_next=True)
    tabpages = defaults.get("tab", {})
    table_entries = [
        ("1.1", "Table 1.1: Project objectives and their evidence."),
        ("1.2", "Table 1.2: Comparison of existing and proposed systems."),
        ("1.3", "Table 1.3: Advantages of the proposed system by beneficiary."),
        ("2.1", "Table 2.1: Comparative study of reviewed approaches."),
        ("4.1", "Table 4.1: Hardware requirements."),
        ("4.2", "Table 4.2: Software stack (versions from package.json)."),
        ("4.3", "Table 4.3: Principal functional requirements."),
        ("4.4", "Table 4.4: Non-functional requirements."),
        ("4.5", "Table 4.5: Roles and permissions matrix."),
        ("4.6", "Table 4.6: Database requirements."),
        ("4.7", "Table 4.7: External integrations."),
        ("5.1", "Table 5.1: Organization approval lifecycle."),
        ("5.2", "Table 5.2: Major API endpoints."),
        ("5.3", "Table 5.3: Token and QR credential lifecycle."),
        ("5.4", "Table 5.4: Appointment status transitions."),
        ("5.5", "Table 5.5: Database tables and purposes."),
        ("5.6", "Table 5.6: Security layers and controls."),
        ("6.1", "Table 6.1: Test cases and recorded outcomes."),
        ("6.2", "Table 6.2: Current limitations and their bounds."),
    ]
    for no, label in table_entries:
        p = doc.add_paragraph()
        p.paragraph_format.space_after = Pt(1); p.paragraph_format.line_spacing = 1.0
        p.paragraph_format.tab_stops.add_tab_stop(Inches(6.5))
        r = p.add_run(label); r.font.size = Pt(9.5); r.font.name = "Times New Roman"
        r = p.add_run(f"\t{tabpages.get(no,'')}"); r.font.size = Pt(9.5); r.font.name = "Times New Roman"
    ph = para(doc, "ABBREVIATIONS", style="Heading 2", keep_next=True)
    abbr = ("API Application Programming Interface \u00b7 HOD Head of Department \u00b7 HTTPS HyperText Transfer Protocol Secure \u00b7 JSON JavaScript Object Notation \u00b7 PKCE Proof Key for Code Exchange \u00b7 QR Quick Response \u00b7 RLS Row Level Security \u00b7 RPC Remote Procedure Call \u00b7 RSC React Server Components \u00b7 SDK Software Development Kit \u00b7 SHA-256 Secure Hash Algorithm (256-bit) \u00b7 SQL Structured Query Language \u00b7 UI User Interface \u00b7 USN University Seat Number \u00b7 UUID Universally Unique Identifier \u00b7 VTU Visvesvaraya Technological University")
    p = para(doc, abbr, size=9.5, space_after=0)
    p.paragraph_format.line_spacing = 1.15

    # ---------- MAIN SECTION ----------
    main = doc.add_section(WD_SECTION.NEW_PAGE)
    main.page_width = Inches(8.27); main.page_height = Inches(11.69)
    for m in ("top_margin","bottom_margin","left_margin","right_margin"):
        setattr(main, m, Inches(1.0))
    set_pgnum(main, 1, "decimal")
    main.header.is_linked_to_previous = False
    main.footer.is_linked_to_previous = False
    hdr = main.header.paragraphs[0]
    hdr.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = hdr.add_run("TokenFlow \u2014 Universal Token Management System")
    r.font.name = "Times New Roman"; r.font.size = Pt(9); r.font.color.rgb = GREY; r.italic = True
    ftr2 = main.footer.paragraphs[0]; ftr2.alignment = WD_ALIGN_PARAGRAPH.CENTER
    add_page_field(ftr2)

    for chnum, chtitle, sections in CHAPTERS:
        _ch = para(doc, f"CHAPTER {chnum}", style="Heading 1", keep_next=True)
        if chnum != 1:
            _ch.paragraph_format.page_break_before = True
        _ch.paragraph_format.space_after = Pt(2)
        _ct = para(doc, chtitle, style="Heading 1", keep_next=True)
        _ct.paragraph_format.space_after = Pt(6)
        trimmed = trimmed_chapter(chnum, sections)
        for no, title, paras, _used in trimmed:
            h = para(doc, f"{no}  {title}", style="Heading 2", keep_next=True)
            key = (str(chnum), no)
            for _pi, ptxt in enumerate(paras):
                para(doc, ptxt)
                if _pi == 0 and key in {("3", "3.8"), ("5", "5.18")} and key in FIGURES:
                    _img, _cap, _w = FIGURES[key]
                    add_figure(doc, _img, _cap, _w)
            if key in TABLES:
                _tbl = TABLES[key]
                cap, headers, rows, widths = _tbl[:4]
                _fs = _tbl[4] if len(_tbl) > 4 else 10
                add_caption_table(doc, cap, headers, rows, widths, fontsize=_fs)
            if key in FIGURES and key not in {("3", "3.8"), ("5", "5.18")}:
                img, cap, w = FIGURES[key]
                add_figure(doc, img, cap, w)
            if key in PLACEHOLDERS:
                for fno, ftitle, route, guidance in PLACEHOLDERS[key]:
                    add_placeholder(doc, fno, ftitle, route, guidance)

    # ---------- REFERENCES ----------
    _rh = para(doc, "REFERENCES", style="Heading 1", keep_next=True)
    _rh.paragraph_format.page_break_before = True
    for ref in REFS:
        p = para(doc, ref, space_after=6)
        p.paragraph_format.left_indent = Inches(0.3)
        p.paragraph_format.first_line_indent = Inches(-0.3)
        p.paragraph_format.line_spacing = 1.3
        p.paragraph_format.space_after = Pt(4)
        for _r in p.runs: _r.font.size = Pt(11)

    # ---------- APPENDICES ----------
    for _ai, (atitle, _sec_no, paras) in enumerate([(a[0], a[1], a[2]) for a in APPENDIX_SECTIONS]):
        _ah = para(doc, atitle, style="Heading 1", keep_next=True)
        if _ai == 0:
            _ah.paragraph_format.page_break_before = True
        para(doc, _sec_no, style="Heading 1", keep_next=True)
        tp, _u = trim_paras(paras, 183)
        for ptxt in tp:
            para(doc, ptxt)

    doc.save(OUT)
    print("saved", OUT)
    # word counts (prose, trimmed)
    tot = 0
    ap, u = trim_paras(ABSTRACT_PARAS, 268); tot += u
    print("abstract words:", u)
    for chnum, chtitle, sections in CHAPTERS:
        s = sum(x[3] for x in trimmed_chapter(chnum, sections))
        tot += s
        print(f"chapter {chnum}: {s}")
    appw = sum(trim_paras(p, 183)[1] for _, _, p in APPENDIX_SECTIONS)
    tot += appw
    print("appendices:", appw)
    print("TOTAL prose body words:", tot)

if __name__ == "__main__":
    build()


