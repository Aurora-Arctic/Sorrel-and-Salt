-- Each version holds its own title and lede (claude-docs/components/document-editor.md). Added empty, filled from the document, then required.
ALTER TABLE "document_versions" ADD COLUMN "title" text;--> statement-breakpoint
ALTER TABLE "document_versions" ADD COLUMN "lede" text;--> statement-breakpoint
UPDATE "document_versions" SET "title" = "documents"."title", "lede" = "documents"."lede" FROM "documents" WHERE "documents"."id" = "document_versions"."document_id";--> statement-breakpoint
ALTER TABLE "document_versions" ALTER COLUMN "title" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "document_versions" ALTER COLUMN "lede" SET NOT NULL;
