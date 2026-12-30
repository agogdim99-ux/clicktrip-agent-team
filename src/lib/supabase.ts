import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

// 설정이 없어도 화면이 멈추지 않게 한다. 연결에 실패하면 플래너가 오프라인으로 동작한다.
export const supabase = createClient(url || "https://offline.invalid", key || "offline");
