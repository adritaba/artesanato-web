CREATE TABLE "banners" (
	"id" serial PRIMARY KEY NOT NULL,
	"alt_text" text NOT NULL,
	"link_url" text,
	"desktop_image_url" text NOT NULL,
	"desktop_image_key" text,
	"mobile_image_url" text,
	"mobile_image_key" text,
	"position" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "banners_period_valid" CHECK ("banners"."starts_at" IS NULL OR "banners"."ends_at" IS NULL OR "banners"."ends_at" > "banners"."starts_at")
);
--> statement-breakpoint
CREATE INDEX "banners_position_idx" ON "banners" USING btree ("position");