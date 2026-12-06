# Relay

Relay helps early-career engineers find founders at startups with operations in India, write a short personal introduction, and track the result. It ships with **14 startups, 21 founders, and eight linked engineering sources**, plus a fictional candidate profile.

![Relay overview with the demo profile, startup matches and outreach progress](docs/relay-preview.jpg)

## Run locally

Requires Node.js **22.13 or later** and npm.

```bash
npm ci
npm start
```

Open [Relay at localhost](http://127.0.0.1:4173/). No API keys, model downloads, mail accounts, or companion services are required.

## Vercel reviewer demo

Import this repository into Vercel. The included configuration runs `npm run build:vercel` and serves the generated `dist` directory. The hosted demo parses uploaded CVs in the browser and stores each workspace on that device. Its test inbox simulates delivery and generates a downloadable `.eml`. Run the local Node.js app to exercise SQLite and the actual loopback SMTP capture.

## Review the demo

1. Open **Discover**, choose **Matches my project**, and search for **Zoko**. Open Arjun Paul’s profile. The demo candidate’s REST API project adds 12 points, and the profile links to Zoko’s Shopify integration guide.
2. Click **Draft email** and expand **Sources used in the original draft**. The draft pairs a fact from the guide with the candidate’s project. Edit the wording or subject, then choose **Send test email** to deliver it to Relay’s local inbox at `review@relay.test`.
3. In the receipt, download the captured **.eml** and record a follow-up. Reload **Outreach tracker** to see the saved outcome.
4. To check intake, import [the example CV](public/sample-cv.txt) or a text-based PDF from **My background**. Choose which facts to keep, then save.

```bash
npm test
npm run contacts:check
```

The tests exercise ranking, PDF and TXT extraction, workspace isolation, source retention after editing, SMTP capture, repeat-send handling, raw message export, and outcome persistence. The contact check uses DNS to inspect mail routing for the two published shared inboxes in the sample. Both mailbox statuses remain unverified.

## Architecture

| Part | Implementation |
| --- | --- |
| UI | Responsive HTML, CSS and browser JavaScript with hash routes and native dialogs |
| Server | Node HTTP API with server-side ranking, drafting, CV parsing and a fixed sandbox recipient |
| Storage | Local SQLite for candidate profiles, shortlists, drafts and their original sources, SMTP receipts, and manually recorded outcomes |
| Directory | [Source-linked JSON](data/startups.json) for founder and company facts |
| CV extraction | PDF.js for text-based PDFs and a small, editable extraction vocabulary |
| Mail | Nodemailer and smtp-server on loopback. A confirmed capture creates the tracker receipt |

The browser receives an opaque session cookie scoped to one workspace. SQLite saves reviewed profile facts, not uploaded CV files. The default listener binds to loopback. Use another port with `PORT` or specify a data directory with `RELAY_DATA_DIR`. Keep the SQLite database private. It defaults to `.relay/`, which Git ignores.

CV parsing accepts TXT and the first 10 pages of a text-based PDF up to 5 MB. Image-only scans need manual entry. Matching and drafting use deterministic rules so the reviewer can trace each claim. Live mailbox verification, real outbound delivery, and automatic reply sync are outside this sandbox.

## Research and credits

- [Public methodology document](https://docs.google.com/document/d/1NfPd0pEOiOXNNK7-eDIc79b1eGB8F5nMqKFmA33tcaQ/edit) and [repository copy](docs/methodology.md) discuss sourcing, matching, email verification, costs and trade-offs.
- [Mapped](https://mpped.com/) was a workflow reference. Relay has its own interface and data.
- Inter and Manrope are bundled under their [Inter](docs/OFL-Inter.txt) and [Manrope](docs/OFL-Manrope.txt) SIL Open Font Licenses.
- [Dashboard artwork](public/hero.webp) was generated with the built-in ImageGen tool. The [art direction prompt](docs/artwork.md) is included.
