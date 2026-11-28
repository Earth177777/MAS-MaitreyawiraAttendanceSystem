# MAS Attendance: decision record

**Webtinous · by Continous Group**

Last updated 2026-11-29 (+08:00). Scope: this project only.

SOFTWARE.MD says major choices must be accepted before they are used, and that silence does not accept a proposal.

## Accepted

| ID | Decision | Basis (owner's words or action) | Rationale and trade-off | Review when |
| --- | --- | --- | --- | --- |
| D-001 | Use the WebtinousQA collection as the project standard. | "use it as standard" | One set of quality rules. Adds records and checks. | The owner changes the standard. |
| D-002 | React screens, Go server, PostgreSQL database. | "do electron", answering a question that named all four | Go ships simply. It is new compared with the owner's usual MERN. | A pilot or hosting limit conflicts. |
| D-003 | Electron for desktop apps. | "do electron" | Same browser engine on Mac and Windows. Bigger downloads than Wails. Replaces the Wails suggestion. | Camera or performance tests fail. |
| D-004 | Targets: web, macOS `.dmg`, Windows `.exe`. | "prob web dmg exe" (said as "probably") | No phone app is planned. | A phone app is requested. |
| D-005 | Check-in order: face (default), card, manual. | First request | Card and manual cover face failures. | The face pilot fails. |
| D-006 | Right side: check-in method. Left side: time and information. Idle banner on the left side only. | Owner's description, then "Left side only" | Check-in stays ready while the banner shows. | Screen sizes make it unusable. |
| D-007 | Interface style follows `naspad-pos`. | "i want this kind of ui" | Reuses a look the owner likes. Colours conflict with the standard: P-07. | P-07 is decided. |
| D-008 | Admin panel that can set attendance records, linked with everything else. | Owner's request | One shared source of records. | Scope changes. |
| D-009 | Users are staff, about 1,000. | "Staff"; "1000 maybe expected" | Sets the scale for matching, queues and registration. | The group or size changes. |
| D-010 | Face check-in should work and feel like [Glance](https://www.tryglance.app): hands-free scan, animated status pill, liveness, guided registration, matching on the device. | "i want the face reconigition use glance type of things" (2026-11-29) | Copy the experience and method only. Glance is Swift for Mac, and its repository credits InsightFace for its model, whose ready-made models are for non-commercial research. Glance unlocks one person's Mac; this system picks from about 1,000. | The face pilot shows the experience cannot be met. |
| D-011 | More than one idle banner. | "make the banner cna be more then one" | Up to 10, 8 seconds each, in upload order (builder's defaults). | Ordering or timing needs change. |
| D-012 | Flat, plain interface. Replaces the `naspad-pos` glass look of D-007 and part of P-07; the standard's colours stay. | "i thin k the ui so ai slop" | IBM Plex Sans replaces Inter; light is the default. The new look is the builder's answer and awaits the owner's opinion. | Owner review. |
| D-013 | The admin makes each screen's key and chooses a rotating code from a password app, or a long manual key to make the rotating code preferred. Web and desktop connect with either. | "rotating code ... long hash password", "use the one on password app", "the key was generate from admin that will ask for the rotating key or manual key" | Standard TOTP. The new computer enters screen name and code. QR drawn with `qrcode-generator` (MIT). Pasting the manual key stays allowed, for accessibility. | Owner review. |
| D-014 | The app opens on check-in. Tapping the logo 8 times pops up a code, then the admin panel. | "when we tap logo 8 times it will pop code then admin panel" | **Confirmed by the owner on 2026-11-29** ("Yes, keep it"): the "passkey" is the admin's name and password. A shorter shared code would be weaker; a device passkey (Touch ID) is possible later. The taps are not a security control. | Device passkeys or another sign-in are wanted. |
| D-015 | MITC is the main logo and main credit (Maitreyawira Innovation Technology Club). The admin panel credits MITC as maker, with Webtinous as supervising collaborator, linked to webtinous.com. This project's exception to the standard's required Webtinous branding on the product, including UI-03 and the logo and credit on the 404 page. | Owner's instruction with the MITC logo, 2026-11-29 | The 404 layout, wording, loop and colours still follow the standard. The standards files are unchanged. The logo is only trimmed and resized. | The owner or standards owner changes the branding. |
| D-016 | One institution with several **screen groups**. Each has its own screen key (shared by its computers), settings, banners, people, records and history. A new group starts from default, manual or a copy of another's settings and banners. A person belongs to one group, fixed when added. The time zone is institution-wide. One database, filtered by group. Replaces the per-screen key part of D-013. | "make it tied to specisif like there screen for teacher for student etc ... settings was different of every screen ... default or manual or copy"; approved with "yeah implement it" | Each computer still gets its own private key and can be removed alone. Students may change scale beyond D-009, and face data of minors needs a consent review before any face work. | A person needs two groups. |
| D-017 | Access control by account. **Whole admin:** everything; signs in with 3 fields (name, password, 64-character manual admin password). **Screen admin:** one group only; 2 fields. After 8 logo taps the sign-in decides which panel opens. On a connected computer, a screen admin of another group is refused. Approvers stay institution-wide. Extends D-014. | The owner's two-admin message and "access control" message, then "Yes, build that" | The server enforces it. The third field is a second secret, **not** a second sign-in factor on another device, so P-04's second step is still open. | Owner changes roles. |
| D-018 | Product name **Maitreyawira Attendance System**. A screen admin signs in with the **screen name** and password, so each group has one screen admin. MITC logo in the footer. Light/dark button at the top right, outside the box on login pages. A school photo behind the login panels. Changes the screen-admin fields of D-017. | "i do prffer screen name another then admin name", footer and branding message, "make this as the background of login panel", "the light/dark was outside the box top right" | The account keeps a name for change history. The owner wrote the brand without spaces; it is shown with spaces (builder's choice). The photo was added on 2026-11-29 from the owner's `MW_GEDUNG.png`: original in `assets/`, web copy in `web/public/login-background.jpg`. Confirm permission to use it before release. | Several screen admins per group are needed. |

## Accepted on 2026-11-29 as a starting point

Basis: asked "Should I use all my recommended answers for the choices needed before planning?", the owner replied "yeah buaild the foundation first, i will change more latter". The reply to the owner's choices also listed the defaults P-07, P-08, P-09, P-12 and P-14. Any of these may change later.

| ID | Accepted choice |
| --- | --- |
| P-01 | Check-in keeps working offline. Unsent records show Not updated. |
| P-02 | No face engine is adopted before a pilot with consenting staff. See the candidates below. |
| P-03 | One hosted server with HTTPS. Provider chosen before deployment. |
| P-04 | Own accounts, Admin and Approver roles, limited attempts, second sign-in step for admins. |
| P-05 | SQLite on desktop check-in computers, sensitive fields encrypted with a key protected by the operating system. |
| P-06 | Delete face data when a person leaves or withdraws consent. Keep no registration photos. |
| P-07 | DESIGN.MD colours with the `naspad-pos` layout and glass style. |
| P-08 | Light and dark modes. |
| P-09 | Hugeicons and Vite. |
| P-12 | Accessibility target WCAG 2.2 AA. |
| P-14 | Security basis OWASP ASVS 5.0, Level 2. |
| P-16 | Same screens on web and desktop. Web check-in needs an approved device and a connection. Offline is desktop only. |
| P-17 | Record check-in and check-out. One work schedule to start. |

### Face engine candidates for the pilot (none adopted)

| Candidate | Notes (licences read from each project's files or package listing on 2026-11-28 and 29) |
| --- | --- |
| MediaPipe face landmarks (Apache-2.0) for liveness cues, with OpenCV Zoo YuNet detection (MIT) and SFace recognition (Apache-2.0) | Closest to Glance's method and runs in web and desktop. Accuracy with 1,000 people is untested. |
| Human (MIT code) | Earlier first candidate. Model licences still need review. Latest code push seen was December 2025. |

## Still pending: needed before release

| ID | Question | Note |
| --- | --- | --- |
| P-10 | Which verified support contact goes on the 404 page? | Must come from the owner. Old addresses are not reused. |
| P-11 | Sign the Mac and Windows installers? | Costs money. Recommended for distributing to other computers. |
| P-13 | The folder is named `WebtinousQA`. The standard requires `webtinousQA`. Rename it? | Recommended: rename. Not changed yet. The collection's notes also mention a separate general copy, so confirm which this is. Best done before a Git repository is set up. |
| P-15 | Should agent instruction files (such as `CLAUDE.md`) be added and shared? MD.MD says to ask. | None exist yet. |

---

**Webtinous · by Continous Group**
