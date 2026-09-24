You are a senior full-stack engineer, backend architect, product designer, and security engineer.

Build a **production-quality personal Gmail management and intelligence platform** that connects to my own Gmail account and gives me a modern dashboard to analyze my mailbox, search emails, understand activity, manage contacts, and send highly personalized individual emails to a list of recipients.

This is a **personal/private application**, not a public SaaS platform.

The goal is to create something much more powerful than a simple Gmail clone:

**Gmail → synchronized local data → analytics → search → contact intelligence → personalized email campaigns → sending control → campaign analytics**

The application should feel like a premium internal productivity tool.

---

# 1. PRODUCT NAME

Use a professional name such as:

**MailPulse**

Subtitle:

**Personal Gmail Intelligence & Outreach Console**

The name can be changed later.

---

# 2. CORE REQUIREMENTS

The application must:

1. Connect securely to Gmail using Google OAuth 2.0.
2. Synchronize Gmail messages and metadata.
3. Display a complete mailbox analytics dashboard.
4. Show received vs sent email statistics.
5. Show unread/read statistics.
6. Show inbox activity over time.
7. Show labels/categories.
8. Show top senders and recipients.
9. Show conversation/thread statistics.
10. Provide powerful email search and filtering.
11. Display detailed email/thread information.
12. Automatically synchronize new Gmail activity.
13. Allow importing contacts from CSV/XLSX.
14. Allow creating and managing contact lists.
15. Allow creating personalized email templates.
16. Support variables such as:
   - {{first_name}}
   - {{last_name}}
   - {{company}}
   - {{position}}
   - {{email}}
   - {{custom_message}}
17. Generate one individualized email per recipient.
18. Never send the entire contact list using CC/BCC.
19. Provide a preview for every generated email.
20. Provide a campaign review screen before sending.
21. Allow sending immediately or scheduling campaigns.
22. Provide sending progress.
23. Record success/failure for every recipient.
24. Allow pause/resume/cancel for campaigns.
25. Show campaign statistics.
26. Detect replies associated with sent campaign emails when technically possible.
27. Provide complete logs and error handling.
28. Protect Gmail credentials/tokens.
29. Respect Gmail API quotas and sending limits.
30. Provide a clean, fast, responsive, premium UI.

Do NOT build a fake Gmail interface.

The application should use the **real Gmail API**.

---

# 3. RECOMMENDED STACK

Use a modern architecture.

## Frontend

- Next.js
- React
- TypeScript
- Tailwind CSS
- shadcn/ui or another high-quality component system
- Recharts / ECharts for analytics
- TanStack Query
- React Hook Form
- Zod
- Lucide icons
- Dark/light mode

Use a premium SaaS-style dashboard aesthetic.

## Backend

Use:

- Python 3.12+
- FastAPI
- Pydantic
- SQLAlchemy
- Alembic
- PostgreSQL
- Redis for queues/caching where useful
- Celery or a lightweight async task architecture for synchronization/campaign jobs

## Gmail integration

Use:

- Gmail API
- Google OAuth 2.0
- official Google API libraries

Do not scrape Gmail.

Do not use username/password authentication.

Do not store the Gmail password.

Use OAuth access/refresh tokens securely.

---

# 4. ARCHITECTURE

Create a clean monorepo:

```text
mailpulse/
│
├── apps/
│   ├── web/
│   │   ├── app/
│   │   ├── components/
│   │   ├── hooks/
│   │   ├── lib/
│   │   ├── services/
│   │   └── types/
│   │
│   └── api/
│       ├── app/
│       │   ├── api/
│       │   ├── core/
│       │   ├── db/
│       │   ├── models/
│       │   ├── schemas/
│       │   ├── services/
│       │   ├── gmail/
│       │   ├── analytics/
│       │   ├── campaigns/
│       │   └── workers/
│       │
│       └── tests/
│
├── packages/
│   ├── shared-types/
│   └── config/
│
├── infrastructure/
│   ├── docker/
│   └── postgres/
│
├── scripts/
├── docs/
├── .env.example
├── docker-compose.yml
└── README.md
```

Keep the architecture modular.

Separate:

- Gmail integration
- synchronization
- analytics
- contact management
- campaign management
- email rendering
- sending
- scheduling
- persistence
- frontend UI

