import { getSupabase } from "../lib/supabase";

export const dynamic = "force-dynamic";

type TestItem = { id: number; name: string; status: string; created_at: string };

export default async function Home() {
  let items: TestItem[] = [];
  let error: string | null = null;
  try {
    const { data, error: err } = await getSupabase()
      .from("test_items")
      .select("id, name, status, created_at")
      .order("id");
    if (err) error = err.message;
    items = data ?? [];
  } catch (e) {
    error = e instanceof Error ? e.message : "Unknown error";
  }

  return (
    <main className="min-h-screen bg-[#060A13] px-4 py-10 text-[#F4F7FF] sm:px-10">
      <p className="font-mono text-xs uppercase tracking-widest text-[#FFC400]">Turn insight into impact</p>
      <h1 className="mt-2 text-4xl font-bold sm:text-5xl">Selah Portal</h1>
      <section className="mt-8 rounded-2xl border border-[rgba(150,180,255,.17)] bg-[rgba(13,20,36,.94)] p-5">
        <h2 className="text-xl font-semibold">Test Table</h2>
        {error ? (
          <p className="mt-3 text-[#FF5F4A]">Could not load data: {error}</p>
        ) : items.length === 0 ? (
          <p className="mt-3 text-[#A9B6D0]">No rows yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-[rgba(150,180,255,.17)]">
            {items.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <span>{item.name}</span>
                <span className="font-mono text-sm text-[#A9B6D0]">
                  {item.status} · {new Date(item.created_at).toLocaleDateString("en-US")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
