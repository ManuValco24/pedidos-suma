import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ertwbclmmstgnhyuiusr.supabase.co';
const supabaseAnonKey = 'sb_publishable_ub_LHbol27L6sdnqSg8cBA_ERwqMkic';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);