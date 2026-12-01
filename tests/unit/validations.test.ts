import { registerSchema, loginSchema } from '@/lib/validations/auth';
import { createWorkspaceSchema, addWorkspaceMemberSchema } from '@/lib/validations/workspace';
import { createProjectSchema, updateProjectSchema } from '@/lib/validations/project';
import { createTaskSchema, updateTaskSchema, createCommentSchema } from '@/lib/validations/task';

describe('Zod validation schemas', () => {
  describe('auth schemas', () => {
    it('normalizes email and validates register input', () => {
      const result = registerSchema.safeParse({
        name: '  Alice Doe  ',
        email: '  Alice@Example.COM ',
        password: 'password123',
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.name).toBe('Alice Doe');
        expect(result.data.email).toBe('alice@example.com');
      }
    });

    it('rejects short password and invalid email on register', () => {
      const result = registerSchema.safeParse({
        name: 'A',
        email: 'not-an-email',
        password: 'short',
      });
      expect(result.success).toBe(false);
    });

    it('requires password on login', () => {
      const result = loginSchema.safeParse({
        email: 'alice@example.com',
        password: '',
      });
      expect(result.success).toBe(false);
    });
  });

  describe('workspace schemas', () => {
    it('defaults member role to MEMBER', () => {
      const result = addWorkspaceMemberSchema.safeParse({ email: 'bob@example.com' });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.role).toBe('MEMBER');
      }
    });

    it('rejects too-short workspace name', () => {
      const result = createWorkspaceSchema.safeParse({ name: 'X' });
      expect(result.success).toBe(false);
    });
  });

  describe('project schemas', () => {
    it('rejects dueDate earlier than startDate', () => {
      const result = createProjectSchema.safeParse({
        name: 'Website Redesign',
        startDate: '2026-05-10',
        dueDate: '2026-05-01',
      });
      expect(result.success).toBe(false);
    });

    it('requires at least one field on updateProjectSchema', () => {
      const result = updateProjectSchema.safeParse({});
      expect(result.success).toBe(false);
    });
  });

  describe('task & comment schemas', () => {
    it('applies default status and priority on task creation', () => {
      const result = createTaskSchema.safeParse({ title: 'Build API tests' });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.status).toBe('TODO');
        expect(result.data.priority).toBe('MEDIUM');
      }
    });

    it('rejects empty updateTaskSchema payload', () => {
      const result = updateTaskSchema.safeParse({});
      expect(result.success).toBe(false);
    });

    it('rejects empty comment', () => {
      const result = createCommentSchema.safeParse({ content: '   ' });
      expect(result.success).toBe(false);
    });
  });
});
