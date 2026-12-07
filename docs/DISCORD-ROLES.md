# LoftLife Discord roles, permissions and channels

This is the generated reference for the official LoftLife Discord: the 41-role hierarchy, the permission matrix behind it, the seven department categories and how `/update` and `/setup` migrate an existing server onto it. The executable source of truth is [`discord-bot/lib/roles.mjs`](../discord-bot/lib/roles.mjs) and [`discord-bot/lib/layout.mjs`](../discord-bot/lib/layout.mjs); the tests in `discord-bot/test/roles.test.mjs` and `layout.test.mjs` assert every row below.

Design rule: the hierarchy reads as one continuous **pink → purple → blue** gradient, from `#FF4FA3` at Founder through the purple development tiers to the blue community tiers, with the neutral slate `#64748B` for Guest. Every one of the 41 roles has its own shade; no role reuses another role's colour.

## The 41-role ladder

Highest first. Discord position mirrors this order: `rank` 41 is Founder, `rank` 1 is Guest. `Hoisted` roles get their own member-list group.

| # | Role | Department | Colour | Hoisted | Discord permissions |
| --- | --- | --- | --- | --- | --- |
| 1 | **Founder** | Executive Leadership | `#FF4FA3` | yes | `Administrator` |
| 2 | **Co-Founder** | Executive Leadership | `#F956AD` | yes | `ManageGuild`, `ManageRoles`, `ManageChannels`, `ManageMessages`, `ModerateMembers`, `KickMembers`, `BanMembers`, `ManageThreads`, `ManageEvents`, `ManageWebhooks`, `ViewAuditLog`, `MentionEveryone` |
| 3 | **Executive Director** | Executive Leadership | `#F35FB7` | yes | `ManageRoles`, `ManageChannels`, `ManageMessages`, `ModerateMembers`, `KickMembers`, `BanMembers`, `ManageThreads`, `ManageEvents`, `ViewAuditLog` |
| 4 | **Director** | Executive Leadership | `#ED69C1` | yes | `ManageRoles`, `ManageChannels`, `ManageMessages`, `ModerateMembers`, `KickMembers`, `BanMembers`, `ManageThreads`, `ManageEvents`, `ViewAuditLog` |
| 5 | **Assistant Director** | Executive Leadership | `#E772CB` | yes | `ManageChannels`, `ManageMessages`, `ModerateMembers`, `ManageThreads`, `ManageEvents`, `ViewAuditLog` |
| 6 | **Head Developer** | Development Team | `#E17BD2` | yes | `ManageChannels`, `ManageThreads`, `ManageWebhooks`, `ViewAuditLog` |
| 7 | **Lead Developer** | Development Team | `#D985D9` | – | `ManageThreads`, `ViewAuditLog` |
| 8 | **Senior Developer** | Development Team | `#D08DDF` | – | `ManageThreads` |
| 9 | **Developer** | Development Team | `#C794E4` | – | none |
| 10 | **Junior Developer** | Development Team | `#BE9AE8` | – | none |
| 11 | **Frontend Developer** | Development Team | `#B69FEB` | – | none |
| 12 | **Backend Developer** | Development Team | `#ADA3ED` | – | none |
| 13 | **Game Systems Developer** | Development Team | `#A5A5EF` | – | none |
| 14 | **UI/UX Designer** | Development Team | `#9CA7F0` | – | none |
| 15 | **3D Artist** | Development Team | `#94A9F1` | – | none |
| 16 | **Technical Artist** | Development Team | `#8BAEF2` | – | none |
| 17 | **QA Lead** | Development Team | `#83B1F2` | – | `ManageThreads` |
| 18 | **QA Tester** | Development Team | `#7BB5F2` | – | none |
| 19 | **Head Administrator** | Administration | `#75B5F2` | yes | `ManageChannels`, `ManageMessages`, `ModerateMembers`, `KickMembers`, `BanMembers`, `ManageThreads`, `ViewAuditLog` |
| 20 | **Assistant Head Administrator** | Administration | `#6FB4F1` | – | `ManageChannels`, `ManageMessages`, `ModerateMembers`, `KickMembers`, `BanMembers`, `ManageThreads`, `ViewAuditLog` |
| 21 | **Senior Administrator** | Administration | `#69B2F0` | – | `ManageChannels`, `ManageMessages`, `ModerateMembers`, `KickMembers`, `BanMembers`, `ManageThreads`, `ViewAuditLog` |
| 22 | **Administrator** | Administration | `#63B0EF` | – | `ManageMessages`, `ModerateMembers`, `KickMembers`, `BanMembers`, `ManageThreads`, `ViewAuditLog` |
| 23 | **Junior Administrator** | Administration | `#5DAEED` | – | `ManageMessages`, `ModerateMembers`, `ManageThreads` |
| 24 | **Head Moderator** | Moderation | `#59ABEB` | yes | `ManageMessages`, `ModerateMembers`, `KickMembers`, `BanMembers`, `ManageThreads`, `ViewAuditLog` |
| 25 | **Senior Moderator** | Moderation | `#55A7E9` | – | `ManageMessages`, `ModerateMembers`, `KickMembers`, `BanMembers`, `ManageThreads` |
| 26 | **Moderator** | Moderation | `#51A3E7` | – | `ManageMessages`, `ModerateMembers`, `KickMembers`, `BanMembers`, `ManageThreads` |
| 27 | **Trial Moderator** | Moderation | `#4E9FE5` | – | `ManageMessages`, `ModerateMembers`, `ManageThreads` |
| 28 | **Head of Support** | Support Team | `#4B9BE3` | yes | `ManageThreads`, `ViewAuditLog` |
| 29 | **Assistant Head of Support** | Support Team | `#4897E1` | – | `ManageThreads` |
| 30 | **Senior Support** | Support Team | `#4593DF` | – | `ManageThreads` |
| 31 | **Support Agent** | Support Team | `#428FDD` | – | none |
| 32 | **Trial Support** | Support Team | `#408BDB` | – | none |
| 33 | **Community Manager** | Community & Operations | `#3E87D8` | yes | `ManageEvents`, `ManageThreads` |
| 34 | **Events Manager** | Community & Operations | `#3C83D5` | – | `ManageEvents` |
| 35 | **Event Team** | Community & Operations | `#3A7FD2` | – | none |
| 36 | **Content Creator** | Community & Operations | `#397BCF` | – | none |
| 37 | **Partnership Manager** | Community & Operations | `#3977CC` | – | none |
| 38 | **Verified Member** | Community Members | `#3873C9` | yes | none |
| 39 | **LoftLife Member** | Community Members | `#386FC6` | yes | none |
| 40 | **Player** | Community Members | `#396BC2` | yes | none |
| 41 | **Guest** | Community Members | `#64748B` | yes | none |

