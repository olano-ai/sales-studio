# Olano Sales Studio

Help insurance sales teams prepare better, practise their pitch, follow up consistently, and understand what helps them close suitable sales.

**Status:** Planning only. Version 0.1, 14 September 2026. This repository contains the proposed product and engineering specification. No application, deployment, integrations, or completed implementation is implied.

## Start here

Sales Studio connects the full relationship: a lead's profile, opportunities, personalised presentations, practice recordings, customer meetings, coaching feedback, follow-up messages, and eventual policies. Salespeople manage their own contacts. Managers can review the contacts, activity, and progress of their assigned teams.

| Document | What it defines |
| --- | --- |
| [Product specification](docs/01-product-specification.md) | Users, permissions, features, journeys, scope, business rules, and acceptance criteria |
| [UX and interface](docs/02-ux-and-interface.md) | Navigation, individual pages, mobile recording, visual direction, and accessibility |
| [Technical architecture](docs/03-technical-architecture.md) | Stack, hosting, modules, APIs, background jobs, environments, and operations |
| [Database and access model](docs/04-data-model.md) | Entities, relationships, ownership, state transitions, constraints, and security policies |
| [AI and recording specification](docs/05-ai-and-recording.md) | Product-grounded proposals, video/audio capture, timestamped feedback, scores, and evaluation |
| [Security and privacy](docs/06-security-and-privacy.md) | Login, tenant isolation, consent, retention, provider processing, insurance review, and threat controls |
| [Delivery plan and action items](docs/07-delivery-plan.md) | Phases, issue-ready backlog, dependencies, estimates, tests, release gates, and pilot measures |
| [Architecture decisions](docs/08-architecture-decisions.md) | Proposed decisions, reasons, alternatives, and triggers for revisiting them |
| [Sources and open decisions](docs/09-sources-and-open-decisions.md) | Official references, verification limits, assumptions, and decisions for the pilot |

## Main decisions

- **One contact record:** Leads and Customers are separate views. Conversion preserves the entire history; multiple opportunities and policies can belong to one contact.
- **Team access:** Advisers see their own contact book. Managers see their assigned teams. Each organisation is isolated from every other organisation.
- **Prepare before presenting:** AI uses a confirmed profile and an approved, versioned insurance product catalogue. Sparse profiles produce discovery material. Product-specific recommendations require fuller information and human review.
- **Practise and review real meetings:** Desktop and mobile capture, audio-only and file-upload fallbacks, timestamped coaching, linked follow-up sessions, and visible processing states.
- **Useful coaching:** Speech, content, and observable delivery feedback. No facial emotion inference, personality scoring, customer mind-reading, or automatic employment decisions.
- **Close with a clear next step:** Every active opportunity has an owner, stage, next action, and due date. Uploaded WhatsApp screenshots and emails support review and improved drafts.
- **Separate measures:** Coaching progress and observed sales outcomes are different metrics. Neither is a promise of a future sale.

## Recommended stack

Next.js and TypeScript for the responsive web application; Tailwind CSS and shadcn/ui for the interface; Supabase Auth, PostgreSQL, and private Storage in a specifically selected Singapore region; a separate Node.js media/AI worker with FFmpeg and Supabase Queues; Docker deployment on DigitalOcean App Platform in Singapore. AI providers sit behind replaceable interfaces, with an optional Olano adapter. See the [architecture](docs/03-technical-architecture.md) for rationale and constraints.

## Delivery outline

| Release | Outcome |
| --- | --- |
| P0 | Confirm the pilot, product sources, mobile capture feasibility, data requirements, and coaching benchmark |
| P1-P2 | Secure team accounts, contact books, opportunities, activities, and follow-up tasks |
| P3-P4 | Reviewed personalised decks, practice capture, and evidence-linked coaching; internal training beta |
| P5-P6 | Customer meeting review, outreach evidence, manager reporting, and hardened pilot MVP |
| P7 | Policy servicing and premium due-date tracking |
| P8 | Direct messaging/calendar integrations, advanced role-play, and further industries |

Planning estimate: **14-18 elapsed weeks to the pilot MVP**, assuming two experienced full-stack engineers, part-time design/QA, and an insurance subject-matter reviewer available throughout. This is an estimate for this scope, not a delivery commitment. The [backlog](docs/07-delivery-plan.md) defines the work and completion gates.

## How to use this plan

Review the open decisions, then implement one phase at a time. Turn the backlog rows into issues as each phase starts. Keep feature acceptance criteria, schema migrations, permission tests, and evidence for each release together. Changes to scope or architecture should update the corresponding decision record.

All example customers and sales information used during development must be synthetic. This repository must never contain customer recordings, production credentials, personal contact books, or licensed product documents without explicit distribution rights.
