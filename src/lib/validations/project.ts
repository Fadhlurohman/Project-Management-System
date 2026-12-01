import { z } from 'zod';
import { uuidParamSchema } from '@/lib/validations/workspace';

export const PROJECT_STATUSES = ['PLANNING', 'IN_PROGRESS', 'COMPLETED', 'ON_HOLD'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

const optionalDateSchema = z
  .union([z.string().trim().min(1), z.date(), z.null()])
  .optional()
  .transform((val, ctx) => {
    if (val === undefined) return undefined;
    if (val === null) return null;
    const parsed = val instanceof Date ? val : new Date(val);
    if (Number.isNaN(parsed.getTime())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Invalid date format',
      });
      return z.NEVER;
    }
    return parsed;
  });

export const createProjectSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Project name must be at least 2 characters')
      .max(120, 'Project name must be at most 120 characters'),
    description: z
      .string()
      .trim()
      .max(2000, 'Description must be at most 2000 characters')
      .optional()
      .nullable(),
    status: z.enum(PROJECT_STATUSES).default('PLANNING'),
    startDate: optionalDateSchema,
    dueDate: optionalDateSchema,
  })
  .refine(
    (data) => {
      if (data.startDate && data.dueDate) {
        return data.dueDate.getTime() >= data.startDate.getTime();
      }
      return true;
    },
    {
      message: 'Due date must be on or after start date',
      path: ['dueDate'],
    },
  );

export const updateProjectSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Project name must be at least 2 characters')
      .max(120, 'Project name must be at most 120 characters')
      .optional(),
    description: z
      .string()
      .trim()
      .max(2000, 'Description must be at most 2000 characters')
      .optional()
      .nullable(),
    status: z.enum(PROJECT_STATUSES).optional(),
    startDate: optionalDateSchema,
    dueDate: optionalDateSchema,
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.description !== undefined ||
      data.status !== undefined ||
      data.startDate !== undefined ||
      data.dueDate !== undefined,
    {
      message: 'At least one field must be provided to update the project',
    },
  )
  .refine(
    (data) => {
      if (data.startDate && data.dueDate) {
        return data.dueDate.getTime() >= data.startDate.getTime();
      }
      return true;
    },
    {
      message: 'Due date must be on or after start date',
      path: ['dueDate'],
    },
  );

export const listProjectsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  search: z.string().trim().max(100).optional(),
  status: z.enum(PROJECT_STATUSES).optional(),
  sortBy: z.enum(['createdAt', 'updatedAt', 'dueDate', 'name']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export const addProjectMemberSchema = z.object({
  userId: uuidParamSchema,
});
