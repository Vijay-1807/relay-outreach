# Relay

Relay helps early-career engineers find founders at Indian startups, write a short personal introduction, and track the result. It ships with a sourced directory of **11 startups and 15 founders** and a fictional candidate profile so the full workflow is available on first launch.

## Run locally

Requires Node.js **22.13 or later** and npm.

```bash
npm ci
npm start
```

Open [Relay at localhost](http://127.0.0.1:4173/). No API keys, model downloads, mail accounts, or companion services are required.

1. Start with the demo profile or visit **My background** to enter your details. You can also import [the example CV](public/sample-cv.txt) or a text-based PDF. Review the extracted fields and save.
2. Open **Discover**, search or filter, and open a founder to see the score breakdown and source. Save the people you want to revisit.
3. Choose **Draft email**, edit the subject and body, then choose **Send test email**. An SMTP listener inside Relay captures the message at `review@relay.test`.
4. Open **Outreach tracker** to review the captured message and record an outcome.

```bash
npm test
```

The tests exercise ranking, PDF and TXT extraction, workspace isolation, editing, SMTP capture, repeat-send handling, and outcome persistence.

## Architecture

| Part | Implementation |
| --- | --- |
| UI | Responsive HTML, CSS and browser JavaScript with hash routes and native dialogs |
| Server | Node HTTP API with server-side ranking, drafting, CV parsing and a fixed sandbox recipient |
| Storage | Local SQLite for candidate profiles, shortlists, drafts, SMTP receipts and manually recorded outcomes |
| Directory | [Source-linked JSON](data/startups.json) for founder and company facts |
| CV extraction | PDF.js for text-based PDFs and a small, editable extraction vocabulary |
| Mail | Nodemailer and smtp-server on loopback. A confirmed capture creates the tracker receipt |

The browser receives an opaque session cookie scoped to one workspace. SQLite saves reviewed profile facts, not uploaded CV files. The default listener binds to loopback. Use another port with `PORT` or specify a data directory with `RELAY_DATA_DIR`. Keep the SQLite database private. It defaults to `.relay/`, which Git ignores.

CV parsing accepts TXT and the first 10 pages of a text-based PDF up to 5 MB. Image-only scans need manual entry. Matching and drafting use deterministic rules so the reviewer can trace each claim. Live mailbox verification, real outbound delivery, and automatic reply sync are outside this sandbox.

## Research and credits

- [Methodology](docs/methodology.md) discusses sourcing, matching, email verification, costs and trade-offs.
- [Mapped](https://mpped.com/) was a workflow reference. Relay has its own interface and data.
- Inter and Manrope are bundled under their [Inter](docs/OFL-Inter.txt) and [Manrope](docs/OFL-Manrope.txt) SIL Open Font Licenses.
- [Dashboard artwork](public/hero.webp) was generated with the built-in ImageGen tool. The [art direction prompt](docs/artwork.md) is included.