### Working roles outside the ladder

Three roles are driven by the platform or by the member, not by staff appointment. They are created and normalized by `/update` but deliberately excluded from the 41-role ordering and grant no permissions:

| Role | Colour | Granted by | Purpose |
| --- | --- | --- | --- |
| **City Creator** | `#A5A5EF` | LoftLife backend (approved city ownership) | Approved LoftLife city owner — granted by the platform only |
| **Event Notifications** | `#B69FEB` | The member in `#choose-your-roles` | Opt in to upcoming LoftLife community events |
| **Update Notifications** | `#7BB5F2` | The member in `#choose-your-roles` | Opt in to LoftLife development and release updates |

## Department responsibilities

### Executive Leadership

- **Founder** — Owns the project and the server; the only role with Administrator.
- **Co-Founder** — Shares ownership authority with the Founder, including role and server settings.
- **Executive Director** — Runs organisational direction, department heads and staff appointments.
- **Director** — Owns a department end to end and approves its staff changes.
- **Assistant Director** — Supports a Director and covers delegated leadership duties.

### Development Team

- **Head Developer** — Coordinates development, technical configuration and deployment visibility. No moderation or member-ban powers.
- **Lead Developer** — Leads an engineering area, reviews code and coordinates developers.
- **Senior Developer** — Reviews code and owns project areas as authorised.
- **Developer** — Works assigned development resources and code reviews.
- **Junior Developer** — Limited development resources under review.
- **Frontend Developer** — Frontend project access: UI implementation and client work.
- **Backend Developer** — Backend and API project access. Credentials stay separately controlled.
- **Game Systems Developer** — Game systems, simulation and economy resources.
- **UI/UX Designer** — Design and interface resources, reviews and specifications.
- **3D Artist** — 3D art and asset pipeline resources.
- **Technical Artist** — Asset pipeline, shaders, optimisation and art tooling.
- **QA Lead** — Coordinates testing, owns QA reporting and release sign-off.
- **QA Tester** — Files and tracks test reports in assigned testing channels.

