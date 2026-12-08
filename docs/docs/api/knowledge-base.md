---
title: Knowledge base API
description: Routes for documents, website crawls, Q&A pairs, search and the playground under /api/v1/rag.
---

# Knowledge base API

Checked against `RagController` on 2026-12-08 (route list and the ingest and search actions read in full; the
other actions are listed from the controller's routes and request types).

**Access.** All routes are under `/api/v1/rag` and need the `configure_ai` permission (the same-named scope on an
API key). Most routes pass the AI service's answer through unchanged, so **response bodies are snake_case**, unlike
most of this API. If the AI service cannot be reached the answer is `502 {"error":"AI service unavailable."}`; an
error from the AI service is passed on with its own status.

| Route | Request | Notes |
|---|---|---|
| `GET /api/v1/rag/documents` | none | The workspace's documents |
| `POST /api/v1/rag/documents/ingest` | JSON `{ title, content, source?, kind? }` | Add a text document. `title` and `content` are required (`400 {"error":"title is required."}` or `content is required.`). `kind` set to the instruction kind stores it as staff guidance for the model rather than reference material. `source` is kept as the document's source link. Recorded in the audit log |
| `POST /api/v1/rag/documents/upload` | multipart form with a `file` | Upload a file with a required `title` field. Allowed extensions: `.pdf`, `.docx`, `.txt`, `.text`, `.md`, `.markdown`, `.csv`. `400` for an empty file (`empty_file`) or a missing title, `413` over 10 MB, `415 unsupported_file_type`. The file is malware-scanned first |
| `DELETE /api/v1/rag/documents/{documentId}` | none | `204` |
| `POST /api/v1/rag/documents/{documentId}/retry-embedding` | none | Try embedding a document again |
| `POST /api/v1/rag/qa` | JSON `{ question, answer }` | Add a question and answer pair. `400` if either is missing |
| `GET /api/v1/rag/search?query=` | query string | Semantic search over the documents (the admin preview). `400 {"error":"query is required."}` |
| `POST /api/v1/rag/playground` | JSON `{ messages: [...] }` | A test chat against the real pipeline that returns the reply with the retrieved chunks, scores and token usage. It does not create a conversation and does not count against plan limits |
| `POST /api/v1/rag/crawl` | JSON `{ rootUrl }` | Start a website crawl; `400` for a bad URL |
| `GET /api/v1/rag/crawl/{jobId}` | none | Crawl job status |
| `POST /api/v1/rag/crawl/{jobId}/cancel` | none | Cancel a crawl |
| `POST /api/v1/rag/crawl/schedule` | JSON `{ rootUrl, intervalHours }` | Re-crawl on a schedule. `intervalHours` from 1 to 8760; `403` on a plan without scheduled re-crawl |
| `GET /api/v1/rag/crawl/schedules` | none | List the schedules |
| `DELETE /api/v1/rag/crawl/schedule/{id}` | none | `204`, or `404` |

Not verified in this pass: the exact response fields of the AI-service-backed routes (list, upload, crawl,
playground). Read a real
response before depending on a field.

The same operations are available as MCP tools (`add_knowledge_document`, `search_knowledge_base`, and so on);
see [MCP server](../guides/MCP_SERVER.md).
