import { env } from 'cloudflare:workers';
import { handleSitesParse, type SitesEnv } from '../../../../bff/sites-runtime';

export async function POST(request: Request): Promise<Response> {
  return handleSitesParse(request, env as unknown as SitesEnv);
}

export async function OPTIONS(request: Request): Promise<Response> {
  return handleSitesParse(request, env as unknown as SitesEnv);
}
