import Link from "next/link";
import { BrandMark } from "@/components/brand";
/** Centred card for sign-in help pages, matching the login page brand. */
export function AuthCard({ title, intro, children }: { title: string; intro?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-ivory text-ink">
      <header className="on-navy flex items-center gap-2.5 bg-navy px-5 py-4 text-white">
        <BrandMark size={32} />
        <div className="leading-tight">
          <span className="block text-[17px] font-bold tracking-[-0.01em]">The Career Solutions</span>
          <span className="text-xs text-[#B9D4D9]">Admissions portal</span>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[460px] px-5 py-8 lg:py-14">
        <h1 className="text-[27px] font-bold leading-[1.15] tracking-[-0.025em] text-navy">{title}</h1>
        {intro && <div className="mt-2 text-[15px] leading-normal text-muted">{intro}</div>}
        <div className="mt-6 space-y-5">{children}</div>
        <p className="mt-8 text-sm">
          <Link href="/login?tab=staff" className="font-semibold text-primary">← Back to Staff Login</Link>
        </p>
      </main>
    </div>
  );
}