Do not create a giant monolithic service.

---

# 5. GOOGLE OAUTH

Implement secure Gmail OAuth.

Required behavior:

```text
Login / Connect Gmail
        ↓
Google OAuth consent
        ↓
Authorization code
        ↓
Backend
        ↓
Access token + refresh token
        ↓
Encrypted persistence
        ↓
Gmail API access
```

Use the minimum scopes required.

Potential Gmail scopes:

```text
openid
email
https://www.googleapis.com/auth/gmail.readonly
https://www.googleapis.com/auth/gmail.send
https://www.googleapis.com/auth/gmail.labels
```

Only request broader permissions such as `gmail.modify` when genuinely required by a feature.

Create:

```text
GET /auth/google/login
GET /auth/google/callback
POST /auth/google/disconnect
GET /auth/google/status
```

The frontend should show:

```text
Gmail connected
[email address]
Last synchronization
Token status
Disconnect Gmail
```

Never expose refresh tokens to the browser.

---

# 6. DATABASE MODEL

Design a robust PostgreSQL schema.

At minimum create:

## Account

```text
id
google_account_id
email
display_name
access_token_encrypted
refresh_token_encrypted
token_expiry
created_at
updated_at
```

## EmailMessage

```text
id
gmail_message_id
thread_id
internal_date
from_email
from_name
to_emails
cc_emails
bcc_emails
subject
snippet
body_text
body_html
direction
is_read
is_starred
has_attachments
size
created_at
updated_at
```

Direction:

```text
INBOUND
OUTBOUND
```

## EmailThread

```text
id
gmail_thread_id
subject
participants
message_count
first_message_at
last_message_at
is_inbox
is_read
created_at
updated_at
```

## Label

```text
id
gmail_label_id
name
type
```

## MessageLabel

```text
message_id
label_id
```

## Contact

```text
id
email
first_name
last_name
company
position
phone
linkedin_url
website
notes
source
created_at
updated_at
```

## ContactList

```text
id
name
description
created_at
updated_at
```

## ContactListMember

```text
contact_list_id
contact_id
```

## EmailTemplate

```text
id
name
subject_template
body_template
variables
created_at
updated_at
```

## Campaign

```text
id
name
template_id
status
scheduled_at
started_at
completed_at
total_recipients
sent_count
failed_count
replied_count
created_at
updated_at
```

Statuses:

```text
DRAFT
SCHEDULED
RUNNING
PAUSED
COMPLETED
CANCELLED
FAILED
```

## CampaignRecipient

```text
id
campaign_id
contact_id
personalized_subject
personalized_body
gmail_message_id
status
error_message
sent_at
reply_detected_at
created_at
updated_at
```

Statuses:

```text
PENDING
PROCESSING
SENT
FAILED
SKIPPED
REPLIED
```

## SyncState

```text
id
account_id
history_id
last_full_sync
last_incremental_sync
```

---

# 7. GMAIL SYNCHRONIZATION

Implement two synchronization modes.

## Initial synchronization

When Gmail is first connected:

1. Retrieve mailbox metadata.
2. Retrieve message IDs.
3. Fetch relevant message data.
4. Normalize messages.
5. Save them locally.
6. Build thread relationships.
7. Save labels.
8. Calculate analytics.

Do not load everything into memory.

Use pagination.

Process messages in batches.

---

# 8. INCREMENTAL SYNCHRONIZATION

Do not repeatedly download the entire mailbox.

Use the Gmail History API.

Maintain the last known Gmail history ID.

Example:

```text
last_history_id
        ↓
history.list
        ↓
new / changed messages
        ↓
update local database
```

Handle:

- newly received email
- sent email
- read/unread change
- label change
- deleted message
- thread updates

Create:

```text
POST /sync/full
POST /sync/incremental
GET /sync/status
```

Also provide an optional Gmail `watch`-based mechanism when appropriate.

---

# 9. DASHBOARD

The dashboard is the heart of the application.

Create a highly polished analytics dashboard.

Header:

```text
Good evening, Mohamed

Gmail Intelligence
Last synchronized: 2 minutes ago

[Sync now]
```

Top KPI cards:

