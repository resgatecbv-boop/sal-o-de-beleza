import { LocalBrandingRepository, type BrandingRepository } from "./repository";
import { supabase } from "./supabase";
import { SupabaseBrandingRepository } from "./supabaseRepository";

/**
 * Com VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY definidas, os dados ficam no
 * Supabase. Sem elas, ficam no navegador (modo demonstração).
 */
export const usingSupabase = !!supabase;

export const repository: BrandingRepository = supabase
  ? new SupabaseBrandingRepository(supabase)
  : new LocalBrandingRepository(window.localStorage);