### Administration

- **Head Administrator** — Coordinates administrators, reviews escalated moderation and staff reports, escalates to leadership. Not Founder-level access.
- **Assistant Head Administrator** — Assists the Head Administrator and covers delegated administrative duties.
- **Senior Administrator** — Handles complex administrative cases and helps coordinate staff.
- **Administrator** — Handles routine administration, reports and member escalations.
- **Junior Administrator** — Limited administrative duties under supervision; no kick or ban.

### Moderation

- **Head Moderator** — Runs moderation, appeals and the moderation log.
- **Senior Moderator** — Handles serious cases and mentors moderators.
- **Moderator** — Enforces the rules: warns, timeouts, kicks, bans and message cleanup.
- **Trial Moderator** — Supervised moderation: timeouts and message cleanup, no kicks or bans.

### Support Team

- **Head of Support** — Runs support workflows, ticket queues and support reporting.
- **Assistant Head of Support** — Assists the Head of Support and covers delegated queues.
- **Senior Support** — Handles complex tickets and mentors support agents.
- **Support Agent** — Answers member questions and works assigned tickets.
- **Trial Support** — Supervised support: member questions and shadowing tickets.

### Community & Operations

- **Community Manager** — Runs community programmes, events and the content team. No staff powers.
- **Events Manager** — Plans and schedules community events.
- **Event Team** — Runs events on the day in the event channels.
- **Content Creator** — Produces community content and media assets.
- **Partnership Manager** — Manages partner relationships and partnership requests.

### Community Members

- **Verified Member** — Linked a LoftLife account; granted by the bot only.
- **LoftLife Member** — Baseline community role; granted by the bot only.
- **Player** — Plays LoftLife; granted from live account state.
- **Guest** — Not linked or not currently playing; granted by the bot only.

## Permission policy

- `Administrator` is granted to **Founder only**. No other role, staff included, receives it.
- `ManageGuild` is Co-Founder only; Founder holds it through `Administrator`.
- `ManageRoles` belongs to Executive Leadership (Co-Founder through Assistant Director) so staff appointments stay an executive act. Head Administrator coordinates administration but cannot assign roles and has no Founder-level access.
- Development tiers carry technical coordination bits only (`ManageChannels`, `ManageThreads`, `ManageWebhooks`, `ViewAuditLog` at the top). **No development role has `KickMembers`, `BanMembers` or `ModerateMembers`**, and the bot refuses moderation commands from development tiers by policy, not just by Discord bits.
- Administration and Moderation carry the member-management bits. Junior Administrator and Trial Moderator are deliberately limited to `ManageMessages`, `ModerateMembers` and `ManageThreads` — no kick, no ban.
- Support carries thread management for ticket queues; Community & Operations carries event/thread coordination. Neither can moderate members.
- Community tiers (`Verified Member`, `LoftLife Member`, `Player`, `Guest`), `City Creator` and both notification roles carry **no permissions at all**. Access comes from channel overwrites.
- Commands enforce rank **and** capability server-side: `/ban` needs a tier that holds `BanMembers`, `/kick` needs `KickMembers`. A Junior Administrator outranks a Moderator but still cannot ban.

Credentials are not roles. Cloudflare tokens, database URLs and production deployment access stay in the host secret store; a `Developer` or `Head Developer` role never exposes them.

## Categories and channels

Private categories: **EXECUTIVE HEADQUARTERS**, **DEVELOPMENT HEADQUARTERS**, **ADMINISTRATION**, **MODERATION**, **SUPPORT**, **COMMUNITY & OPERATIONS**. Their category overwrite denies @everyone; every channel inside re-asserts its own access on every /setup run, so a manually widened overwrite is corrected.

