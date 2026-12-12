import { isConfigured } from "../supabase";
import { demoApi } from "./demo-api";
import { supabaseApi } from "./supabase-api";
import type { Api } from "./types";

export type { Api, SaveExpenseInput, NewRecurringInput } from "./types";

/** Ekte backend når Supabase-nøklene finnes, ellers lokal demomodus. */
export const api: Api = isConfigured() ? supabaseApi : demoApi;
