import { z } from 'zod';

export const WORKSPACE_ROLES = ['ADMIN', 'PROJECT_MANAGER', 'MEMBER'] as const;
export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];

export const uuidParamSchema = z.string().pipe(z.uuid('Invalid ID format'));

export const createWorkspaceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Workspace name must be at least 2 characters')
    .max(100, 'Workspace name must be at most 100 characters'),
  description: z
    .string()
    .trim()
    .max(500, 'Description must be at most 500 characters')
    .optional()
    .nullable(),
});

export const updateWorkspaceSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Workspace name must be at least 2 characters')
      .max(100, 'Workspace name must be at most 100 characters')
      .optional(),
    description: z
      .string()
      .trim()
      .max(500, 'Description must be at most 500 characters')
      .optional()
      .nullable(),
  })
  .refine((data) => data.name !== undefined || data.description !== undefined, {
    message: 'At least one field (name or description) must be provided',
  });

export const addWorkspaceMemberSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email('Invalid email address')),
  role: z.enum(WORKSPACE_ROLES).default('MEMBER'),
});

export const updateWorkspaceMemberRoleSchema = z.object({
  role: z.enum(WORKSPACE_ROLES),
});

export const listWorkspacesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  search: z.string().trim().max(100).optional(),
});
