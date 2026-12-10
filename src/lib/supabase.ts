import { createClient } from '@supabase/supabase-js';
import { MOCK, mockRpc } from './devMock';

const url = import.meta.env.VITE_SUPABASE_URL as string;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;

if (!url || !key) {
  throw new Error('VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY must be set');
}

export const supabase = createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'wt-auth' },
});

/** Calls an RPC and throws a readable error code (the SQL functions raise e.g. 'NOT_ENOUGH_COINS'). */
export async function rpc<T = unknown>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  if (MOCK) return (await mockRpc(fn)) as T;
  // Function names are checked at runtime by Postgres; typed wrappers live in src/lib/api.ts.
  const { data, error } = await (supabase.rpc as unknown as (
    f: string,
    a: Record<string, unknown>,
  ) => Promise<{ data: T; error: { message: string } | null }>)(fn, args);
  if (error) throw new GameError(error.message);
  return data;
}

export class GameError extends Error {
  /** Short machine code like NOT_ENOUGH_COINS when the server raised one. */
  code: string;
  constructor(message: string) {
    super(message);
    this.code = /^[A-Z_]+$/.test(message) ? message : 'SERVER';
  }
}
