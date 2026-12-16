import { z } from "zod";
import type { PagePermission, PagePublicationStatus } from "../auth/types";

const slugSchema = z.string().trim().min(1).max(180).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

export const pageCreateSchema = z.object({
  title: z.string().trim().min(1).max(200),
  slug: slugSchema.optional(),
}).strict();

export const pageUpdateSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  slug: slugSchema.optional(),
}).strict().refine((value) => Object.keys(value).length > 0, "Provide a title or slug to update.");

export const pageListQuerySchema = z.object({
  search: z.string().trim().max(100).default(""),
  ownerId: z.string().trim().max(100).default("all"),
  publicationStatus: z.enum(["all", "DRAFT", "PUBLISHED"]).default("all"),
  view: z.enum(["all", "owned", "shared"]).default("all"),
  offset: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(25),
}).strict();

export const pageShareSchema = z.object({
  userId: z.string().trim().min(1).max(100),
  permission: z.enum(["EDITOR", "VIEWER"]),
}).strict();

export const pageShareUpdateSchema = z.object({ permission: z.enum(["EDITOR", "VIEWER"]) }).strict();
export const publicationSchema = z.object({ published: z.boolean(), slug: slugSchema.optional() }).strict();
export const shareSearchQuerySchema = z.object({ search: z.string().trim().max(100).default("") }).strict();

export type PageCreateInput = z.infer<typeof pageCreateSchema>;
export type PageUpdateInput = z.infer<typeof pageUpdateSchema>;
export type PageShareInput = z.infer<typeof pageShareSchema>;
export type PageShareUpdateInput = z.infer<typeof pageShareUpdateSchema>;
export type PublicationInput = z.infer<typeof publicationSchema>;
export type PagePermissionType = PagePermission;
export type PublicationStatus = PagePublicationStatus;