```text
Total Emails
Received
Sent
Unread
Threads
Contacts
```

Then:

## Email Activity

Interactive time-series chart:

```text
Received
Sent
Total
```

Filters:

```text
7 days
30 days
90 days
6 months
1 year
Custom
```

---

# 10. MORE DASHBOARD METRICS

Calculate:

### Inbox

- total inbox emails
- unread emails
- read emails
- starred
- important
- archived
- trash
- spam when accessible

### Sending

- emails sent
- emails sent today
- emails sent this week
- emails sent this month

### Receiving

- emails received today
- this week
- this month
- average received per day

### Conversations

- total threads
- active threads
- average messages per thread
- longest threads
- recently active threads

### People

- unique senders
- unique recipients
- top correspondents
- new contacts
- most contacted people

### Response analytics

Where reliably inferable from message/thread relationships:

- sent messages
- conversations with replies
- approximate reply rate
- average response delay
- received replies after outbound messages

Clearly label metrics that are inferred rather than directly provided by Gmail.

---

# 11. DASHBOARD VISUALIZATIONS

Create:

1. Email volume over time
2. Received vs sent
3. Read vs unread
4. Emails by weekday
5. Emails by hour
6. Top senders
7. Top recipients
8. Labels distribution
9. Thread activity
10. Response activity

Use interactive charts.

Clicking a chart element should navigate to the corresponding filtered email list.

Example:

Click:

```text
Unread = 42
```

→ open:

```text
/search?is_unread=true
```

---

# 12. EMAIL EXPLORER

Create a dedicated page:

```text
Inbox Intelligence
```

Features:

- search
- filters
- sorting
- pagination/infinite scroll
- unread/read
- sender
- recipient
- subject
- date range
- label
- has attachment
- inbound/outbound
- starred

Search syntax can optionally support:

```text
from:
to:
subject:
after:
before:
is:unread
has:attachment
```

Use PostgreSQL full-text search where useful.

Do not depend exclusively on Gmail search for the local analytics experience.

---

# 13. EMAIL DETAIL VIEW

When opening an email:

Display:

```text
Subject
Sender
Recipients
Date
Labels
Thread
Attachments
Message body
```

Actions:

```text
Reply
Forward
Archive
Mark read/unread
Star
Open Gmail
```

Show the complete thread timeline.

Example:

```text
Mohamed
   ↓
Recruiter
   ↓
Mohamed
   ↓
Recruiter
```

Use a beautiful conversation timeline.

---

# 14. CONTACT INTELLIGENCE

Create:

```text
Contacts
```

Automatically derive possible contacts from Gmail metadata.

Show:

```text
Name
Email
Company
Last interaction
Messages received
Messages sent
Last contact date
```

Allow manual editing.

Allow import:

```text
CSV
XLSX
```

Expected columns may include:

```text
email
first_name
last_name
company
position
linkedin_url
custom_message
notes
```

The importer must:

- validate email addresses
- detect duplicates
- normalize capitalization
- report invalid rows
- preview before import
- allow column mapping

---

# 15. CONTACT LISTS

Create multiple lists:

```text
Recruiters
Companies
Clients
Potential Clients
Researchers
PhD Contacts
Job Applications
Personal
```

Allow:

- add/remove contacts
- rename list
- delete list
- export list
- use list in campaigns

---

# 16. EMAIL TEMPLATE BUILDER

Create a professional template editor.

Fields:

```text
Template name
Subject
Body
```

Support variables:

```text
{{first_name}}
{{last_name}}
{{company}}
{{position}}
{{email}}
{{custom_message}}
```

Example:

Subject:

```text
Application — AI / Software Engineer at {{company}}
```

Body:

```text
Hello {{first_name}},

I am contacting you regarding opportunities at {{company}}.

{{custom_message}}

Best regards,
Mohamed
```

Provide:

- syntax highlighting for variables
- variable autocomplete
- validation
- missing-variable detection
- HTML/plain-text support
- preview mode
- save template
- duplicate template

---

# 17. PERSONALIZED CAMPAIGN BUILDER

Create:

```text
Campaigns
```

Workflow:

