#!/usr/bin/env python3
"""Editable source for the two maps in this folder.

Webtinous · by Continous Group
Update command (run inside webtinousQA/maps/):  python3 make_maps.py
"""
from pathlib import Path
from html import escape

HERE = Path(__file__).resolve().parent
INK, PAPER, MUTED, BLUE = "#2d3436", "#ffffff", "#5b6669", "#2b57f5"


def svg(width, height, title, body):
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" '
        f'viewBox="0 0 {width} {height}" font-family="Inter, Helvetica, Arial, sans-serif" role="img">\n'
        f"<title>{escape(title)}</title>\n"
        '<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" '
        f'orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="{INK}"/></marker></defs>\n'
        f'<rect width="100%" height="100%" fill="{PAPER}"/>\n' + "\n".join(body) + "\n</svg>\n"
    )


def text(x, y, value, size=14, anchor="middle", weight=400, colour=INK, underline=False):
    extra = ' text-decoration="underline"' if underline else ""
    return (f'<text x="{x}" y="{y}" font-size="{size}" text-anchor="{anchor}" '
            f'font-weight="{weight}" fill="{colour}"{extra}>{escape(value)}</text>')


def line(a, b, total=False, arrow=False):
    path = f'x1="{a[0]}" y1="{a[1]}" x2="{b[0]}" y2="{b[1]}"'
    if total:  # Chen total participation: a double line
        return f'<line {path} stroke="{INK}" stroke-width="6"/><line {path} stroke="{PAPER}" stroke-width="2.4"/>'
    end = ' marker-end="url(#arrow)"' if arrow else ""
    return f'<line {path} stroke="{INK}" stroke-width="1.5"{end}/>'


def box(cx, cy, w, h, lines, bold=True):
    out = [f'<rect x="{cx - w / 2}" y="{cy - h / 2}" width="{w}" height="{h}" fill="{PAPER}" stroke="{INK}" stroke-width="1.8"/>']
    top = cy - (len(lines) - 1) * 9 + 5
    for i, value in enumerate(lines):
        out.append(text(cx, top + i * 18, value, 14 if i == 0 else 12,
                        weight=600 if bold and i == 0 else 400, colour=INK if i == 0 else MUTED))
    return "".join(out)


def diamond(cx, cy, label, w=170, h=76):
    pts = f"{cx},{cy - h / 2} {cx + w / 2},{cy} {cx},{cy + h / 2} {cx - w / 2},{cy}"
    return f'<polygon points="{pts}" fill="{PAPER}" stroke="{INK}" stroke-width="1.8"/>' + text(cx, cy + 5, label, 13)


def oval(cx, cy, label, key=False):
    return (f'<ellipse cx="{cx}" cy="{cy}" rx="80" ry="22" fill="{PAPER}" stroke="{INK}" stroke-width="1.4"/>'
            + text(cx, cy + 5, label, 13, underline=key))


