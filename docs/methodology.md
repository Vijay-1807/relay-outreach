# Relay

Proofr full-stack internship assignment

## Approach

Relay helps an early-career engineer find a founder whose work gives them a genuine reason to reach out. The workflow moves from CV or manual intake to an editable background, ranked founder profiles, a reviewed email and a record of what happened. Mapped’s public walkthrough informed that sequence. Relay’s directory and interface were built for Indian startup outreach.

The demo opens with a fictional candidate. Select Matches my project and open Zoko’s founder profile to see how a REST API project ties to the company’s Shopify guide. A reviewer can inspect the source behind the draft, change the wording, send it through the local SMTP inbox, download the captured .eml and record an outcome.

## Data sourcing

The directory contains 14 startups with operations in India and 21 founders. Each record points to an original company profile or company-authored source. The YC directory supplied company and founder profiles for firms including Reclaim Protocol, Razorpay, Zoko and SuperKalam. HyperVerge and Pixxel supplied leadership and India office information on their own sites. SigNoz’s careers page confirms an India engineering team. The sample spans product problems such as verification APIs, payment integrations, observability, merchant workflows and geospatial data.

The dataset stores company and founder facts, plus eight official engineering sources across seven companies. Each engineering record contains a URL, a short factual summary and topic tags. Examples include Reclaim’s JavaScript SDK, Razorpay’s webhooks guide and Pixxel’s imagery specification. The directory makes no claims about open roles. The founder profiles are snapshots that should be refreshed before real outreach.

## Email-finding method

Start with the founder’s current role and the company’s official domain. Check its team, press and careers pages and any founder-authored or company-supplied accelerator profile. Record the address as personal business or shared role inbox, and keep its source and date. If only a shared careers channel is published, record that channel as such. Leave the founder’s email blank when the evidence is weak.

For a sourced business address, normalize the input, check syntax and resolve the domain’s MX records. A provider can add a mailbox-level signal where appropriate. Keep distinct statuses for published, verified, catch-all, unknown and invalid. Drop invalid addresses and hold unknown or catch-all results for manual review. Domain MX confirms routing. A verifier result cannot guarantee that a named founder owns the mailbox or that an email will reach their inbox.

Zoko publishes a shared founder inbox on its YC profile. Reclaim Protocol publishes a technical support inbox in its documentation, which illustrates why contact types matter. DNS checks on 5 December 2026 observed mail routing for both domains. Run npm run contacts:check to reproduce the DNS checks. Both mailboxes remain unverified at the mailbox level. Test messages traveled only to review@relay.test through Relay’s local SMTP listener.

At 1,000 founders, publication lookup and DNS have an estimated direct data fee of $0. At three minutes per record, manual research takes about 50 hours. As an optional vendor benchmark, Hunter lists $50 for 1,000 bulk search credits and $11 for 1,000 standalone bulk verification credits, or $61 for the combined bundle. Its $49 monthly Starter plan lists 2,000 credits. Email Finder includes a verification signal at one credit per successful result. A separate verification pass for all 1,000 results would add up to 500 credits. Vendor cost excludes labor, tax, rechecks and coverage gaps. Relay makes zero vendor calls.

## Matching and personalisation

The engine normalizes aliases such as REST and APIs and adds points for shared evidence. An interest match adds 18 points up to 36, each distinct skill adds 10 up to 40, and a preferred location adds 8. Explicit education and former-employer overlap can add 20 points each. Project overlap with a linked engineering source adds 12 points once. Interests and skills share a deduplicated tag list. Scores cap at 100, and ties favor a project match before sorting by company and founder name.

The draft prefers an official engineering source with project overlap, then a source supported by a skill or interest. If neither applies, it uses the company profile. A project sentence appears only when its topics overlap with the chosen source and a shared school or employer does not take priority. Each saved draft keeps the original source, even after edits or profile changes. The candidate can inspect that evidence and change any wording before sending a test.

## Tools and AI used

Codex assisted with implementation, testing and documentation. Firecrawl retrieved public reference pages and source profiles. Playwright checked the workflow on desktop and mobile, including CV import, draft evidence, message export, and persistence across reloads. ImageGen generated the dashboard illustration. Runtime parsing, ranking and drafting run on free, open-source software with deterministic logic and no model or paid API.

## Tech stack and architecture

The frontend is HTML, CSS and JavaScript. A small Node HTTP API reads a curated JSON directory, parses text-based PDFs with PDF.js, ranks founders, and stores workspace state in SQLite. An opaque browser cookie identifies an isolated workspace. Uploaded CV bytes are used during extraction. The confirmed facts persist after the user saves them.

Nodemailer delivers reviewed drafts to an authenticated smtp-server instance bound to loopback. The recipient is fixed to the sandbox inbox. Only a message captured by the inbox creates a receipt, keyed to the draft so a retry cannot create a second receipt. The tracker downloads the actual captured RFC 822 message. Tracker notes and outcomes are user-entered.

## Costs

The demo runs on a local machine with $0 in required recurring service fees. The local database, asset files and SMTP test inbox run in one process. For a small hosted pilot, budget an illustrative $5–15 per month for an app instance and persistent disk. That is a planning estimate, excluding backups, mail, any paid research and operator time. For each new batch of 1,000 contacts, use the email-finding estimates above and measure coverage before committing to a vendor.

## Limitations and trade-offs

This sample covers a narrow slice of the Indian startup ecosystem. Product tags use manual judgment and can miss relevant work. CV extraction is heuristic. Scanned PDFs and complex layouts may need manual entry. The app reads up to ten pages per PDF. The draft system trades stylistic variety for evidence that can be inspected.

Relay captures test messages locally. External sending, shared accounts, mailbox ownership verification, automatic reply collection and team permissions are outside the current build. The public reference walkthrough informed the product design. The authenticated reference screens were unavailable without creating a separate account.

## Beyond the product (brownie points)

Start with engineering internship candidates who know roughly what they want to build. Measure how many users save a sourced match, how many drafts need fact corrections, and how often reviewed introductions start useful conversations. Interview users who stop before sending to learn whether contact confidence, weak matches or the opening message gets in the way.

Build on project matching by tracking when engineering sources were last verified and inviting candidates to flag weak connections. Compare the usefulness of guides, change logs and open-source issues as evidence. For a multi-user pilot, move workspace state to Postgres, separate research and delivery jobs, use user-authorized mail accounts and log provider events with idempotency keys. Review match precision and bounce rates before extending coverage or increasing volume.