```text
Create campaign
      ↓
Choose contact list
      ↓
Choose template
      ↓
Map variables
      ↓
Generate personalized emails
      ↓
Preview
      ↓
Validate
      ↓
Final review
      ↓
Send / Schedule
```

Never simply send identical content to everyone when personalization data exists.

Generate:

```text
Recipient #1
Subject personalized
Body personalized

Recipient #2
Subject personalized
Body personalized
```

Each recipient receives a separate Gmail message.

Do not place recipients in CC or BCC for campaign sending.

---

# 18. EXCEL / CSV PERSONALIZATION

Example CSV:

```csv
email,first_name,company,position,custom_message
john@example.com,John,Acme,CTO,"I noticed your recent AI initiative..."
sarah@example.com,Sarah,Globex,Recruiter,"I am particularly interested in..."
```

Template:

```text
Hello {{first_name}},

I am interested in opportunities related to {{position}} at {{company}}.

{{custom_message}}

Best,
Mohamed
```

Generated output:

```text
Hello John,

I am interested in opportunities related to CTO at Acme.

I noticed your recent AI initiative...

Best,
Mohamed
```

---

# 19. AI-ASSISTED PERSONALIZATION

Add an optional AI assistant.

The AI can generate personalization from contact/company information that I explicitly provide or from data already stored in the application.

Features:

```text
Generate personalized intro
Rewrite professionally
Make shorter
Make warmer
Make more direct
Correct grammar
Translate
```

Example:

Input:

```text
Company: Acme
Position: AI Recruiter
Context: Hiring AI engineers
```

Output:

```text
Generate a natural 1–2 sentence introduction.
```

IMPORTANT:

The AI should NOT invent facts about the recipient.

Only use verified/provided information.

Add:

```text
[Generate personalization]
```

and allow manual editing.

---

# 20. CAMPAIGN PREVIEW

Before sending, display:

```text
Campaign review

Recipients: 48
Valid: 45
Invalid: 2
Skipped duplicates: 1

Estimated messages: 45
```

Then show a table:

```text
Recipient | Subject | Status | Preview
```

Allow opening each generated email.

The user MUST explicitly confirm before sending.

---

# 21. SENDING ENGINE

Implement a robust background sending worker.

Never send the entire campaign in one synchronous HTTP request.

Architecture:

```text
Campaign
   ↓
Queue
   ↓
Worker
   ↓
Recipient
   ↓
Generate MIME message
   ↓
Gmail API
   ↓
Store result
```

For each recipient:

1. Validate data.
2. Render template.
3. Validate required variables.
4. Create message.
5. Send through Gmail API.
6. Save Gmail message ID.
7. Save timestamp.
8. Save status.
9. Handle errors.
10. Continue safely.

---

# 22. RATE LIMITING AND SAFETY

Implement:

- configurable delay between messages
- maximum campaign size configurable by user
- retry with exponential backoff
- idempotency protection
- duplicate-send detection
- pause button
- cancellation
- failure recovery
- daily sending counter
- quota/error monitoring

Do not attempt to bypass Gmail limits.

If Gmail returns quota/rate-limit errors:

```text
pause
retry according to backoff policy
show warning
```

Do not endlessly retry.

The application must respect Gmail policies and applicable anti-spam requirements. It should be designed for legitimate, authorized outreach, not for spam or evasion.

---

# 23. SENDING CONTROL CENTER

Create a real-time campaign screen:

```text
Campaign: Recruiter Outreach — September

██████████████░░░░░░ 68%

31 / 45 sent

Sent       31
Failed      1
Pending    13
Replied     4

[Pause]
[Cancel]
```

Live progress updates without refreshing the page.

Use WebSockets or Server-Sent Events.

---

# 24. CAMPAIGN ANALYTICS

For each campaign:

```text
Recipients
Sent
Failed
Skipped
Replies detected
Reply rate
Average reply delay
```

Show:

```text
Campaign timeline
```

and:

```text
Recipient status
```

with filters:

```text
All
Sent
Failed
Replied
Pending
```

Avoid pretending to know open rates unless a reliable explicit mechanism exists. Do not add invasive tracking by default.

---

# 25. REPLY DETECTION

Implement reply detection using Gmail thread/message relationships.

For each sent campaign message:

```text
campaign_message_id
gmail_thread_id
```

When new messages arrive:

