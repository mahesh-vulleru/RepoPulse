import { z } from 'zod';

const validDateString = z
  .string()
  .trim()
  .min(1, 'Date is required.')
  .refine((value) => !Number.isNaN(Date.parse(value)), {
    message: 'Enter a valid date.',
  });

export const projectStatusSchema = z.enum([
  'Planning',
  'In Progress',
  'Completed',
  'On Hold',
]);

export const branchNameSchema = z
  .string()
  .trim()
  .min(1, 'Branch name is required.')
  .max(100, 'Branch name must be 100 characters or fewer.')
  .regex(
    /^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/,
    'Enter a valid branch name (letters, numbers, ., _, -, or /; no spaces).'
  )
  .refine((v) => !v.includes('..'), 'Branch name cannot contain "..".');

export const projectPrioritySchema = z.enum([
  'Low',
  'Medium',
  'High',
  'Critical',
]);

export const projectBaseSchema = z.object({
  name: z.string().trim().min(2),
  creator: z.string().trim().min(2),
  githubUrl: z
    .string()
    .url()
    .refine(
      (v) => /^https?:\/\/(www\.)?github\.com\/[^/\s]+\/[^/\s]+/i.test(v),
      'Enter a valid GitHub repository URL (e.g. https://github.com/owner/repo).'
    ),
  defaultBranch: branchNameSchema.default('main'),
  category: z.string().trim().max(80).optional(),
  description: z.string().trim().max(2000).optional(),
  priority: projectPrioritySchema.optional().default('Medium'),
  techStack: z.array(z.string().trim().min(1)).max(20).optional().default([]),
  startDate: validDateString,
  endDate: validDateString.optional().nullable(),
  completionDate: validDateString.optional(),
  status: projectStatusSchema.optional().default('Planning'),
  progress: z.coerce.number().int().min(0).max(100).optional(),
  archived: z.boolean().optional(),
});

export const projectCreateSchema = projectBaseSchema.refine(
  (d) => !d.endDate || Date.parse(d.endDate) >= Date.parse(d.startDate),
  { message: 'End date must be on or after start date.' }
);

export const projectUpdateSchema = projectBaseSchema
  .partial()
  .refine(
    (d) => {
      if (d.startDate && d.endDate) {
        return Date.parse(d.endDate) >= Date.parse(d.startDate);
      }
      return true;
    },
    { message: 'End date must be on or after start date.' }
  );

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export function parsePagination(query: Record<string, unknown>): {
  enabled: boolean;
  page: number;
  limit: number;
  skip: number;
} {
  const enabled = query.page !== undefined || query.limit !== undefined;
  const parsed = paginationQuerySchema.safeParse({
    page: query.page ?? 1,
    limit: query.limit ?? 20,
  });
  if (!parsed.success) {
    throw new Error('Pagination parameters must be positive integers (limit max 100).');
  }
  const { page, limit } = parsed.data;
  return { enabled, page, limit, skip: (page - 1) * limit };
}
