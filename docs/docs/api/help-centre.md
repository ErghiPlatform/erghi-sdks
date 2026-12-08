---
title: Help centre API
description: Routes for writing, publishing and previewing help articles, and the public pages they produce.
---

# Help centre API

Checked against `HelpArticlesController`, `HelpCentrePublicController` and the request validators
on 2026-12-08. Article routes are under `/api/v1/help-centre/articles` and need `configure_ai`
(an API key needs that scope). Publishing also puts the article into the assistant's knowledge
base.

## Article routes

| Route | Notes |
|---|---|
| `GET /api/v1/help-centre/articles` | Query `locale`, `status` (`draft` or `published`) and `search` (cut to 100 characters). Returns `{ maxArticles, publicUrl, articles: [...] }`. |
| `GET /api/v1/help-centre/articles/{id}` | One article. Unknown id: `404 help_article_not_found`. |
| `POST /api/v1/help-centre/articles` | Create a draft. 201. At most 1000 articles: `409 help_article_limit_reached`. |
| `PUT /api/v1/help-centre/articles/{id}` | Edit. A published article keeps showing its published text until you publish again. |
| `DELETE /api/v1/help-centre/articles/{id}` | 204. If the knowledge-base copy cannot be removed: `502 help_article_index_remove_failed`. |
| `POST .../{id}/publish` | Publish the current draft and index it. |
| `POST .../{id}/unpublish` | Take it off the public page and out of the knowledge base. |
| `POST .../{id}/reindex` | Re-index the knowledge-base copy. |
| `POST .../{id}/sync/accept`, `POST .../{id}/sync/dismiss` | Accept or dismiss a held-back GitHub version of an article. With none waiting: `409 help_article_no_pending_sync`. See the GitHub note below. |
| `POST .../preview` | Body `{ "body": "<markdown>" }`. Returns `{ "html": "..." }`, the sanitised page HTML. |

Body of create and edit: `{ title, slug, locale, category, body }`.

| Field | Rule |
|---|---|
| `title` | Required, at most 200 characters. |
| `locale` | Two lowercase letters, for example `en`, `ar`, `es`. |
| `slug` | Optional. Lowercase letters, digits and single hyphens, at most 120. Unique within a language: `409 help_article_slug_taken`. |
| `category` | At most 80 characters. |
| `body` | Markdown, at most 100000 characters. Content the renderer cannot safely produce: `400 help_article_unrenderable`. |

## Public pages

Published articles are served without sign-in, as HTML:

- `GET /sites/{subdomain}/help` lists the published articles; `?locale=xx` picks a language (the first available one if the language has no article).
- `GET /sites/{subdomain}/help/{locale}/{slug}` shows one article.

Unknown subdomain, locale or slug returns a "Page not found" page with status 404. Pages are
served with `Cache-Control: public, max-age=60` (404s are not cached), a Content-Security-Policy
that allows no script, and `<meta name="robots" content="noindex, follow">`, so search engines are kept off them.
Only published text is ever read, never drafts.

## Article fields

A list entry is `{ id, locale, slug, category, title, status, source, indexStatus, hasUnpublishedChanges, hasPendingSync,
isEditedSinceImport, publishedAt, updatedAt, url }`. `status` is `Draft` or `Published`, `source` is `Manual` or `GitHub`,
and `url` is null until the article is published. The detail adds `body`, `publishedTitle`, `sourcePath`,
`pendingSyncTitle`, `pendingSyncBody`, `pendingSyncAt`, `createdAt` and `indexWarning` (set when the article was saved but
could not be added to, or removed from, the assistant's knowledge base). Values of `status`, `source` and `indexStatus`
are the C# enum names, capitalised.

## GitHub sync

The routes and fields for a GitHub-sourced article (`source: GitHub`, `hasPendingSync`, `sync/accept`, `sync/dismiss`)
exist, but on 2026-12-08 nothing creates such an article. `POST /api/v1/sites/{id}/sync` (and the repository-push
webhook at `POST /api/v1/sites/webhook`) refreshes the hosted site's files only; the code that would import repository pages
into help articles is registered but is never called, with a comment in `SiteService` saying the real GitHub fetch does not
exist yet. Do not plan on keeping articles in a repository. The intended behaviour, once it is wired: a new page becomes a
draft, an unedited draft takes the new version, and a published or edited article holds the new version back for you to
accept or dismiss.