```text
same thread
AND message is inbound
```

mark:

```text
REPLIED
```

Store:

```text
reply_detected_at
```

Show:

```text
Replied 2h 31m later
```

Also expose the conversation.

---

# 26. CAMPAIGN SEARCH

Allow:

```text
Search campaigns
```

Filters:

```text
date
status
contact list
template
reply status
```

---

# 27. SMART EMAIL INSIGHTS

Build a section called:

```text
Insights
```

Examples:

```text
You received 24% more emails this month.

Your busiest email day is Tuesday.

Your top correspondent is X.

You currently have 18 unread emails.

You sent 73 emails this month.

12 outbound conversations received a reply.
```

Do not fabricate statistics.

Every insight must be calculated from actual stored data.

---

# 28. EMAIL CATEGORIZATION

Infer useful categories from Gmail labels and metadata:

```text
Work
Recruiting
Job Applications
Clients
Personal
Newsletters
Notifications
Important
```

Do not permanently re-label Gmail automatically without explicit user action.

Use local categories first.

---

# 29. TECHNICAL DASHBOARD

Add an admin/system page for the personal user:

```text
System Health
```

Display:

```text
Gmail API status
Database status
Redis status
Last sync
Last successful Gmail request
API errors
Queue depth
Campaign jobs
```

Also show:

```text
Gmail API quota usage where available
```

---

# 30. SECURITY

Security is extremely important.

Implement:

- encrypted OAuth tokens at rest
- environment variables for secrets
- secure cookies
- CSRF protection where applicable
- strict CORS
- request validation
- SQL injection protection
- XSS protection
- HTML email sanitization
- attachment validation
- encrypted database backups if configured
- no secrets in logs
- no OAuth tokens in frontend
- structured audit logs

Never log:

```text
access tokens
refresh tokens
full private email bodies
```

unless explicitly needed for debugging and securely controlled.

---

# 31. PRIVACY

This is a private Gmail tool.

Default behavior:

```text
No third-party analytics
No external tracking
No advertising
No selling data
No sharing email data
```

AI features should be opt-in.

Make it obvious when email content is sent to an external AI provider.

---

# 32. HTML EMAIL SECURITY

Incoming Gmail HTML must be sanitized before rendering.

Use a trusted HTML sanitizer.

Prevent:

- script injection
- unsafe iframe
- malicious URLs
- inline event handlers
- dangerous embedded content

Render email content safely.

---

# 33. FRONTEND DESIGN

The UI should look like a premium modern SaaS dashboard.

Design direction:

```text
Linear
Raycast
Vercel
Superhuman
Notion
```

But do not copy any product directly.

Use:

- clean typography
- lots of whitespace
- subtle borders
- responsive cards
- elegant charts
- keyboard shortcuts
- command palette
- dark mode
- smooth transitions
- loading skeletons
- empty states
- useful micro-interactions

Avoid:

- clutter
- excessive gradients
- giant rounded cards everywhere
- unnecessary animations
- generic bootstrap appearance

---

# 34. MAIN NAVIGATION

Sidebar:

```text
Overview
Inbox
Sent
Threads
Contacts
Lists
Templates
Campaigns
Insights
Sync
Settings
```

Top bar:

```text
Global Search
Command Palette
Gmail Status
Theme Toggle
Profile
```

---

# 35. OVERVIEW PAGE

Layout:

```text
┌────────────────────────────────────────────┐
│ Gmail Intelligence                         │
│ Last sync: 2 min ago     [Sync now]        │
├────────┬────────┬────────┬────────┬────────┤
│ Total  │Received│ Sent   │Unread  │Threads │
├────────┴────────┴────────┴────────┴────────┤
│                                            │
│         Email Activity Chart               │
│                                            │
├──────────────────────┬─────────────────────┤
│ Top Senders          │ Top Recipients      │
├──────────────────────┼─────────────────────┤
│ Labels               │ Response Analytics  │
└──────────────────────┴─────────────────────┘
```

---

# 36. COMMAND PALETTE

Add:

```text
Ctrl/Cmd + K
```

Commands:

```text
Search emails
Open inbox
Open campaigns
Create campaign
Create template
Import contacts
Sync Gmail
Open settings
Toggle dark mode
```

