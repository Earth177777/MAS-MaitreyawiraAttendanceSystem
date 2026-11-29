# MAS Attendance: developer and handover guides

Guides for Maitreyawira Innovation Technology Club (MITC), who develop and look after this system. Start with the [main README](../README.md).

| Guide | Read it to |
| --- | --- |
| [Getting started](getting-started.md) | Run everything on one Mac, try it, and run the checks |
| [How it works](architecture.md) | Understand the parts, how screens and the desktop app connect, check-in, sign-in, the API and the security limits |
| [Database](database.md) | See every table, the diagram, and how migrations work |
| [Desktop builds](desktop-builds.md) | Build the `.dmg` and `.exe`, set each check-in computer up, and know the signing state |
| [Running it for real](deployment.md) | Put it on a school server with HTTPS, take backups and upgrade |

## Project records

The quality records follow the Webtinous standard and stay in [webtinousQA/](../webtinousQA/README.md):

- **Read [webtinousstandard.md](../webtinousQA/webtinousstandard.md) before changing anything.** It says which standard applies to which task.
- [Decision record](../webtinousQA/decisions/decision-record.md): what the owner decided, and what is still open.
- [Verification report](../webtinousQA/reports/foundation-verification.md): what was tested, what was not, and the release blockers.
- [Changelog](../webtinousQA/documentation/CHANGELOG.md) and [update log](../webtinousQA/documentation/UPDATELOG.md).

## Rules for changes

1. Write the test first and watch it fail, then make it pass. All checks pass with `scripts/check.sh` before a commit.
2. New database changes are new migration files. Never edit an old one.
3. Every new admin route goes through the role and group checks in `server/internal/httpapi/access.go`.
4. Never commit `.devdata/`, passwords, screen keys, real people's data or face data.
5. Record decisions and work in `webtinousQA/` as the standard describes, with real dates.

---

**Maitreyawira Innovation Technology Club** · Co-developed with **Webtinous · by Continous Group**