### EXECUTIVE HEADQUARTERS

| Channel | @everyone | Role access | Notes |
| --- | --- | --- | --- |
| `#executive-chat` | none | Assistant Director (write)<br>Co-Founder (write)<br>Director (write)<br>Executive Director (write)<br>Founder (write) | reuses `#founder-headquarters` |
| `#executive-announcements` | none | Founder (manage)<br>Assistant Director (read)<br>Director (read)<br>Co-Founder (write)<br>Executive Director (write) | reuses `#directors-room` |
| `#leadership-meetings` | none | Assistant Director (write)<br>Co-Founder (write)<br>Director (write)<br>Executive Director (write)<br>Founder (write) | reuses `#management-office` |
| `#executive-logs` | none | Founder (manage)<br>Assistant Director (read)<br>Co-Founder (read)<br>Director (read)<br>Executive Director (read) | — |

### DEVELOPMENT HEADQUARTERS

| Channel | @everyone | Role access | Notes |
| --- | --- | --- | --- |
| `#developer-chat` | none | Assistant Director (read)<br>Co-Founder (read)<br>Director (read)<br>Executive Director (read)<br>Founder (read)<br>3D Artist (write)<br>Backend Developer (write)<br>Developer (write)<br>Frontend Developer (write)<br>Game Systems Developer (write)<br>Head Developer (write)<br>Junior Developer (write)<br>Lead Developer (write)<br>QA Lead (write)<br>QA Tester (write)<br>Senior Developer (write)<br>Technical Artist (write)<br>UI/UX Designer (write) | — |
| `#development-announcements` | none | 3D Artist (read)<br>Assistant Director (read)<br>Backend Developer (read)<br>Co-Founder (read)<br>Developer (read)<br>Director (read)<br>Executive Director (read)<br>Founder (read)<br>Frontend Developer (read)<br>Game Systems Developer (read)<br>Junior Developer (read)<br>QA Lead (read)<br>QA Tester (read)<br>Senior Developer (read)<br>Technical Artist (read)<br>UI/UX Designer (read)<br>Head Developer (write)<br>Lead Developer (write) | — |
| `#development-roadmap` | none | 3D Artist (read)<br>Assistant Director (read)<br>Backend Developer (read)<br>Co-Founder (read)<br>Developer (read)<br>Director (read)<br>Executive Director (read)<br>Founder (read)<br>Frontend Developer (read)<br>Game Systems Developer (read)<br>Junior Developer (read)<br>QA Lead (read)<br>QA Tester (read)<br>Senior Developer (read)<br>Technical Artist (read)<br>UI/UX Designer (read)<br>Head Developer (write)<br>Lead Developer (write) | — |
| `#bug-reports` | write | Head Moderator (read)<br>Moderator (read)<br>Senior Moderator (read)<br>Trial Moderator (read)<br>3D Artist (write)<br>Backend Developer (write)<br>Developer (write)<br>Frontend Developer (write)<br>Game Systems Developer (write)<br>Head Developer (write)<br>Junior Developer (write)<br>Lead Developer (write)<br>QA Lead (write)<br>QA Tester (write)<br>Senior Developer (write)<br>Technical Artist (write)<br>UI/UX Designer (write) | reuses `#technical-support` |
| `#feature-requests` | write | Head Moderator (read)<br>Moderator (read)<br>Senior Moderator (read)<br>Trial Moderator (read)<br>3D Artist (write)<br>Backend Developer (write)<br>Developer (write)<br>Frontend Developer (write)<br>Game Systems Developer (write)<br>Head Developer (write)<br>Junior Developer (write)<br>Lead Developer (write)<br>QA Lead (write)<br>QA Tester (write)<br>Senior Developer (write)<br>Technical Artist (write)<br>UI/UX Designer (write) | — |
| `#code-reviews` | none | Assistant Director (read)<br>Co-Founder (read)<br>Director (read)<br>Executive Director (read)<br>Founder (read)<br>3D Artist (write)<br>Backend Developer (write)<br>Developer (write)<br>Frontend Developer (write)<br>Game Systems Developer (write)<br>Head Developer (write)<br>Junior Developer (write)<br>Lead Developer (write)<br>QA Lead (write)<br>QA Tester (write)<br>Senior Developer (write)<br>Technical Artist (write)<br>UI/UX Designer (write) | — |
| `#testing-and-qa` | none | Assistant Director (read)<br>Co-Founder (read)<br>Director (read)<br>Executive Director (read)<br>Founder (read)<br>3D Artist (write)<br>Backend Developer (write)<br>Developer (write)<br>Frontend Developer (write)<br>Game Systems Developer (write)<br>Head Developer (write)<br>Junior Developer (write)<br>Lead Developer (write)<br>QA Lead (write)<br>QA Tester (write)<br>Senior Developer (write)<br>Technical Artist (write)<br>UI/UX Designer (write) | — |
| `#releases-and-deployments` | none | 3D Artist (read)<br>Assistant Director (read)<br>Backend Developer (read)<br>Co-Founder (read)<br>Developer (read)<br>Director (read)<br>Executive Director (read)<br>Founder (read)<br>Frontend Developer (read)<br>Game Systems Developer (read)<br>Junior Developer (read)<br>QA Lead (read)<br>QA Tester (read)<br>Senior Developer (read)<br>Technical Artist (read)<br>UI/UX Designer (read)<br>Head Developer (write)<br>Lead Developer (write) | — |