---

# 37. GLOBAL SEARCH

Global search should search:

```text
Emails
Threads
Contacts
Campaigns
Templates
```

Example:

```text
"openai"
```

should find:

- email subject
- body
- sender
- recipient
- contact
- company

---

# 38. KEYBOARD SHORTCUTS

Support:

```text
g i → Inbox
g c → Contacts
g a → Campaigns
c → Compose campaign
s → Search
r → Refresh
Esc → Close modal
```

Show shortcuts in command palette.

---

# 39. SETTINGS

Sections:

```text
Gmail
Synchronization
Sending
Templates
AI
Privacy
Appearance
Database
System
```

Sending settings:

```text
Default delay
Maximum campaign size
Retry count
Default sender identity
Default signature
```

Synchronization:

```text
Initial sync depth
Auto sync enabled
Sync interval
```

---

# 40. SIGNATURE MANAGEMENT

Create reusable signatures:

```text
Personal
Professional
Job applications
Client outreach
```

Allow:

```text
Default signature
Per-template signature
```

---

# 41. GMAIL SEND-AS SUPPORT

Read available Gmail send-as identities where permitted.

Allow selecting:

```text
From:
```

before sending.

Never claim an identity that Gmail does not authorize.

---

# 42. ATTACHMENTS

Support:

- reusable attachments
- PDF
- DOCX
- images
- common office files

Campaign UI:

```text
Attachment:
[CV_Mohamed.pdf]
```

Validate:

- file existence
- size
- MIME type
- security

Allow global or per-recipient attachments only when explicitly selected.

---

# 43. DRAFT MODE

Before any campaign is sent, support:

```text
Generate drafts only
```

Meaning:

```text
Create Gmail drafts
DO NOT send
```

This is useful for manual review.

Buttons:

```text
Generate drafts
Open Gmail drafts
Send campaign
```

---

# 44. DRY RUN

Implement a complete dry-run mode.

Example:

```text
Campaign: Recruiters Morocco

45 recipients

DRY RUN

Generated:
45
Invalid:
0
Duplicate:
2
Missing variable:
1
```

No emails are sent.

---

# 45. ERROR HANDLING

Every error must be user-friendly.

Bad:

```text
500 Internal Server Error
```

Good:

```text
Gmail temporarily rejected this request because the
sending rate is too high.

The campaign has been paused automatically.

Retry after the configured backoff period.
```

Store technical details in logs while exposing safe human-readable messages.

---

# 46. OBSERVABILITY

Implement structured logging.

Track:

```text
sync duration
messages synchronized
API requests
API errors
campaign duration
send failures
queue processing
database errors
```

Optional:

- OpenTelemetry
- Prometheus
- Grafana

But keep observability lightweight for the personal deployment.

---

# 47. TESTING

Create serious automated tests.

Backend:

- unit tests
- API tests
- Gmail service tests
- template rendering tests
- personalization tests
- synchronization tests
- campaign tests
- rate-limit tests
- retry tests
- OAuth tests

Frontend:

- component tests
- form tests
- campaign preview tests
- search tests

End-to-end:

```text
OAuth
→ sync
→ dashboard
→ contact import
→ template
→ campaign
→ dry run
→ send
→ reply detection
```

For Gmail API tests, use mocks/fixtures instead of real email sending.

Never send real emails during automated tests.

---

# 48. DATA MIGRATIONS

Use Alembic.

Create:

```text
initial migration
```

and ensure:

```bash
alembic upgrade head
```

works from a clean database.

---

# 49. DOCKER

Provide:

```text
docker-compose.yml
```

with:

```text
frontend
backend
postgres
redis
```

Development command:

```bash
docker compose up
```

---

# 50. ENVIRONMENT VARIABLES

Create:

```env
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=

DATABASE_URL=
REDIS_URL=

ENCRYPTION_KEY=

NEXT_PUBLIC_API_URL=

AI_PROVIDER=
AI_API_KEY=
```

Never commit secrets.

Provide:

```text
.env.example
```

---

# 51. API DESIGN

Create clear REST APIs.

Examples:

