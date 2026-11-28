# MAS Attendance: map directory

**Webtinous · by Continous Group**

All maps show a **proposed** design. No code or database exists to check them against.

| Map / question answered | Type and notation | Scope / source revision | Editable source | Render | Verification / limits | Updated / owner |
| --- | --- | --- | --- | --- | --- | --- |
| What data exists and how does it relate? | Conceptual ER model, Chen notation | Draft [requirements and design](../documentation/requirements-and-design.md), 2026-11-28 | [make_maps.py](make_maps.py) | [data-model-chen.svg](data-model-chen.svg) | Rendered and looked at in a browser. Not checked against a database. | 2026-11-28 / owner not named |
| Which parts exist and where are the trust boundaries? | Component and trust-boundary diagram (legend on map) | Same draft | [make_maps.py](make_maps.py) | [system-boundaries.svg](system-boundaries.svg) | Rendered and looked at in a browser. Server location and sign-in are unknown. | 2026-11-28 / owner not named |

To update both renders, run this inside `webtinousQA/maps/`:

```bash
python3 make_maps.py
```

---

**Webtinous · by Continous Group**