### ADMINISTRATION

| Channel | @everyone | Role access | Notes |
| --- | --- | --- | --- |
| `#admin-chat` | none | Assistant Director (read)<br>Co-Founder (read)<br>Director (read)<br>Executive Director (read)<br>Founder (read)<br>Administrator (write)<br>Assistant Head Administrator (write)<br>Head Administrator (write)<br>Junior Administrator (write)<br>Senior Administrator (write) | reuses `#administrator-headquarters` |
| `#admin-announcements` | none | Administrator (read)<br>Junior Administrator (read)<br>Senior Administrator (read)<br>Assistant Director (write)<br>Assistant Head Administrator (write)<br>Co-Founder (write)<br>Director (write)<br>Executive Director (write)<br>Founder (write)<br>Head Administrator (write) | reuses `#staff-announcements` |
| `#admin-reports` | none | Assistant Director (read)<br>Co-Founder (read)<br>Director (read)<br>Executive Director (read)<br>Founder (read)<br>Head Moderator (read)<br>Moderator (read)<br>Senior Moderator (read)<br>Trial Moderator (read)<br>Administrator (write)<br>Assistant Head Administrator (write)<br>Head Administrator (write)<br>Junior Administrator (write)<br>Senior Administrator (write) | — |
| `#staff-applications` | none | Assistant Director (read)<br>Co-Founder (read)<br>Director (read)<br>Executive Director (read)<br>Founder (read)<br>Administrator (write)<br>Assistant Head Administrator (write)<br>Head Administrator (write)<br>Junior Administrator (write)<br>Senior Administrator (write) | — |
| `#administrative-logs` | none | Administrator (read)<br>Assistant Director (read)<br>Assistant Head Administrator (read)<br>Co-Founder (read)<br>Director (read)<br>Executive Director (read)<br>Founder (read)<br>Junior Administrator (read)<br>Senior Administrator (read)<br>Head Administrator (write) | reuses `#internal-operations` |

### MODERATION