```text
/auth/google/login
/auth/google/callback
/auth/google/status
/auth/google/disconnect

/dashboard/summary
/dashboard/activity
/dashboard/senders
/dashboard/recipients
/dashboard/labels
/dashboard/response-stats

/emails
/emails/{id}
/threads
/threads/{id}

/contacts
/contacts/import
/contacts/export

/lists
/lists/{id}

/templates
/templates/{id}

/campaigns
/campaigns/{id}
/campaigns/{id}/preview
/campaigns/{id}/dry-run
/campaigns/{id}/send
/campaigns/{id}/pause
/campaigns/{id}/resume
/campaigns/{id}/cancel

/sync/full
/sync/incremental
/sync/status

/settings
```

Generate OpenAPI documentation automatically with FastAPI.

---

# 52. CACHING

Use Redis for:

- dashboard cache
- Gmail API response caching where appropriate
- synchronization locks
- campaign queue
- temporary previews
- rate-limiting state

Do not cache sensitive information longer than necessary.

---

# 53. PERFORMANCE

The app should remain fast with:

```text
10,000 emails
50,000 emails
100,000 emails+
```

Do not fetch every email whenever the dashboard opens.

Precompute or cache analytics.

Use:

- indexes
- pagination
- aggregation queries
- background jobs
- incremental synchronization

Important indexes:

```text
gmail_message_id
thread_id
internal_date
from_email
is_read
direction
campaign_id
contact_id
status
```

---

# 54. ANALYTICS ENGINE

Create reusable analytics services:

```python
get_mail_summary()
get_activity_timeseries()
get_top_senders()
get_top_recipients()
get_label_distribution()
get_thread_statistics()
get_response_statistics()
get_contact_activity()
get_campaign_statistics()
```

Do not put analytics logic in frontend components.

---

# 55. TIMEZONE

Store timestamps in UTC.

Render them using the user's configured timezone.

Default timezone:

```text
Africa/Casablanca
```

Allow changing timezone in Settings.

---

# 56. LOCALIZATION

Architecture should support:

```text
English
French
```

Start with English UI but make all strings translatable.

---

# 57. EMPTY STATES

Create polished empty states.

Example:

```text
No campaign yet

Import your contacts and create your first personalized campaign.

[Import contacts]
[Create campaign]
```

---

# 58. ONBOARDING

When first opening the application:

```text
Welcome to MailPulse

Connect your Gmail account to begin.

[Connect Gmail]
```

After OAuth:

```text
Gmail connected successfully.

Choose synchronization depth:

○ Last 30 days
○ Last 90 days
○ Last year
○ Everything available

[Start synchronization]
```

Show a progress screen during first sync.

---

# 59. IMPORTANT GMAIL API BEHAVIOR

Use Gmail API correctly.

Do not scrape Gmail.

Use pagination for list operations.

Handle:

- 401
- 403
- 404
- 429
- 5xx

Implement exponential backoff for rate-limit/transient failures.

Do not attempt to circumvent Gmail per-user sending limits.

Also account for Gmail API request quotas and the per-message recipient constraint documented by Google.

---

# 60. REPLY DETECTION LOGIC

Build a reliable heuristic:

```text
Outbound message
        ↓
gmail_message_id
        ↓
thread_id
        ↓
New inbound message
        ↓
same thread
        ↓
reply detected
```

Avoid false positives where possible.

Mark the result as:

```text
Detected reply
```

rather than claiming certainty about intent.

---

# 61. DATA QUALITY

Normalize email addresses:

```text
lowercase
trim whitespace
validate syntax
```

Deduplicate contacts by email.

Prevent duplicate campaign sends.

Use an idempotency key such as:

```text
campaign_id + contact_id
```

---

# 62. DESIGN DETAILS

Use subtle animations:

- card hover
- chart transitions
- sidebar transitions
- modal transitions
- progress animations
- skeleton loading
- toast notifications

Keep animations fast and professional.

No excessive 3D.

---

# 63. ACCESSIBILITY

Support:

- keyboard navigation
- screen-reader labels
- adequate contrast
- focus states
- semantic HTML
- accessible dialogs
- accessible charts where possible

---

# 64. README

Create an excellent README containing:

## Features

## Architecture

## Screenshots placeholders

## Requirements

## Google Cloud setup

## OAuth configuration

## Environment variables