def chen():
    c1, c2, c3 = 330, 820, 1310
    r1, r2, r3 = 250, 530, 810
    entity = {
        "F": (c1, r1, "FACE TEMPLATE"), "P": (c2, r1, "STAFF MEMBER"), "K": (c3, r1, "CARD"),
        "S": (c1, r2, "SESSION"), "A": (c2, r2, "ATTENDANCE RECORD"), "H": (c3, r2, "CHANGE"),
        "D": (c1, r3, "CHECK-IN SCREEN"), "E": (c2, r3, "CHECK-IN EVENT"), "U": (c3, r3, "USER ACCOUNT"),
    }
    attributes = {
        "F": [(220, 150, "template_id", True), (420, 150, "consent_date", False)],
        "P": [(630, 150, "staff_id", True), (820, 125, "name", False), (1010, 150, "status", False)],
        "K": [(1310, 150, "card_number", True)],
        "S": [(115, 490, "session_id", True), (115, 570, "late_after", False)],
        "A": [(620, 450, "record_id", True), (1020, 450, "work_date", False), (620, 610, "status", False)],
        "H": [(1525, 465, "change_id", True), (1525, 530, "reason", False), (1525, 595, "changed_at", False)],
        "D": [(240, 910, "screen_id", True), (430, 910, "last_updated", False)],
        "E": [(630, 910, "event_id", True), (820, 935, "captured_at", False), (1010, 910, "method", False)],
        "U": [(1220, 910, "user_id", True), (1410, 910, "role", False)],
    }
    # (name, "one" side, "many" side, one side total?, many side total?)
    relations = [
        ("holds", "P", "F", False, True), ("carries", "P", "K", False, False), ("has", "P", "A", False, True),
        ("covers", "S", "A", False, True), ("revised by", "A", "H", False, True),
        ("supported by", "A", "E", False, True), ("captures", "D", "E", False, True),
        ("approves", "U", "E", False, False), ("makes", "U", "H", False, True),
    ]
    lines, shapes, labels = [], [], []
    for key, items in attributes.items():
        for x, y, name, is_key in items:
            lines.append(line((entity[key][0], entity[key][1]), (x, y)))
            shapes.append(oval(x, y, name, is_key))
    for name, one, many, one_total, many_total in relations:
        a, b = entity[one][:2], entity[many][:2]
        mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        lines += [line(a, mid, one_total), line(b, mid, many_total)]
        shapes.append(diamond(mid[0], mid[1], name))
        for end, card in ((a, "1"), (b, "N")):
            if end[1] == mid[1]:  # horizontal
                x = end[0] + (122 if mid[0] > end[0] else -122)
                labels.append(text(x, end[1] - 10, card, 15, weight=600, colour=BLUE))
            else:  # vertical
                y = end[1] + (50 if mid[1] > end[1] else -38)
                labels.append(text(end[0] + 16, y, card, 15, weight=600, colour=BLUE))
    for x, y, name in entity.values():
        shapes.append(box(x, y, 210, 56, [name]))
    header = [
        text(40, 40, "MAS Attendance: conceptual data model (Chen notation)", 22, "start", 600),
        text(40, 66, "Proposed, nothing built. Draft 2026-11-28. Source: documentation/requirements-and-design.md", 13, "start", colour=MUTED),
    ]
    legend = [
        box(120, 1000, 130, 36, ["Entity"], False), diamond(310, 1000, "Relationship", 150, 52),
        oval(500, 1000, "Attribute"), oval(690, 1000, "Key attribute", True),
        line((815, 990), (875, 990), True), text(885, 995, "Double line: every one takes part", 13, "start"),
        line((815, 1015), (875, 1015)), text(885, 1020, "Single line: taking part is optional", 13, "start"),
        text(1190, 995, "1 and N: how many", 13, "start", colour=BLUE),
        text(40, 1058, "Rules: one attendance record per staff member, session and work date. A manual check-in event needs an approver.", 13, "start"),
        text(40, 1080, "Unknown: check-out (P-17), retention periods, more than one card per person, more than one session a day.", 13, "start"),
        text(40, 1108, "Webtinous · by Continous Group", 13, "start", 600),
    ]
    return svg(1640, 1130, "MAS Attendance conceptual data model", header + lines + shapes + labels + legend)


def zone(x, y, w, h, label):
    return (f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="none" stroke="{BLUE}" '
            f'stroke-width="2" stroke-dasharray="8 6"/>' + text(x + 16, y + 26, label, 14, "start", 600, BLUE))


def boundaries():
    body = [
        text(40, 40, "MAS Attendance: components and trust boundaries", 22, "start", 600),
        text(40, 66, "Component notation. Proposed, nothing built. Draft 2026-11-28.", 13, "start", colour=MUTED),
        zone(40, 90, 520, 560, "Check-in computer (approved, Mac or Windows)"),
        zone(840, 90, 520, 140, "Admin's web browser"),
        zone(840, 290, 520, 360, "Server (location not decided)"),
        line((240, 190), (310, 228), arrow=True), line((240, 300), (310, 262), arrow=True),
        line((420, 280), (420, 355), arrow=True), line((420, 425), (420, 495), arrow=True),
        line((330, 280), (262, 495), arrow=True),
        line((1100, 195), (1100, 355), arrow=True), line((1100, 445), (1100, 535), arrow=True),
        line((520, 515), (920, 375), arrow=True), line((920, 425), (520, 580), arrow=True),
        box(150, 190, 180, 60, ["Camera"]),
        box(150, 300, 180, 60, ["USB card reader", "model not chosen"]),
        box(420, 245, 220, 70, ["Check-in screen", "React inside Electron"]),
        box(420, 390, 220, 70, ["Face reader", "Human (candidate)"]),
        box(300, 545, 440, 100, ["Protected local store", "face data, card numbers, approver check,", "check-ins not yet sent"]),
        box(1100, 160, 300, 70, ["Admin panel", "React"]),
        box(1100, 400, 360, 90, ["Go server", "checks sign-in, permission and device;", "validates input; applies rules"]),
        box(1100, 575, 300, 70, ["PostgreSQL", "official records"]),
        text(710, 396, "check-ins: ID, time, method", 13),
        text(718, 558, "face data, cards, rules,", 13), text(718, 576, "banner, removals", 13),
        text(1112, 262, "HTTPS, signed in", 13, "start"),
        text(1112, 495, "only the server connects", 13, "start"),
        text(40, 700, "Solid box: component. Dashed box: trust boundary. Arrow: data flow. Data between computers uses HTTPS.", 13, "start"),
        text(40, 724, "Unknown: server location, sign-in method, local store design, card type.", 13, "start"),
        text(40, 756, "Webtinous · by Continous Group", 13, "start", 600),
    ]
    return svg(1400, 780, "MAS Attendance components and trust boundaries", body)


if __name__ == "__main__":
    (HERE / "data-model-chen.svg").write_text(chen(), encoding="utf-8")
    (HERE / "system-boundaries.svg").write_text(boundaries(), encoding="utf-8")
    print("wrote data-model-chen.svg and system-boundaries.svg")