| Channel | @everyone | Role access | Notes |
| --- | --- | --- | --- |
| `#moderator-chat` | none | Administrator (read)<br>Assistant Director (read)<br>Assistant Head Administrator (read)<br>Co-Founder (read)<br>Director (read)<br>Executive Director (read)<br>Founder (read)<br>Head Administrator (read)<br>Junior Administrator (read)<br>Senior Administrator (read)<br>Head Moderator (write)<br>Moderator (write)<br>Senior Moderator (write)<br>Trial Moderator (write) | reuses `#moderator-headquarters` |
| `#moderation-reports` | none | Administrator (read)<br>Assistant Director (read)<br>Assistant Head Administrator (read)<br>Co-Founder (read)<br>Director (read)<br>Executive Director (read)<br>Founder (read)<br>Head Administrator (read)<br>Junior Administrator (read)<br>Senior Administrator (read)<br>Head Moderator (write)<br>Moderator (write)<br>Senior Moderator (write)<br>Trial Moderator (write) | reuses `#member-reports` |
| `#moderation-logs` | none | Administrator (manage)<br>Assistant Head Administrator (manage)<br>Head Administrator (manage)<br>Junior Administrator (manage)<br>Senior Administrator (manage)<br>Assistant Director (read)<br>Co-Founder (read)<br>Director (read)<br>Executive Director (read)<br>Founder (read)<br>Moderator (read)<br>Senior Moderator (read)<br>Trial Moderator (read)<br>Head Moderator (write) | reuses `#mod-log` |
| `#member-appeals` | none | Administrator (read)<br>Assistant Director (read)<br>Assistant Head Administrator (read)<br>Co-Founder (read)<br>Director (read)<br>Executive Director (read)<br>Founder (read)<br>Head Administrator (read)<br>Junior Administrator (read)<br>Senior Administrator (read)<br>Head Moderator (write)<br>Moderator (write)<br>Senior Moderator (write)<br>Trial Moderator (write) | — |

### SUPPORT

| Channel | @everyone | Role access | Notes |
| --- | --- | --- | --- |
| `#support-chat` | none | Administrator (read)<br>Assistant Director (read)<br>Assistant Head Administrator (read)<br>Co-Founder (read)<br>Director (read)<br>Executive Director (read)<br>Founder (read)<br>Head Administrator (read)<br>Junior Administrator (read)<br>Senior Administrator (read)<br>Assistant Head of Support (write)<br>Head of Support (write)<br>Senior Support (write)<br>Support Agent (write)<br>Trial Support (write) | reuses `#support-headquarters` |
| `#support-tickets` | none | Administrator (read)<br>Assistant Director (read)<br>Assistant Head Administrator (read)<br>Co-Founder (read)<br>Director (read)<br>Executive Director (read)<br>Founder (read)<br>Head Administrator (read)<br>Junior Administrator (read)<br>Senior Administrator (read)<br>Assistant Head of Support (write)<br>Head of Support (write)<br>Senior Support (write)<br>Support Agent (write)<br>Trial Support (write) | — |
| `#support-logs` | none | Administrator (read)<br>Assistant Director (read)<br>Assistant Head Administrator (read)<br>Assistant Head of Support (read)<br>Co-Founder (read)<br>Director (read)<br>Executive Director (read)<br>Founder (read)<br>Head Administrator (read)<br>Junior Administrator (read)<br>Senior Administrator (read)<br>Senior Support (read)<br>Support Agent (read)<br>Trial Support (read)<br>Head of Support (write) | — |
| `#member-questions` | write | Assistant Head of Support (manage)<br>Head Moderator (manage)<br>Head of Support (manage)<br>Moderator (manage)<br>Senior Moderator (manage)<br>Senior Support (manage)<br>Support Agent (manage)<br>Trial Moderator (manage)<br>Trial Support (manage) | reuses `#member-support`, `#support`; slowmode 15s |

### COMMUNITY & OPERATIONS

