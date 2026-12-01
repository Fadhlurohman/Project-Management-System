import http from 'node:http';
import { NextRequest } from 'next/server';
import { cookieStorage, parseCookieHeader } from './next-headers-mock';

import * as authRegister from '@/app/api/auth/register/route';
import * as authLogin from '@/app/api/auth/login/route';
import * as authLogout from '@/app/api/auth/logout/route';
import * as authMe from '@/app/api/auth/me/route';
import * as authPassword from '@/app/api/auth/password/route';
import * as workspacesIndex from '@/app/api/workspaces/route';
import * as workspaceDetail from '@/app/api/workspaces/[workspaceId]/route';
import * as workspaceMembers from '@/app/api/workspaces/[workspaceId]/members/route';
import * as workspaceMemberDetail from '@/app/api/workspaces/[workspaceId]/members/[memberId]/route';
import * as workspaceProjects from '@/app/api/workspaces/[workspaceId]/projects/route';
import * as workspaceActivities from '@/app/api/workspaces/[workspaceId]/activities/route';
import * as workspaceDashboard from '@/app/api/workspaces/[workspaceId]/dashboard/route';
import * as projectDetail from '@/app/api/projects/[projectId]/route';
import * as projectMembers from '@/app/api/projects/[projectId]/members/route';
import * as projectMemberDetail from '@/app/api/projects/[projectId]/members/[memberId]/route';
import * as projectTasks from '@/app/api/projects/[projectId]/tasks/route';
import * as tasksIndex from '@/app/api/tasks/route';
import * as taskDetail from '@/app/api/tasks/[taskId]/route';
import * as taskComments from '@/app/api/tasks/[taskId]/comments/route';
import * as commentDetail from '@/app/api/comments/[commentId]/route';

type RouteHandler = (
  request: NextRequest,
  context: { params: Promise<Record<string, string>> },
) => Promise<Response>;

type RouteModule = Partial<Record<'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', RouteHandler>>;

type RouteDefinition = {
  pattern: RegExp;
  paramNames: string[];
  module: RouteModule;
};

function compileRoute(pathPattern: string, module: object): RouteDefinition {
  const paramNames: string[] = [];
  const regexSource = pathPattern.replace(/:([a-zA-Z0-9_]+)/g, (_, name: string) => {
    paramNames.push(name);
    return '([^/]+)';
  });
  return {
    pattern: new RegExp(`^${regexSource}$`),
    paramNames,
    module: module as RouteModule,
  };
}

const ROUTES: RouteDefinition[] = [
  compileRoute('/api/auth/register', authRegister),
  compileRoute('/api/auth/login', authLogin),
  compileRoute('/api/auth/logout', authLogout),
  compileRoute('/api/auth/me', authMe),
  compileRoute('/api/auth/password', authPassword),
  compileRoute('/api/workspaces', workspacesIndex),
  compileRoute('/api/workspaces/:workspaceId', workspaceDetail),
  compileRoute('/api/workspaces/:workspaceId/members', workspaceMembers),
  compileRoute('/api/workspaces/:workspaceId/members/:memberId', workspaceMemberDetail),
  compileRoute('/api/workspaces/:workspaceId/projects', workspaceProjects),
  compileRoute('/api/workspaces/:workspaceId/activities', workspaceActivities),
  compileRoute('/api/workspaces/:workspaceId/dashboard', workspaceDashboard),
  compileRoute('/api/projects/:projectId', projectDetail),
  compileRoute('/api/projects/:projectId/members', projectMembers),
  compileRoute('/api/projects/:projectId/members/:memberId', projectMemberDetail),
  compileRoute('/api/projects/:projectId/tasks', projectTasks),
  compileRoute('/api/tasks', tasksIndex),
  compileRoute('/api/tasks/:taskId', taskDetail),
  compileRoute('/api/tasks/:taskId/comments', taskComments),
  compileRoute('/api/comments/:commentId', commentDetail),
];

function readBody(req: http.IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

/**
 * Create a Node HTTP server that dispatches `/api/*` requests to Next.js App Router handlers,
 * suitable for passing to `supertest(server)` or `supertest.agent(server)`.
 */
export function createTestApiServer(): http.Server {
  return http.createServer(async (req, res) => {
    try {
      const method = (req.method ?? 'GET').toUpperCase() as keyof RouteModule;
      const rawUrl = req.url ?? '/';
      const parsedUrl = new URL(rawUrl, 'http://127.0.0.1');
      const pathname = parsedUrl.pathname;

      let matchedRoute: RouteDefinition | undefined;
      const params: Record<string, string> = {};

      for (const route of ROUTES) {
        const match = route.pattern.exec(pathname);
        if (match) {
          matchedRoute = route;
          route.paramNames.forEach((name, idx) => {
            params[name] = decodeURIComponent(match[idx + 1] ?? '');
          });
          break;
        }
      }

      if (!matchedRoute) {
        res.statusCode = 404;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Route not found' } }));
        return;
      }

      const handler = matchedRoute.module[method];
      if (!handler) {
        res.statusCode = 405;
        res.setHeader('Content-Type', 'application/json');
        res.end(
          JSON.stringify({
            error: { code: 'METHOD_NOT_ALLOWED', message: `Method ${method} not allowed` },
          }),
        );
        return;
      }

      const bodyBuffer = await readBody(req);
      const headers = new Headers();
      for (const [key, val] of Object.entries(req.headers)) {
        if (val === undefined) continue;
        if (Array.isArray(val)) {
          val.forEach((v) => headers.append(key, v));
        } else {
          headers.set(key, val);
        }
      }

      const nextReq = new NextRequest(`http://127.0.0.1${rawUrl}`, {
        method,
        headers,
        body: method === 'GET' || bodyBuffer.length === 0 ? undefined : new Uint8Array(bodyBuffer),
      });

      const cookieContext = {
        cookies: parseCookieHeader(req.headers.cookie),
        setCookieHeaders: [] as string[],
      };

      const response = await cookieStorage.run(cookieContext, () =>
        handler(nextReq, { params: Promise.resolve(params) }),
      );

      res.statusCode = response.status;
      response.headers.forEach((value, key) => {
        if (key.toLowerCase() !== 'set-cookie') {
          res.setHeader(key, value);
        }
      });

      const responseSetCookies =
        typeof response.headers.getSetCookie === 'function'
          ? response.headers.getSetCookie()
          : [];
      const allSetCookies = [...responseSetCookies, ...cookieContext.setCookieHeaders];
      if (allSetCookies.length > 0) {
        res.setHeader('Set-Cookie', allSetCookies);
      }

      const responseText = await response.text();
      res.end(responseText);
    } catch (err) {
      console.error('Test API server error:', err);
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: { code: 'INTERNAL_ERROR', message: 'Test server failure' } }));
    }
  });
}
