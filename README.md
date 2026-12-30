# L&D Exchange

A peer community for learning and development professionals. Members can share how they can help, request expertise, search by topic, discover mutual matches, and send private introductions.

## Standalone GitHub Pages edition

Frontend: GitHub Pages (static deployment from `main` / `docs`). Backend: the dedicated L&D Exchange Supabase project in Frankfurt. No ChatGPT hosting or ChatGPT account is needed.

- The repository contains frontend code and built assets, not member data.
- The frontend uses a public Supabase publishable key only. Registration is invitation-gated by the server, with separate username/password accounts. The invitation code is stored as a hash, never in the frontend.
- Row-level security protects profiles (members only) and requests (only sender and recipient).
- Registration uses a synthetic internal email identifier and does not collect a personal email address. Account recovery is not available in this initial version; users should retain their username and password.
- The published community is independent of the earlier ChatGPT-hosted prototype. Existing prototype data is not automatically transferred.

## Source and deployment

The independent app source lives in `github-pages/`. The static output is in `docs/`. To rebuild:

```bash
cd github-pages
npm ci
npm run check
npm run build
cd ..
# Copy github-pages/dist/ contents into docs/ (including .nojekyll).
```

The `github-pages/supabase/schema.sql` and `github-pages/supabase/functions/ld-register/index.ts` document the backend setup. Apply the schema to a fresh project only, configure the invite hash securely in `ld_private.invite_config`, and deploy the registration Edge Function. The runtime injects its privileged key; never put service-role keys or invitation codes in Git.

The original prototype source remains in the repository for reference. It is not used by GitHub Pages.

## Learning Studio

A free, independent static tool for learning needs analysis → competency mapping → intervention design → storyboarding → eLearning module and assessment. Open `/learning-studio/` on GitHub Pages. Source is under `github-pages/public/learning-studio/`; Vite copies it into the deployment.

The demo uses transparently labeled rule-based templates and sample data, not a live AI model. Stage-specific prompts are available for external AI tools. All inputs are saved locally on the browser; this tool does not access the community backend. Export a markdown learning pack or interactive HTML course (not a SCORM package). Human and SME review is required before use.

## Impact Studio

The companion static tool at `/impact-studio/` consolidates anonymized cohort-level LMS, paired assessment, workplace performance and business KPI CSV inputs. It provides data-join and validity checks, weighted pre/post metrics, comparison-adjusted descriptive change when a comparator is supplied, explicit assumed attribution and ROI sensitivity. The sample dataset is fictional. It blocks mixed imported/sample sources and excludes incomplete or inconsistent cohorts from consolidated results. All calculations run locally in the browser; it does not access the community backend, LMS or AI API. Export a markdown report or joined CSV, and optionally copy an AI review prompt. It is a scenario calculator, not a causal or individual employee evaluation system.