| Channel | @everyone | Role access | Notes |
| --- | --- | --- | --- |
| `#community-chat` | none | Administrator (read)<br>Assistant Director (read)<br>Assistant Head Administrator (read)<br>Co-Founder (read)<br>Director (read)<br>Executive Director (read)<br>Founder (read)<br>Head Administrator (read)<br>Junior Administrator (read)<br>Senior Administrator (read)<br>Community Manager (write)<br>Content Creator (write)<br>Event Team (write)<br>Events Manager (write)<br>Partnership Manager (write) | — |
| `#event-planning` | none | Assistant Director (read)<br>Co-Founder (read)<br>Director (read)<br>Executive Director (read)<br>Founder (read)<br>Community Manager (write)<br>Content Creator (write)<br>Event Team (write)<br>Events Manager (write)<br>Partnership Manager (write) | — |
| `#event-announcements` | read | Assistant Director (manage)<br>Co-Founder (manage)<br>Director (manage)<br>Executive Director (manage)<br>Founder (manage)<br>Community Manager (write)<br>Content Creator (write)<br>Event Team (write)<br>Events Manager (write)<br>Partnership Manager (write) | — |
| `#content-team` | none | Assistant Director (read)<br>Co-Founder (read)<br>Director (read)<br>Executive Director (read)<br>Founder (read)<br>Community Manager (write)<br>Content Creator (write)<br>Event Team (write)<br>Events Manager (write)<br>Partnership Manager (write) | — |
| `#partnerships` | none | Administrator (read)<br>Assistant Director (read)<br>Assistant Head Administrator (read)<br>Co-Founder (read)<br>Director (read)<br>Executive Director (read)<br>Founder (read)<br>Head Administrator (read)<br>Junior Administrator (read)<br>Senior Administrator (read)<br>Community Manager (write)<br>Content Creator (write)<br>Event Team (write)<br>Events Manager (write)<br>Partnership Manager (write) | — |
| `#city-creators` | none | Administrator (manage)<br>Assistant Head Administrator (manage)<br>Head Administrator (manage)<br>Junior Administrator (manage)<br>Senior Administrator (manage)<br>Assistant Director (read)<br>Co-Founder (read)<br>Director (read)<br>Executive Director (read)<br>Founder (read)<br>City Creator (write) | — |
| `#community-events` | read | Head Moderator (manage)<br>Moderator (manage)<br>Senior Moderator (manage)<br>Trial Moderator (manage)<br>Event Team (write)<br>Events Manager (write) | reuses `#events` |

### PUBLIC COMMUNITY

| Channel | @everyone | Role access | Notes |
| --- | --- | --- | --- |
| `#welcome` | read | Assistant Director (manage)<br>Co-Founder (manage)<br>Director (manage)<br>Executive Director (manage)<br>Founder (manage)<br>Head Moderator (manage)<br>Moderator (manage)<br>Senior Moderator (manage)<br>Trial Moderator (manage) | — |
| `#rules` | read | Assistant Director (manage)<br>Co-Founder (manage)<br>Director (manage)<br>Executive Director (manage)<br>Founder (manage)<br>Head Moderator (manage)<br>Moderator (manage)<br>Senior Moderator (manage)<br>Trial Moderator (manage) | — |
| `#announcements` | read | Assistant Director (manage)<br>Co-Founder (manage)<br>Director (manage)<br>Executive Director (manage)<br>Founder (manage) | — |
| `#updates` | read | Assistant Director (manage)<br>Co-Founder (manage)<br>Director (manage)<br>Executive Director (manage)<br>Founder (manage)<br>3D Artist (write)<br>Backend Developer (write)<br>Developer (write)<br>Frontend Developer (write)<br>Game Systems Developer (write)<br>Head Developer (write)<br>Junior Developer (write)<br>Lead Developer (write)<br>QA Lead (write)<br>QA Tester (write)<br>Senior Developer (write)<br>Technical Artist (write)<br>UI/UX Designer (write) | reuses `#loftlife-updates` |
| `#general-chat` | write | Head Moderator (manage)<br>Moderator (manage)<br>Senior Moderator (manage)<br>Trial Moderator (manage) | — |
| `#introductions` | write | Head Moderator (manage)<br>Moderator (manage)<br>Senior Moderator (manage)<br>Trial Moderator (manage) | — |
| `#suggestions` | write | Community Manager (manage)<br>Content Creator (manage)<br>Event Team (manage)<br>Events Manager (manage)<br>Head Moderator (manage)<br>Moderator (manage)<br>Partnership Manager (manage)<br>Senior Moderator (manage)<br>Trial Moderator (manage) | — |
| `#game-discussion` | write | Head Moderator (manage)<br>Moderator (manage)<br>Senior Moderator (manage)<br>Trial Moderator (manage) | — |
| `#choose-your-roles` | read | Head Moderator (manage)<br>Moderator (manage)<br>Senior Moderator (manage)<br>Trial Moderator (manage) | — |
| `#account-linking` | read | Administrator (manage)<br>Assistant Head Administrator (manage)<br>Assistant Head of Support (manage)<br>Head Administrator (manage)<br>Head of Support (manage)<br>Junior Administrator (manage)<br>Senior Administrator (manage)<br>Senior Support (manage)<br>Support Agent (manage)<br>Trial Support (manage) | — |