## Local development

## Docker

## Database migrations

## Testing

## Production deployment

## Gmail permissions explanation

## Privacy/security notes

---

# 65. GOOGLE CLOUD SETUP DOCUMENTATION

Document exactly:

1. Create Google Cloud project.
2. Enable Gmail API.
3. Configure OAuth consent screen.
4. Configure authorized domain/redirect URI when applicable.
5. Create OAuth client.
6. Copy client credentials to `.env`.
7. Run the application.
8. Connect Gmail.

Clearly explain that the Gmail scopes requested by the application determine the permissions shown to the user and may have verification implications for broader/public applications.

---

# 66. DEVELOPMENT PROCESS

Do not try to implement everything in one giant file.

Implement in phases.

## Phase 1

Foundation:

- monorepo
- frontend
- FastAPI
- PostgreSQL
- Docker
- migrations
- configuration

## Phase 2

OAuth:

- Google OAuth
- Gmail connection
- secure token storage

## Phase 3

Gmail sync:

- initial sync
- incremental sync
- messages
- threads
- labels

## Phase 4

Dashboard:

- KPIs
- charts
- analytics engine

## Phase 5

Email explorer:

- search
- filtering
- thread viewer

## Phase 6

Contacts:

- extraction
- import/export
- lists

## Phase 7

Templates:

- template editor
- variables
- preview

## Phase 8

Campaigns:

- personalization
- dry run
- review
- drafts

## Phase 9

Sending engine:

- queue
- rate limiting
- retries
- pause/resume
- logs

## Phase 10

Campaign analytics:

- status
- replies
- statistics

## Phase 11

AI personalization:

- optional provider
- controlled prompts
- human review

## Phase 12

Security/performance/testing/polish.

---

# 67. IMPLEMENTATION RULES

Follow these rules strictly:

- TypeScript strict mode.
- Python type hints everywhere.
- No `any` unless absolutely necessary.
- No TODO placeholders for core functionality.
- No fake API data after integration is implemented.
- No hardcoded secrets.
- No hardcoded Gmail account.
- No massive frontend components.
- No business logic inside UI components.
- Use reusable services.
- Use dependency injection on backend where appropriate.
- Validate every external input.
- Write tests for critical logic.
- Handle Gmail API pagination.
- Handle retries safely.
- Make operations idempotent.
- Keep the UI responsive.
- Keep API responses typed.
- Keep database migrations reproducible.

---

# 68. DEFINITION OF DONE

The project is complete only when I can perform this flow:

```text
1. Start the application.

2. Click "Connect Gmail".

3. Authenticate with my Google account.

4. Application synchronizes Gmail.

5. Dashboard displays real:
   - sent
   - received
   - unread
   - threads
   - labels
   - activity
   - top senders
   - top recipients
   - response statistics

6. I can search my emails.

7. I can open full threads.

8. I can import an XLSX/CSV contact list.

9. I can create an email template.

10. I can use variables such as:
    {{first_name}}
    {{company}}
    {{position}}
    {{custom_message}}

11. Application generates a unique personalized email for each contact.

12. I can preview every message.

13. I can run a dry-run.

14. I can create Gmail drafts.

15. I can review the complete campaign.

16. I explicitly confirm sending.

17. Emails are sent individually through Gmail API.

18. Campaign progress appears live.

19. Failed messages are recorded.

20. I can pause/resume/cancel.

21. New Gmail replies synchronize.

22. Campaign replies are detected from threads when possible.

23. Campaign analytics update automatically.

24. Refreshing the dashboard does not trigger a full Gmail resync.

25. No credentials or private tokens appear in logs.

26. Automated tests pass.

27. Docker setup works from a clean machine.
```

---

# 69. FINAL PRODUCT QUALITY

Treat this as a real product, not a coding exercise.

Prioritize:

**Security**
**Reliability**
**Data correctness**
**Performance**
**UX**
**Maintainability**
**Observability**

The most important principle is:

> Gmail remains the source of truth for mailbox state, while PostgreSQL becomes the local intelligence/index layer.

Do not invent Gmail data.

Do not invent analytics.

Every dashboard number must be traceable to synchronized Gmail data.

Build the application incrementally and verify each phase before moving to the next one.