### VOICE LOUNGES

| Channel | @everyone | Role access | Notes |
| --- | --- | --- | --- |
| `#voice-rooms` | read | Head Moderator (manage)<br>Moderator (manage)<br>Senior Moderator (manage)<br>Trial Moderator (manage) | — |
| `#create-lobby` | write | — | voice |

`#bug-reports` and `#feature-requests` live inside the private Development category but explicitly allow @everyone to read and write: they are the public intake, and the category deny is overridden at channel level.

## Migration map

Existing servers are migrated in place. Aliases are renamed (same role ID, members and overwrites kept); duplicates are folded into the canonical tier, verified member by member, and only then deleted. Nothing with history is deleted, and integration-managed roles are never removed.

| Old name | Becomes |
| --- | --- |
| Founders | Founder |
| Directors | Director |
| Management | Executive Director |
| Administrators | Administrator |
| Administrator | Administrator |
| Moderators | Moderator |
| Support Team | Support Agent |
| Support | Support Agent |
| Member | LoftLife Member |
| Events | Event Team |
| LoftLife Administration | Executive Director — Folded into Executive Leadership |
| Head Admin | Head Administrator — Short form of Head Administrator |
| Creator Community | nothing (kept while any member still holds it) — Replaced by City Creator, which the LoftLife backend authorizes |
| Game Nights | Event Notifications — Replaced by the Event Notifications opt-in role |
| Development Updates | Update Notifications — Replaced by the Update Notifications opt-in role |

Channel names are reused through the same mechanism: `#founder-headquarters` → `#executive-chat`, `#directors-room` → `#executive-announcements`, `#management-office` → `#leadership-meetings`, `#administrator-headquarters` → `#admin-chat`, `#staff-announcements` → `#admin-announcements`, `#internal-operations` → `#administrative-logs`, `#moderator-headquarters` → `#moderator-chat`, `#member-reports` → `#moderation-reports`, `#mod-log` → `#moderation-logs`, `#support-headquarters` → `#support-chat`, `#member-support` → `#member-questions`, `#technical-support` → `#bug-reports`, `#loftlife-updates` → `#updates`, `#events` → `#community-events`. Renaming keeps channel IDs, pins and message history.

## Applying the overhaul

1. **Back up first.** Server Settings → Roles → export/screenshot the current order, and keep the channel list. `/update` never deletes a role that still has members or is integration-managed, but a backup is the only way to reverse a deliberate manual decision.
2. Place the **LoftLife bot role above every department role it must manage, but below Founder and Co-Founder**. Discord will not let a bot assign or move a role above its own highest role, so Founder and Co-Founder stay above the bot and `/update` leaves them untouched (it names them in its reply).
3. Run `/update` (owner or Founder). It creates the 41 roles plus the three working roles, renames aliases in place, migrates obsolete roles, applies exact colours and permissions, and then reads Discord back to verify order and bitfields.
4. If Discord had no room for 41 new positions on the first run, the reply says so: drag the bot role to the top and run `/update` again. The second run applies the order.
5. Run `/setup` (owner or Founder). It reuses and renames existing channels, moves them into the seven department categories, re-asserts every overwrite, posts or edits the branded embeds and the notification picker, and reports any access mismatch.
6. Re-run both. A second run must report no created roles or channels — that is the idempotency check.

## Verification checklist

- [ ] All 41 roles exist, in the order in the table, each with its exact `#RRGGBB` colour.
- [ ] `Founder` is the only role with `Administrator`; `Head Administrator` has no `Administrator`, `ManageGuild` or `ManageRoles`.
- [ ] `Head Developer` and every development role lack kick/ban/moderation bits, and the bot refuses `/warn` from a development tier.
- [ ] Private categories and channels deny @everyone; `#bug-reports`, `#feature-requests` and the public channels stay readable.
- [ ] `/update` and `/setup` run twice with no duplicates.
- [ ] Promotions and demotions through `/link`, `/sync` and the platform remove stale staff roles.
- [ ] Existing member assignments survive alias renames and channel moves.
